import {
  compute,
  draw,
  effect,
  frameLoop,
  init,
  pingPongStorage,
  sampler,
  storage,
  surface,
  target,
} from "vgpu";
import type { FrameLoopHandle, Gpu, Target } from "vgpu";
import { perspectiveCamera } from "vgpu/scene";

import simShader from "@/shaders/morph-sim.wgsl";
import drawShader from "@/shaders/morph-draw.wgsl";
import brightShader from "@/shaders/post-bright.wgsl";
import blurShader from "@/shaders/post-blur.wgsl";
import compositeShader from "@/shaders/post-composite.wgsl";

import {
  BYTES_PER_PARTICLE,
  CYCLE_SECONDS,
  FORMATIONS,
  HOLD_SECONDS,
  FORMATION_COUNT,
  SIGNATURE_TEXT,
  TUNING,
  WORKGROUP_SIZE,
  cameraAt,
  defaultCount,
  densityAt,
  scheduleAt,
  seedParticles,
  signatureBox,
  subjectScale,
} from "@/lib/morph-params";
import type { MorphPalette, Vec3 } from "@/lib/morph-params";
import { textTargets } from "@/lib/letterforms";

export type { MorphPalette };

export interface MorphOptions {
  palette: MorphPalette;
  count?: number;
  reducedMotion?: boolean;
  /** Called when the displayed formation changes. */
  onFormation?: (index: number, name: string) => void;
  /** Aborts startup and tears down whatever was built. */
  signal?: AbortSignal;
}

export interface MorphHandle {
  /** Jumps the cycle so `index` is the next thing to appear. */
  goTo(index: number): void;
  setPalette(palette: MorphPalette): void;
  dispose(): void;
}

export type MorphFailure = "unsupported" | "no-adapter" | "limits" | "error";

function isVgpuError(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && (error as { code?: string }).code === code;
}

/**
 * Starts the morphing field on `canvas`.
 *
 * Resolves to a handle, or to `null` after calling `onFailure` when the device
 * cannot run it — the caller is expected to fall back.
 */
