/**
 * Renders the /v7 morphing field headlessly and writes a contact sheet.
 *
 * Shader work is far faster to iterate on when you can see the result without a
 * browser, a GPU, or a dev server — and WebGPU is not available in every
 * environment anyway. This drives the same schedule, camera and parameters the
 * site does, so what it writes is what /v7 draws.
 *
 *   node scripts/preview-morph.mjs [out.png] [frames] [width] [height]
 *
 * Needs a device; on a machine without a GPU run:
 *   npx vgpu install-software-renderer
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { PNG } from "pngjs";
import { resolveShader } from "@vgpu/wgsl/runtime";
import {
  compute, draw, effect, frame, init, pingPongStorage, sampler, storage, target,
} from "vgpu/node";
import { perspectiveCamera } from "vgpu/scene";

import {
  BYTES_PER_PARTICLE, CYCLE_SECONDS, FORMATIONS, SIGNATURE_TEXT, TUNING,
  WORKGROUP_SIZE, cameraAt, densityAt, scheduleAt, seedParticles, signatureBox, subjectScale,
} from "../src/lib/morph-params.ts";
import { textTargets } from "../src/lib/letterforms.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = process.argv[2] ?? "morph-preview.png";
const frames = Number(process.argv[3] ?? 6);
const cellW = Number(process.argv[4] ?? 640);
const cellH = Number(process.argv[5] ?? 400);
const count = Number(process.env.COUNT ?? 250_000);
const order = [0, 1, 2, 3, 4];

const load = (n) => resolveShader({ entry: `${root}src/shaders/${n}`, validate: "off" });
const [sim_, draw_, bright_, blur_, comp_] = await Promise.all([
  load("morph-sim.wgsl"), load("morph-draw.wgsl"),
  load("post-bright.wgsl"), load("post-blur.wgsl"), load("post-composite.wgsl"),
]);

const gpu = await init({ requiredLimits: { maxStorageBuffersInVertexStage: 1 } });

const particles = pingPongStorage(gpu, count * BYTES_PER_PARTICLE);
particles.read.write(seedParticles(count));
const textBuffer = storage(gpu, count * 2 * 4, "read");
textBuffer.write(textTargets(SIGNATURE_TEXT, {
  count, weight: 0.085, ...signatureBox(cellW / cellH),
}));

const simulation = compute(gpu, sim_.wgsl, { label: "morph-sim" });
const particleDraw = draw(gpu, {
  shader: draw_.wgsl, label: "morph-draw",
  vertices: 6, instances: count, blend: "premultiplied",
});

const hw = cellW >> 1, hh = cellH >> 1, qw = cellW >> 2, qh = cellH >> 2;
const F = "rgba16float";
const scene = target(gpu, { size: [cellW, cellH], format: F });
const brightT = target(gpu, { size: [hw, hh], format: F });
const nearA = target(gpu, { size: [hw, hh], format: F });
const nearB = target(gpu, { size: [hw, hh], format: F });
const farA = target(gpu, { size: [qw, qh], format: F });
const farB = target(gpu, { size: [qw, qh], format: F });
const outT = target(gpu, { size: [cellW, cellH], format: "rgba8unorm" });

const linear = sampler(gpu, {
  minFilter: "linear", magFilter: "linear",
  addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge",
});
const brightPass = effect(gpu, bright_.wgsl, { label: "bright" });
const blurNearH = effect(gpu, blur_.wgsl, { label: "near-h" });
const blurNearV = effect(gpu, blur_.wgsl, { label: "near-v" });
const blurFarH = effect(gpu, blur_.wgsl, { label: "far-h" });
const blurFarV = effect(gpu, blur_.wgsl, { label: "far-v" });
const compositePass = effect(gpu, comp_.wgsl, { label: "composite" });

const camera = perspectiveCamera({
  fov: TUNING.fov, aspect: cellW / cellH,
  position: [0, TUNING.cameraHeight, TUNING.cameraDistance],
  target: [0, 0, 0], near: 0.1, far: 40,
});

// The dark palette from src/components/ParticleMorph.tsx, sRGB.
const hex = (h) => {
  const v = Number.parseInt(h.slice(1), 16);
  return [((v >> 16) & 0xff) / 255, ((v >> 8) & 0xff) / 255, (v & 0xff) / 255];
};
const palette = {
  cool: hex("#d4a574"), hot: hex("#ff6b38"),
  flare: hex("#fff0d8"), background: hex("#0f0d0a"),
};

const dt = 1 / 60;
// Sample the cycle evenly across all formations plus their transitions.
const total = CYCLE_SECONDS * order.length;
const shots = process.env.TIMES
  ? process.env.TIMES.split(",").map(Number)
  : Array.from({ length: frames }, (_, i) => (i / frames) * total + 1.2);

const cells = [];
let clock = 0;
let shot = 0;

while (shot < shots.length) {
  const until = shots[shot];
  while (clock < until) {
    const state = scheduleAt(clock, order);
    simulation.set({
      sim: {
        rayOrigin: [0, 0, 0], dt, rayDirection: [0, 0, -1], time: clock,
        count, fromFormation: state.from, toFormation: state.to, morph: state.morph,
        stiffness: TUNING.stiffness, damping: TUNING.damping,
        turbulence: TUNING.turbulence, noiseScale: TUNING.noiseScale,
        morphTurbulence: TUNING.morphTurbulence,
        pointerRadius: TUNING.pointerRadius, pointerStrength: 0, pointerActive: 0,
        scale: subjectScale(cellW / cellH), flareDecay: TUNING.flareDecay, _pad0: 0, _pad1: 0,
      },
      src: particles.read, dst: particles.write, textTargets: textBuffer,
    });
    simulation.dispatch(Math.ceil(count / WORKGROUP_SIZE));
    particles.swap();
    clock += dt;
  }

  const state = scheduleAt(clock, order);
  const basis = cameraAt(clock);
  camera.set({ position: basis.eye });
  camera.lookAt([0, 0, 0]);

  particleDraw.set({
    view: {
      viewProjection: camera.viewProjection,
      cameraRight: basis.right, spriteSize: TUNING.spriteSize,
      cameraUp: basis.up, speedRange: TUNING.speedRange,
      cameraPosition: basis.eye, exposure: TUNING.exposure,
      colorCool: palette.cool, fadeDistance: TUNING.fadeDistance,
      colorHot: palette.hot, flareBoost: TUNING.flareBoost,
      colorFlare: palette.flare,
      opacity: TUNING.opacity * densityAt(state.from, state.to, state.morph),
    },
    particles: particles.read,
  });
  brightPass.set({
    scene, sceneSampler: linear,
    bright: { threshold: TUNING.bloomThreshold, knee: TUNING.bloomKnee, intensity: 1, _pad: 0 },
  });
  blurNearH.set({ src: brightT, srcSampler: linear, blur: { direction: [1 / hw, 0], radius: 1, _pad: 0 } });
  blurNearV.set({ src: nearA, srcSampler: linear, blur: { direction: [0, 1 / hh], radius: 1, _pad: 0 } });
  blurFarH.set({ src: nearB, srcSampler: linear, blur: { direction: [1 / qw, 0], radius: 2, _pad: 0 } });
  blurFarV.set({ src: farA, srcSampler: linear, blur: { direction: [0, 1 / qh], radius: 2, _pad: 0 } });
  compositePass.set({
    scene, bloomNear: nearB, bloomFar: farB, linearSampler: linear,
    composite: {
      bloomStrength: TUNING.bloomStrength, exposure: TUNING.compositeExposure,
      vignette: TUNING.vignette, grain: TUNING.grain,
      background: palette.background, time: clock,
      aberration: TUNING.aberration, _pad0: 0, _pad1: 0, _pad2: 0,
    },
  });

  frame(gpu, (f) => {
    f.pass(scene, particleDraw);
    f.pass(brightT, brightPass);
    f.pass(nearA, blurNearH);
    f.pass(nearB, blurNearV);
    f.pass(farA, blurFarH);
    f.pass(farB, blurFarV);
    f.pass(outT, compositePass);
  });

  cells.push({
    pixels: new Uint8Array(await outT.read()),
    label: `${clock.toFixed(1)}s  ${FORMATIONS[state.active].name}${state.morph > 0 && state.from !== state.to ? ` -> ${FORMATIONS[state.to].name} ${(state.morph * 100) | 0}%` : ""}`,
  });
  console.log(`  ${cells[cells.length - 1].label}`);
  shot += 1;
}

// Contact sheet.
const cols = Math.min(2, frames);
const rows = Math.ceil(frames / cols);
const sheet = new PNG({ width: cellW * cols, height: cellH * rows });
cells.forEach((cell, i) => {
  const ox = (i % cols) * cellW;
  const oy = Math.floor(i / cols) * cellH;
  for (let y = 0; y < cellH; y += 1) {
    for (let x = 0; x < cellW; x += 1) {
      const src = (y * cellW + x) * 4;
      const dst = ((oy + y) * cellW * cols + ox + x) * 4;
      sheet.data[dst] = cell.pixels[src];
      sheet.data[dst + 1] = cell.pixels[src + 1];
      sheet.data[dst + 2] = cell.pixels[src + 2];
      sheet.data[dst + 3] = 255;
    }
  }
});
writeFileSync(out, PNG.sync.write(sheet));
console.log(`\n${out} — ${frames} frames, ${count.toLocaleString()} particles`);
gpu.dispose();
