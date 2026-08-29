/**
 * Shader gate.
 *
 * `next build` and `next dev` never validate WGSL — both the webpack loader and
 * the Turbopack path ship invalid shaders with exit code 0. This script is the
 * actual compiler check: it resolves every `.wgsl` import graph, validates it
 * against a real WebGPU device, then renders the nebula pipeline headlessly and
 * asserts on the pixels that come back.
 *
 *   node scripts/verify-shaders.mjs
 *
 * Needs a device. On a machine without a GPU (CI containers included):
 *   npx vgpu install-software-renderer
 */
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { resolveShader } from "@vgpu/wgsl/runtime";
import {
  compute, draw, effect, frame, init, pingPongStorage, sampler, storage, target,
} from "vgpu/node";
import { perspectiveCamera } from "vgpu/scene";

// The real shipped parameters, not a copy — so a field that drifts out of sync
// with the WGSL structs fails here instead of on the site. Node 22 strips the
// types natively.
import {
  BYTES_PER_PARTICLE,
  FLOATS_PER_PARTICLE,
  TUNING,
  WORKGROUP_SIZE,
  seedParticles,
  simStatics,
  viewUniforms,
} from "../src/lib/nebula-params.ts";
import {
  BYTES_PER_PARTICLE as MORPH_BYTES,
  FLOATS_PER_PARTICLE as MORPH_FLOATS,
  FORMATIONS,
  SIGNATURE_TEXT,
  TUNING as MORPH_TUNING,
  WORKGROUP_SIZE as MORPH_WG,
  cameraAt,
  densityAt,
  scheduleAt,
  seedParticles as morphSeed,
  signatureBox,
  subjectScale,
} from "../src/lib/morph-params.ts";
import { textTargets } from "../src/lib/letterforms.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const shaderDir = join(root, "src", "shaders");

function findShaders(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return findShaders(full);
    return name.endsWith(".wgsl") ? [full] : [];
  });
}

let failures = 0;
function fail(message) {
  failures += 1;
  console.error(`  FAIL  ${message}`);
}

// ---------------------------------------------------------------- validation

console.log("Validating WGSL...");
const shaders = findShaders(shaderDir).sort();
const resolved = new Map();

for (const path of shaders) {
  const name = relative(root, path);
  try {
    const result = await resolveShader({ entry: path, validate: "require" });
    resolved.set(name, result);
    if (result.validation?.ok !== true) {
      fail(`${name}: validation did not pass (${JSON.stringify(result.validation)})`);
    } else {
      console.log(`  ok    ${name}`);
    }
  } catch (error) {
    fail(`${name}: ${error.message}`);
  }
}

if (failures > 0) {
  console.error(`\n${failures} shader(s) failed to validate.`);
  process.exit(1);
}

// ------------------------------------------------------- end-to-end pipeline

console.log("\nRendering nebula pipeline headlessly...");

const simSource = resolved.get(relative(root, join(shaderDir, "nebula-sim.wgsl"))).wgsl;
const drawSource = resolved.get(relative(root, join(shaderDir, "nebula-draw.wgsl"))).wgsl;

const COUNT = 2048;
const SIZE = 256;
const ASPECT = 1.6;
const PALETTE = { colorLow: [0.65, 0.38, 0.19], colorHigh: [0.73, 0.18, 0.09] };

const gpu = await init({
  // Reading particle state in the vertex stage needs this explicitly: WebGPU
  // defaults maxStorageBuffersInVertexStage to 0.
  requiredLimits: { maxStorageBuffersInVertexStage: 1 },
});

const particles = pingPongStorage(gpu, COUNT * BYTES_PER_PARTICLE);
const seed = seedParticles(COUNT, ASPECT);
particles.read.write(seed);

const statics = simStatics({ aspect: ASPECT, count: COUNT });

const sim = compute(gpu, simSource, { label: "nebula-sim" });
const particleDraw = draw(gpu, {
  shader: drawSource,
  label: "nebula-draw",
  vertices: 6,
  instances: COUNT,
  blend: "premultiplied",
});

const colorTarget = target(gpu, { size: [SIZE, SIZE], format: "rgba8unorm" });

const STEPS = 60;
const DT = 1 / 60;
for (let step = 0; step < STEPS; step += 1) {
  sim.set({
    sim: {
      ...statics,
      dt: DT,
      time: step * DT,
      pointer: [ASPECT * 0.5, 0.5],
      pointerActive: 1,
    },
    src: particles.read,
    dst: particles.write,
  });
  sim.dispatch(Math.ceil(COUNT / WORKGROUP_SIZE));
  particles.swap();
}