export async function startMorph(
  canvas: HTMLCanvasElement,
  options: MorphOptions,
  onFailure?: (reason: MorphFailure, error?: unknown) => void,
): Promise<MorphHandle | null> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) {
    onFailure?.("unsupported");
    return null;
  }
  if (options.signal?.aborted) return null;

  // Check the adapter before requesting a device with the limit, so an
  // under-spec adapter is reported as such instead of surfacing as a bare
  // OperationError from requestDevice.
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) {
      onFailure?.("no-adapter");
      return null;
    }
    const vertexStorage = adapter.limits.maxStorageBuffersInVertexStage;
    if (vertexStorage !== undefined && vertexStorage < 1) {
      onFailure?.("limits");
      return null;
    }
  } catch (error) {
    onFailure?.("no-adapter", error);
    return null;
  }
  if (options.signal?.aborted) return null;

  let gpu: Gpu;
  try {
    gpu = await init({
      powerPreference: "high-performance",
      // The vertex stage reads particle state from the buffer the compute pass
      // wrote. WebGPU defaults this limit to 0.
      requiredLimits: { maxStorageBuffersInVertexStage: 1 },
    });
  } catch (error) {
    onFailure?.(isVgpuError(error, "VGPU-RING1-UNSUPPORTED") ? "no-adapter" : "error", error);
    return null;
  }

  let disposed = false;
  let loop: FrameLoopHandle | undefined;
  const teardown: Array<() => void> = [];

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    loop?.stop();
    for (const fn of teardown.splice(0).reverse()) fn();
    gpu.dispose();
  };

  options.signal?.addEventListener("abort", dispose, { once: true });
  if (options.signal?.aborted) {
    dispose();
    return null;
  }

  try {
    const count = Math.max(
      WORKGROUP_SIZE,
      Math.round(options.count ?? defaultCount()),
    );
    const reduced = options.reducedMotion ?? false;
    let palette = options.palette;

    const canvasSurface = surface(gpu, canvas, {
      dpr: [1, 2],
      alphaMode: "opaque",
      clearColor: [0, 0, 0, 1],
    });
    teardown.push(() => canvasSurface.dispose());

    // ---------------------------------------------------------- resources
    const particles = pingPongStorage(gpu, count * BYTES_PER_PARTICLE);
    particles.read.write(seedParticles(count));

    const textBuffer = storage(gpu, count * 2 * 4, "read");

    const simulation = compute(gpu, simShader, { label: "morph-sim" });
    const particleDraw = draw(gpu, {
      shader: drawShader,
      label: "morph-draw",
      vertices: 6,
      instances: count,
      // Premultiplied source-over rather than pure additive: a million
      // overlapping sprites go white almost immediately under `additive`,
      // and the colour is the whole point.
      blend: "premultiplied",
    });

    const linear = sampler(gpu, {
      minFilter: "linear",
      magFilter: "linear",
      // Clamping matters: the blur samples outside the frame at the edges, and
      // repeat would wrap the opposite side's highlights into view.
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
    });

    const brightPass = effect(gpu, brightShader, { label: "bloom-bright" });
    // Four separate blur effects rather than one reused four times: within a
    // frame every pass reads the *final* uniform values, so a reused effect
    // would run all four passes with the last direction written.
    const blurNearH = effect(gpu, blurShader, { label: "bloom-near-h" });
    const blurNearV = effect(gpu, blurShader, { label: "bloom-near-v" });
    const blurFarH = effect(gpu, blurShader, { label: "bloom-far-h" });
    const blurFarV = effect(gpu, blurShader, { label: "bloom-far-v" });
    const compositePass = effect(gpu, compositeShader, { label: "composite" });

    // Offscreen chain, rebuilt on resize.
    interface Chain {
      scene: Target;
      bright: Target;
      nearA: Target;
      nearB: Target;
      farA: Target;
      farB: Target;
      width: number;
      height: number;
      halfWidth: number;
      halfHeight: number;
      quarterWidth: number;
      quarterHeight: number;
    }
    let chain: Chain | undefined;

    const disposeChain = () => {
      // Targets created by `target(gpu, ...)` are owned by the device and
      // released by gpu.dispose(); dropping the reference is enough between
      // resizes, and the surface's own resize is what drives this.
      chain = undefined;
    };
    teardown.push(disposeChain);

    const buildChain = (): Chain => {
      const [width, height] = canvasSurface.size;
      const w = Math.max(1, Math.floor(width));
      const h = Math.max(1, Math.floor(height));
      const hw = Math.max(1, w >> 1);
      const hh = Math.max(1, h >> 1);
      const qw = Math.max(1, w >> 2);
      const qh = Math.max(1, h >> 2);
      return {
        // rgba16float so the field can carry values above 1.0 into the bright
        // pass; in 8-bit the highlights clip before bloom ever sees them.
        scene: target(gpu, { size: [w, h], format: "rgba16float", label: "scene" }),
        bright: target(gpu, { size: [hw, hh], format: "rgba16float", label: "bright" }),
        nearA: target(gpu, { size: [hw, hh], format: "rgba16float", label: "near-a" }),
        nearB: target(gpu, { size: [hw, hh], format: "rgba16float", label: "near-b" }),
        farA: target(gpu, { size: [qw, qh], format: "rgba16float", label: "far-a" }),
        farB: target(gpu, { size: [qw, qh], format: "rgba16float", label: "far-b" }),
        width: w, height: h,
        halfWidth: hw, halfHeight: hh,
        quarterWidth: qw, quarterHeight: qh,
      };
    };

    // ------------------------------------------------------------- camera
    const aspectOf = () => {
      const [w, h] = canvasSurface.size;
      return h > 0 ? w / h : 1;
    };
    const camera = perspectiveCamera({
      fov: TUNING.fov,
      aspect: aspectOf(),
      position: [0, TUNING.cameraHeight, TUNING.cameraDistance],
      target: [0, 0, 0],
      near: 0.1,
      far: 40,
    });

    let eye: Vec3 = [0, TUNING.cameraHeight, TUNING.cameraDistance];
    let right: Vec3 = [1, 0, 0];
    let up: Vec3 = [0, 1, 0];
    let forward: Vec3 = [0, 0, -1];

    const writeText = () => {
      textBuffer.write(
        textTargets(SIGNATURE_TEXT, {
          count,
          weight: 0.085,
          ...signatureBox(aspectOf()),
        }),
      );
    };
    writeText();

    // ------------------------------------------------------------ pointer
    // Normalised device coords of the pointer, and whether it is over the page.
    let pointerNdcX = 0;
    let pointerNdcY = 0;
    let pointerActive = false;
    let parallaxX = 0;
    let parallaxY = 0;

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerNdcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdcY = 1 - ((event.clientY - rect.top) / rect.height) * 2;
      pointerActive = true;
    };
    const onPointerOut = () => {
      pointerActive = false;
    };

    if (!reduced) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerleave", onPointerOut, { passive: true });
      window.addEventListener("pointercancel", onPointerOut, { passive: true });
      teardown.push(() => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerleave", onPointerOut);
        window.removeEventListener("pointercancel", onPointerOut);
      });
    }

    let hidden = document.visibilityState === "hidden";
    const onVisibility = () => {
      hidden = document.visibilityState === "hidden";
    };
    document.addEventListener("visibilitychange", onVisibility);
    teardown.push(() => document.removeEventListener("visibilitychange", onVisibility));

    // ---------------------------------------------------------- schedule
    // A fixed order rather than random, so the sequence is composed: the name,
    // then progressively looser shapes, then back to the name.
    const order = [0, 1, 2, 3, 4];
    let clock = 0;
    let announced = -1;

    const goTo = (index: number) => {
      const wanted = ((Math.round(index) % FORMATION_COUNT) + FORMATION_COUNT) % FORMATION_COUNT;
      const position = order.indexOf(wanted);
      if (position < 0) return;
      // Land the cycle just before `wanted` and jump to the start of the
      // transition, so a click begins the morph into it immediately rather
      // than after another full hold.
      const previous = (position - 1 + order.length) % order.length;
      clock = previous * CYCLE_SECONDS + HOLD_SECONDS;
    };

    // ------------------------------------------------------------- statics
    const writeDrawStatics = () => {
      particleDraw.set({
        view: {
          viewProjection: camera.viewProjection,
          cameraRight: right,
          spriteSize: TUNING.spriteSize,
          cameraUp: up,
          speedRange: TUNING.speedRange,
          cameraPosition: eye,
          exposure: TUNING.exposure,
          colorCool: [...palette.cool],
          fadeDistance: TUNING.fadeDistance,
          colorHot: [...palette.hot],
          flareBoost: TUNING.flareBoost,
          colorFlare: [...palette.flare],
          opacity: TUNING.opacity,
        },
        particles: particles.read,
      });
    };

    chain = buildChain();
    writeDrawStatics();

    await particleDraw.compile(chain.scene);
    if (disposed || options.signal?.aborted) {
      dispose();
      return null;
    }

    const unsubscribeResize = canvasSurface.onResize(() => {
      camera.set({ aspect: aspectOf() });
      chain = buildChain();
      writeText();
    });
    teardown.push(unsubscribeResize);

    // ---------------------------------------------------------------- loop
    let last = performance.now();

    loop = frameLoop(gpu, (frame) => {
      const now = performance.now();
      // Clamp so a stall cannot advance the schedule by seconds in one step.
      const dt = Math.min(Math.max((now - last) / 1000, 0), 1 / 30);
      last = now;

      const active = chain;
      if (!active) return;

      if (!hidden) clock += dt * (reduced ? 0.55 : 1);

      const state = scheduleAt(clock, order);
      if (state.active !== announced) {
        announced = state.active;
        options.onFormation?.(state.active, FORMATIONS[state.active].name);
      }

      // Camera orbit plus a little pointer parallax.
      parallaxX += (pointerNdcX - parallaxX) * Math.min(1, dt * 3);
      parallaxY += (pointerNdcY - parallaxY) * Math.min(1, dt * 3);
      const basis = cameraAt(clock, parallaxX, parallaxY, reduced);
      eye = basis.eye;
      right = basis.right;
      up = basis.up;
      forward = basis.forward;
      camera.set({ position: eye });
      camera.lookAt([0, 0, 0]);

      // Pointer ray through the scene: the cursor disturbs a volume, not a
      // point, so the force is measured against this ray in the shader.
      const tanHalf = Math.tan((TUNING.fov * Math.PI) / 180 / 2);
      const aspect = aspectOf();
      const rayX = pointerNdcX * tanHalf * aspect;
      const rayY = pointerNdcY * tanHalf;
      const rayRaw: Vec3 = [
        forward[0] + right[0] * rayX + up[0] * rayY,
        forward[1] + right[1] * rayX + up[1] * rayY,
        forward[2] + right[2] * rayX + up[2] * rayY,
      ];
      const rayLength = Math.hypot(rayRaw[0], rayRaw[1], rayRaw[2]) || 1;
      const rayDirection: Vec3 = [
        rayRaw[0] / rayLength,
        rayRaw[1] / rayLength,
        rayRaw[2] / rayLength,
      ];

      if (!hidden) {
        simulation.set({
          sim: {
            rayOrigin: eye,
            dt,
            rayDirection,
            time: clock,
            count,
            fromFormation: state.from,
            toFormation: state.to,
            morph: state.morph,
            stiffness: TUNING.stiffness,
            damping: TUNING.damping,
            turbulence: TUNING.turbulence,
            noiseScale: TUNING.noiseScale,
            morphTurbulence: TUNING.morphTurbulence,
            pointerRadius: TUNING.pointerRadius,
            pointerStrength: reduced ? 0 : TUNING.pointerStrength,
            pointerActive: pointerActive && !reduced ? 1 : 0,
            scale: subjectScale(aspectOf()),
            flareDecay: TUNING.flareDecay,
            _pad0: 0,
            _pad1: 0,
          },
          src: particles.read,
          dst: particles.write,
          textTargets: textBuffer,
        });
        // dispatch() encodes and submits its own pass, so it runs before the
        // frame that consumes the result rather than inside it.
        simulation.dispatch(Math.ceil(count / WORKGROUP_SIZE));
        particles.swap();
      }

      particleDraw.set({
        view: {
          viewProjection: camera.viewProjection,
          cameraRight: right,
          cameraUp: up,
          cameraPosition: eye,
          // Compensates for how tightly the current blend packs particles, so
          // the thin trefoil does not clip to white and the diffuse nebula
          // does not disappear.
          opacity: TUNING.opacity * densityAt(state.from, state.to, state.morph),
        },
        particles: particles.read,
      });

      brightPass.set({
        scene: active.scene,
        sceneSampler: linear,
        bright: {
          threshold: TUNING.bloomThreshold,
          knee: TUNING.bloomKnee,
          intensity: 1,
          _pad: 0,
        },
      });
      blurNearH.set({
        src: active.bright,
        srcSampler: linear,
        blur: { direction: [1 / active.halfWidth, 0], radius: 1, _pad: 0 },
      });
      blurNearV.set({
        src: active.nearA,
        srcSampler: linear,
        blur: { direction: [0, 1 / active.halfHeight], radius: 1, _pad: 0 },
      });
      blurFarH.set({
        src: active.nearB,
        srcSampler: linear,
        blur: { direction: [1 / active.quarterWidth, 0], radius: 2, _pad: 0 },
      });
      blurFarV.set({
        src: active.farA,
        srcSampler: linear,
        blur: { direction: [0, 1 / active.quarterHeight], radius: 2, _pad: 0 },
      });
      compositePass.set({
        scene: active.scene,
        bloomNear: active.nearB,
        bloomFar: active.farB,
        linearSampler: linear,
        composite: {
          bloomStrength: TUNING.bloomStrength,
          exposure: TUNING.compositeExposure,
          vignette: TUNING.vignette,
          grain: TUNING.grain,
          background: [...palette.background],
          time: clock,
          aberration: TUNING.aberration,
          _pad0: 0,
          _pad1: 0,
          _pad2: 0,
        },
      });

      frame.pass(active.scene, particleDraw);
      frame.pass(active.bright, brightPass);
      frame.pass(active.nearA, blurNearH);
      frame.pass(active.nearB, blurNearV);
      frame.pass(active.farA, blurFarH);
      frame.pass(active.farB, blurFarV);
      frame.pass(canvasSurface, compositePass);
    });

    return {
      goTo,
      setPalette(next) {
        if (disposed) return;
        palette = next;
        writeDrawStatics();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    onFailure?.("error", error);
    return null;
  }
}
