import {
  clock,
  compute,
  draw,
  frameLoop,
  init,
  pingPongStorage,
  surface,
} from "vgpu";
import type { FrameLoopHandle, Gpu } from "vgpu";

import simShader from "@/shaders/nebula-sim.wgsl";
import drawShader from "@/shaders/nebula-draw.wgsl";
import {
  BYTES_PER_PARTICLE,
  WORKGROUP_SIZE,
  defaultCount,
  seedParticles,
  simStatics,
  viewUniforms,
} from "@/lib/nebula-params";
import type { NebulaPalette } from "@/lib/nebula-params";

export type { NebulaPalette };

export interface NebulaOptions {
  palette: NebulaPalette;
  /** Overrides the device-derived particle count. */
  count?: number;
  /** Skips the pointer force and slows the flow. */
  reducedMotion?: boolean;
  /**
   * Aborts startup and tears down whatever was built so far.
   *
   * This is what makes React StrictMode safe. Startup is asynchronous, so
   * without it the first mount would still create its surface *after* its own
   * cleanup ran, and the second mount would then fail with
   * `VGPU-SURFACE-DUPLICATE` — a canvas can only have one live surface.
   */
  signal?: AbortSignal;
}

export interface NebulaHandle {
  /** Swaps the palette without rebuilding the pipeline. */
  setPalette(palette: NebulaPalette): void;
  /** Stops the loop and releases the device. Safe to call more than once. */
  dispose(): void;
}

export type NebulaFailure =
  | "unsupported" // no navigator.gpu at all
  | "no-adapter" // WebGPU present but no usable adapter
  | "limits" // adapter cannot read storage buffers in the vertex stage
  | "error"; // anything else

function isVgpuError(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && (error as { code?: string }).code === code;
}

/**
 * Starts the nebula on `canvas`.
 *
 * Resolves to a handle once the first frame is scheduled, or to `null` after
 * calling `onFailure` if this device cannot run it — the caller is expected to
 * fall back to the WebGL scene in that case.
 */