particleDraw.set({
  // Larger than the shipped sprite radius purely so 2048 particles cover enough
  // of a 256px target for the coverage assertions below to mean something.
  view: { ...viewUniforms({ aspect: ASPECT, palette: PALETTE }), spriteRadius: [0.01 / ASPECT, 0.01], opacity: 1 },
  particles: particles.read,
});

frame(gpu, (f) => f.pass(colorTarget, particleDraw));

const pixels = new Uint8Array(await colorTarget.read());

// --------------------------------------------------------------- assertions

let lit = 0;
let maxChannel = 0;
for (let i = 0; i < pixels.length; i += 4) {
  const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
  if (r + g + b > 8) lit += 1;
  maxChannel = Math.max(maxChannel, r, g, b);
}
const litFraction = lit / (SIZE * SIZE);
console.log(`  lit pixels: ${(litFraction * 100).toFixed(1)}%   max channel: ${maxChannel}`);

if (lit === 0) fail("nothing was drawn — the frame is entirely black");
if (maxChannel < 16) fail(`particles drew but are nearly invisible (max channel ${maxChannel})`);
if (litFraction > 0.9) fail(`the frame is ${(litFraction * 100).toFixed(1)}% lit — sprites are probably not being clipped`);

const after = new Float32Array(await particles.read.read());

// No NaNs — the classic curl-noise failure mode, which renders as a blank screen.
if (after.some((v) => !Number.isFinite(v))) fail("particle state contains NaN or Infinity");

// The compute pass must actually move particles off their seeded positions.
let moved = 0;
for (let i = 0; i < COUNT; i += 1) {
  const o = i * FLOATS_PER_PARTICLE;
  if (Math.hypot(after[o] - seed[o], after[o + 1] - seed[o + 1]) > 1e-4) moved += 1;
}
console.log(`  particles moved by the compute pass: ${moved}/${COUNT}`);
if (moved < COUNT * 0.9) fail(`compute pass moved only ${moved}/${COUNT} particles`);

// Every particle must stay inside the respawn bounds.
let outOfBounds = 0;
for (let i = 0; i < COUNT; i += 1) {
  const o = i * FLOATS_PER_PARTICLE;
  const [x, y] = [after[o], after[o + 1]];
  if (x < -0.06 || x > ASPECT + 0.06 || y < -0.06 || y > 1.06) outOfBounds += 1;
}
if (outOfBounds > 0) fail(`${outOfBounds} particles escaped the simulation bounds`);

// The speed clamp must hold.
let overSpeed = 0;
for (let i = 0; i < COUNT; i += 1) {
  const o = i * FLOATS_PER_PARTICLE;
  if (Math.hypot(after[o + 2], after[o + 3]) > TUNING.maxSpeed * 1.01) overSpeed += 1;
}
if (overSpeed > 0) fail(`${overSpeed} particles exceeded maxSpeed (${TUNING.maxSpeed})`);

// Ages advance with the simulated frames, and lifeScale must survive the
// round trip through the struct — a mismatched field order would scramble it.
let badLifeScale = 0;
for (let i = 0; i < COUNT; i += 1) {
  const lifeScale = after[i * FLOATS_PER_PARTICLE + 5];
  if (!(lifeScale >= 0.6 && lifeScale <= 1.4)) badLifeScale += 1;
}
if (badLifeScale > 0) {
  fail(`${badLifeScale} particles have a lifeScale outside [0.6, 1.4] — struct layout mismatch?`);
}

// Respawn must be recycling particles rather than letting them all expire.
let alive = 0;
for (let i = 0; i < COUNT; i += 1) {
  const o = i * FLOATS_PER_PARTICLE;
  if (after[o + 4] <= TUNING.lifespan * after[o + 5]) alive += 1;
}
if (alive < COUNT) fail(`${COUNT - alive} particles are past their lifetime and were not respawned`);

gpu.dispose();

// A second device for the /v7 chain — the first is disposed above.
const gpu2 = await init({ requiredLimits: { maxStorageBuffersInVertexStage: 1 } });

// ------------------------------------------------ /v7 morphing field

console.log("\nRendering the morphing field headlessly...");

