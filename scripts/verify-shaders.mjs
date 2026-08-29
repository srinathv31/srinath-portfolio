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
import { compute, draw, frame, init, pingPongStorage, target } from "vgpu/node";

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

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll shader checks passed.");