export async function startNebula(
  canvas: HTMLCanvasElement,
  options: NebulaOptions,
  onFailure?: (reason: NebulaFailure, error?: unknown) => void,
): Promise<NebulaHandle | null> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) {
    onFailure?.("unsupported");
    return null;
  }

  if (options.signal?.aborted) return null;

  // Check the limit on the adapter before asking for a device with it.
  // requestDevice rejects with a bare OperationError when a requiredLimit is
  // out of range, which is indistinguishable from other device failures — this
  // way an under-spec adapter is reported as such rather than guessed at.
  try {
    const adapter = await navigator.gpu.requestAdapter({
      powerPreference: "high-performance",
    });
    if (!adapter) {
      onFailure?.("no-adapter");
      return null;
    }
    // Only bail when the adapter explicitly reports it cannot do this. Older
    // implementations do not expose the per-stage limit at all and covered the
    // vertex stage under maxStorageBuffersPerShaderStage; there, let init()
    // decide rather than falling back on a missing field.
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
      // The vertex stage reads particle state straight out of the storage
      // buffer the compute pass wrote. WebGPU defaults this limit to 0, so it
      // has to be requested explicitly even though most adapters allow 8.
      requiredLimits: { maxStorageBuffersInVertexStage: 1 },
    });
  } catch (error) {
    onFailure?.(isVgpuError(error, "VGPU-RING1-UNSUPPORTED") ? "no-adapter" : "error", error);
    return null;
  }

  // Everything past this point owns the device, so every early return disposes.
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

  // Abort at any point after this tears the whole thing down; `dispose` is
  // idempotent, so a late abort and an explicit dispose cannot double-free.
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

    const canvasSurface = surface(gpu, canvas, {
      dpr: [1, 2],
      alphaMode: "premultiplied",
      // Transparent, so the page background shows through the voids.
      clearColor: [0, 0, 0, 0],
    });
    teardown.push(() => canvasSurface.dispose());

    const particles = pingPongStorage(gpu, count * BYTES_PER_PARTICLE);

    const aspectOf = () => {
      const [width, height] = canvasSurface.size;
      return height > 0 ? width / height : 1;
    };
    let aspect = aspectOf();

    particles.read.write(seedParticles(count, aspect));

    const simulation = compute(gpu, simShader, { label: "nebula-sim" });
    const particleDraw = draw(gpu, {
      shader: drawShader,
      label: "nebula-draw",
      vertices: 6,
      instances: count,
      // Premultiplied source-over. Additive blows out to white where a hundred
      // thousand sprites overlap; this accumulates smoothly instead.
      blend: "premultiplied",
    });

    // Pointer state in simulation space.
    let pointerX = 0;
    let pointerY = 0;
    let pointerActive = false;

    const writeSimStatics = () => {
      simulation.set({ sim: simStatics({ aspect, count, reducedMotion: reduced }) });
    };

    let palette = options.palette;
    const writeViewStatics = () => {
      particleDraw.set({
        view: viewUniforms({ aspect, palette }),
        particles: particles.read,
      });
    };

    writeSimStatics();
    writeViewStatics();

    // Pre-warm the pipeline against the real surface format; otherwise the
    // first draw pays pipeline creation inside the first visible frame.
    await particleDraw.compile(canvasSurface);
    if (disposed || options.signal?.aborted) {
      dispose();
      return null;
    }

    const unsubscribeResize = canvasSurface.onResize(() => {
      aspect = aspectOf();
      writeSimStatics();
      writeViewStatics();
    });
    teardown.push(unsubscribeResize);

    // ------------------------------------------------------------- pointer
    const setPointerFromEvent = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerX = ((clientX - rect.left) / rect.width) * aspect;
      // Simulation y is bottom-up; client y is top-down.
      pointerY = 1 - (clientY - rect.top) / rect.height;
      pointerActive = true;
    };

    const onPointerMove = (event: PointerEvent) => {
      setPointerFromEvent(event.clientX, event.clientY);
    };
    const onPointerLeave = () => {
      pointerActive = false;
    };

    if (!reduced) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerleave", onPointerLeave, { passive: true });
      window.addEventListener("pointercancel", onPointerLeave, { passive: true });
      teardown.push(() => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerleave", onPointerLeave);
        window.removeEventListener("pointercancel", onPointerLeave);
      });
    }

    // Pause in a hidden tab. None of the WebGL scenes do this, and a background
    // tab running a 90k-particle simulation is a real battery cost.
    let hidden = document.visibilityState === "hidden";
    const onVisibility = () => {
      hidden = document.visibilityState === "hidden";
    };
    document.addEventListener("visibilitychange", onVisibility);
    teardown.push(() => document.removeEventListener("visibilitychange", onVisibility));

    // --------------------------------------------------------------- loop
    const time = clock(gpu);
    const dispatchCount = Math.ceil(count / WORKGROUP_SIZE);

    loop = frameLoop(gpu, (frame) => {
      if (hidden) {
        // Still submit a frame so the surface stays valid, but skip the sim.
        frame.pass(canvasSurface, particleDraw);
        return;
      }

      // Clamp dt so a long stall (tab switch, GC pause) cannot teleport the
      // whole field in one step.
      const dt = Math.min(time.deltaTime, 1 / 30);

      simulation.set({
        sim: {
          dt,
          time: time.time,
          pointer: [pointerX, pointerY],
          pointerActive: pointerActive ? 1 : 0,
        },
        src: particles.read,
        dst: particles.write,
      });
      // dispatch() encodes and submits its own pass, so it runs before the
      // frame that consumes the result rather than inside it.
      simulation.dispatch(dispatchCount);
      particles.swap();

      particleDraw.set({ particles: particles.read });
      frame.pass(canvasSurface, particleDraw);
    });

    return {
      setPalette(next) {
        if (disposed) return;
        palette = next;
        // Colours are uniforms, so a theme change is a buffer write rather than
        // a pipeline rebuild — the WebGL scenes tear down the whole context.
        particleDraw.set({
          view: { colorLow: [...next.colorLow], colorHigh: [...next.colorHigh] },
        });
      },
      dispose,
    };
  } catch (error) {
    dispose();
    onFailure?.("error", error);
    return null;
  }
}