{
  const COUNT = 4096;
  const W = 320;
  const H = 200;
  const ASPECT = W / H;
  const scale = subjectScale(ASPECT);

  const src = (n) => resolved.get(relative(root, join(shaderDir, n))).wgsl;

  const particles = pingPongStorage(gpu2, COUNT * MORPH_BYTES);
  particles.read.write(morphSeed(COUNT));

  const textBuffer = storage(gpu2, COUNT * 2 * 4, "read");
  const targets = textTargets(SIGNATURE_TEXT, {
    count: COUNT,
    weight: 0.085,
    ...signatureBox(ASPECT),
  });
  textBuffer.write(targets);

  // The signature must fit the camera frustum at this aspect, or the name runs
  // off the screen — the failure mode this check exists for.
  const box = signatureBox(ASPECT);
  let widest = 0;
  let tallest = 0;
  for (let i = 0; i < COUNT; i += 1) {
    widest = Math.max(widest, Math.abs(targets[i * 2]));
    tallest = Math.max(tallest, Math.abs(targets[i * 2 + 1]));
  }
  if (widest > box.maxHalfWidth * 1.02) {
    fail(`signature is ${widest.toFixed(3)} wide, past its ${box.maxHalfWidth.toFixed(3)} budget`);
  }
  if (tallest > box.maxHalfHeight * 1.02) {
    fail(`signature is ${tallest.toFixed(3)} tall, past its ${box.maxHalfHeight.toFixed(3)} budget`);
  }

  const simulation = compute(gpu2, src("morph-sim.wgsl"), { label: "morph-sim" });
  const particleDraw = draw(gpu2, {
    shader: src("morph-draw.wgsl"),
    label: "morph-draw",
    vertices: 6,
    instances: COUNT,
    blend: "premultiplied",
  });

  const F = "rgba16float";
  const scene = target(gpu2, { size: [W, H], format: F });
  const hw = W >> 1, hh = H >> 1, qw = W >> 2, qh = H >> 2;
  const brightT = target(gpu2, { size: [hw, hh], format: F });
  const nearA = target(gpu2, { size: [hw, hh], format: F });
  const nearB = target(gpu2, { size: [hw, hh], format: F });
  const farA = target(gpu2, { size: [qw, qh], format: F });
  const farB = target(gpu2, { size: [qw, qh], format: F });
  const outT = target(gpu2, { size: [W, H], format: "rgba8unorm" });

  const linear = sampler(gpu2, {
    minFilter: "linear", magFilter: "linear",
    addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge",
  });
  const brightPass = effect(gpu2, src("post-bright.wgsl"), { label: "bright" });
  const blurNearH = effect(gpu2, src("post-blur.wgsl"), { label: "near-h" });
  const blurNearV = effect(gpu2, src("post-blur.wgsl"), { label: "near-v" });
  const blurFarH = effect(gpu2, src("post-blur.wgsl"), { label: "far-h" });
  const blurFarV = effect(gpu2, src("post-blur.wgsl"), { label: "far-v" });
  const compositePass = effect(gpu2, src("post-composite.wgsl"), { label: "composite" });

  const camera = perspectiveCamera({
    fov: MORPH_TUNING.fov, aspect: ASPECT,
    position: [0, MORPH_TUNING.cameraHeight, MORPH_TUNING.cameraDistance],
    target: [0, 0, 0], near: 0.1, far: 40,
  });

  // Settle into the signature formation.
  const dt = 1 / 60;
  let clock = 0;
  const order = [0, 1, 2, 3, 4];
  for (let step = 0; step < 240; step += 1) {
    const state = scheduleAt(clock, order);
    simulation.set({
      sim: {
        rayOrigin: [0, 0, 0], dt, rayDirection: [0, 0, -1], time: clock,
        count: COUNT, fromFormation: state.from, toFormation: state.to, morph: state.morph,
        stiffness: MORPH_TUNING.stiffness, damping: MORPH_TUNING.damping,
        turbulence: MORPH_TUNING.turbulence, noiseScale: MORPH_TUNING.noiseScale,
        morphTurbulence: MORPH_TUNING.morphTurbulence,
        pointerRadius: MORPH_TUNING.pointerRadius, pointerStrength: 0, pointerActive: 0,
        scale, flareDecay: MORPH_TUNING.flareDecay, _pad0: 0, _pad1: 0,
      },
      src: particles.read, dst: particles.write, textTargets: textBuffer,
    });
    simulation.dispatch(Math.ceil(COUNT / MORPH_WG));
    particles.swap();
    clock += dt;
  }

  const basis = cameraAt(clock);
  camera.set({ position: basis.eye });
  camera.lookAt([0, 0, 0]);
  const state = scheduleAt(clock, order);

  particleDraw.set({
    view: {
      viewProjection: camera.viewProjection,
      cameraRight: basis.right, spriteSize: MORPH_TUNING.spriteSize * 3,
      cameraUp: basis.up, speedRange: MORPH_TUNING.speedRange,
      cameraPosition: basis.eye, exposure: MORPH_TUNING.exposure,
      colorCool: [0.83, 0.65, 0.46], fadeDistance: MORPH_TUNING.fadeDistance,
      colorHot: [1, 0.42, 0.22], flareBoost: MORPH_TUNING.flareBoost,
      colorFlare: [1, 0.94, 0.85],
      opacity: MORPH_TUNING.opacity * densityAt(state.from, state.to, state.morph) * 8,
    },
    particles: particles.read,
  });
  brightPass.set({
    scene, sceneSampler: linear,
    bright: { threshold: MORPH_TUNING.bloomThreshold, knee: MORPH_TUNING.bloomKnee, intensity: 1, _pad: 0 },
  });
  blurNearH.set({ src: brightT, srcSampler: linear, blur: { direction: [1 / hw, 0], radius: 1, _pad: 0 } });
  blurNearV.set({ src: nearA, srcSampler: linear, blur: { direction: [0, 1 / hh], radius: 1, _pad: 0 } });
  blurFarH.set({ src: nearB, srcSampler: linear, blur: { direction: [1 / qw, 0], radius: 2, _pad: 0 } });
  blurFarV.set({ src: farA, srcSampler: linear, blur: { direction: [0, 1 / qh], radius: 2, _pad: 0 } });
  compositePass.set({
    scene, bloomNear: nearB, bloomFar: farB, linearSampler: linear,
    composite: {
      bloomStrength: MORPH_TUNING.bloomStrength, exposure: MORPH_TUNING.compositeExposure,
      vignette: MORPH_TUNING.vignette, grain: MORPH_TUNING.grain,
      background: [0.06, 0.05, 0.04], time: clock,
      aberration: MORPH_TUNING.aberration, _pad0: 0, _pad1: 0, _pad2: 0,
    },
  });

  frame(gpu2, (f) => {
    f.pass(scene, particleDraw);
    f.pass(brightT, brightPass);
    f.pass(nearA, blurNearH);
    f.pass(nearB, blurNearV);
    f.pass(farA, blurFarH);
    f.pass(farB, blurFarV);
    f.pass(outT, compositePass);
  });

  const px = new Uint8Array(await outT.read());
  let lit = 0;
  let peak = 0;
  for (let i = 0; i < px.length; i += 4) {
    const sum = px[i] + px[i + 1] + px[i + 2];
    if (sum > 40) lit += 1;
    peak = Math.max(peak, px[i], px[i + 1], px[i + 2]);
  }
  const litFraction = lit / (W * H);
  console.log(`  post chain: ${(litFraction * 100).toFixed(1)}% lit, peak ${peak}`);
  if (lit === 0) fail("the morph post chain produced a black frame");
  if (peak < 40) fail(`the morph post chain is nearly black (peak ${peak})`);
  if (litFraction > 0.97) fail("the whole morph frame is lit — bloom or composite is saturating");

  // Particles must have converged onto their signature targets.
  const after = new Float32Array(await particles.read.read());
  if (after.some((v) => !Number.isFinite(v))) fail("morph particle state contains NaN or Infinity");

  let converged = 0;
  for (let i = 0; i < COUNT; i += 1) {
    const o = i * MORPH_FLOATS;
    const dx = after[o] - targets[i * 2] * scale;
    const dy = after[o + 1] - targets[i * 2 + 1] * scale;
    // Turbulence keeps particles jittering around the target rather than
    // sitting exactly on it, so the tolerance is generous.
    if (Math.hypot(dx, dy) < 0.25) converged += 1;
  }
  const ratio = converged / COUNT;
  console.log(`  converged onto the signature: ${(ratio * 100).toFixed(1)}%`);
  if (ratio < 0.85) {
    fail(`only ${(ratio * 100).toFixed(1)}% of particles reached the signature — spring or targets wrong`);
  }

  // The schedule must visit every formation and stay in range.
  const seen = new Set();
  for (let t = 0; t < 200; t += 0.25) {
    const st = scheduleAt(t, order);
    seen.add(st.active);
    if (st.morph < 0 || st.morph > 1) fail(`schedule produced morph ${st.morph} at t=${t}`);
    if (!FORMATIONS[st.active]) fail(`schedule produced unknown formation ${st.active}`);
  }
  if (seen.size !== FORMATIONS.length) {
    fail(`schedule only reaches ${seen.size} of ${FORMATIONS.length} formations`);
  }
}

gpu2.dispose();

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}

console.log("\nAll shader checks passed.");
