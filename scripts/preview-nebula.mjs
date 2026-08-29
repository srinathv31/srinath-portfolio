/**
 * Renders the nebula headlessly and writes a PNG.
 *
 * Shader work is much faster to iterate on when you can see a frame without a
 * browser, a GPU, or a dev server. This uses the same shaders and the same
 * parameters the site ships, so what it writes is what /v6 draws.
 *
 *   node scripts/preview-nebula.mjs [out.png] [seconds] [width] [height]
 *
 * Needs a device; on a machine without a GPU run:
 *   npx vgpu install-software-renderer
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { PNG } from "pngjs";
import { resolveShader } from "@vgpu/wgsl/runtime";
import { compute, draw, frame, init, pingPongStorage, target } from "vgpu/node";

import {
  BYTES_PER_PARTICLE,
  WORKGROUP_SIZE,
  seedParticles,
  simStatics,
  viewUniforms,
} from "../src/lib/nebula-params.ts";

const out = process.argv[2] ?? "nebula-preview.png";
const seconds = Number(process.argv[3] ?? 6);
const width = Number(process.argv[4] ?? 1440);
const height = Number(process.argv[5] ?? 900);
const count = Number(process.env.COUNT ?? 90_000);

const root = fileURLToPath(new URL("..", import.meta.url));
const aspect = width / height;

// The dark-theme palette from src/components/Nebula.tsx. sRGB, not linear —
// the canvas format carries no encoding, so the shader stores sRGB directly.
const hex = (h) => {
  const v = Number.parseInt(h.slice(1), 16);
  return [((v >> 16) & 0xff) / 255, ((v >> 8) & 0xff) / 255, (v & 0xff) / 255];
};
const palette = { colorLow: hex("#d4a574"), colorHigh: hex("#e07856") };
/** --bg-deep from globals.css, composited under the premultiplied output. */
const background = [0x0f, 0x0d, 0x0a];

const [simSource, drawSource] = await Promise.all([
  resolveShader({ entry: `${root}src/shaders/nebula-sim.wgsl`, validate: "off" }),
  resolveShader({ entry: `${root}src/shaders/nebula-draw.wgsl`, validate: "off" }),
]);

const gpu = await init({ requiredLimits: { maxStorageBuffersInVertexStage: 1 } });
const particles = pingPongStorage(gpu, count * BYTES_PER_PARTICLE);
particles.read.write(seedParticles(count, aspect));

const statics = simStatics({ aspect, count });
const sim = compute(gpu, simSource.wgsl, { label: "nebula-sim" });
const particleDraw = draw(gpu, {
  shader: drawSource.wgsl,
  label: "nebula-draw",
  vertices: 6,
  instances: count,
  blend: "premultiplied",
});
const colorTarget = target(gpu, { size: [width, height], format: "rgba8unorm" });

const dt = 1 / 60;
const steps = Math.round(seconds * 60);
for (let step = 0; step < steps; step += 1) {
  sim.set({
    sim: { ...statics, dt, time: step * dt, pointer: [0, 0], pointerActive: 0 },
    src: particles.read,
    dst: particles.write,
  });
  sim.dispatch(Math.ceil(count / WORKGROUP_SIZE));
  particles.swap();
}

// OPACITY lets you sweep the field's weight without editing the shipped tuning.
const view = viewUniforms({ aspect, palette });
if (process.env.OPACITY) view.opacity = Number(process.env.OPACITY);
particleDraw.set({ view, particles: particles.read });
frame(gpu, (f) => f.pass(colorTarget, particleDraw));

const pixels = new Uint8Array(await colorTarget.read());
const png = new PNG({ width, height });
for (let i = 0; i < width * height; i += 1) {
  const alpha = pixels[i * 4 + 3] / 255;
  for (let c = 0; c < 3; c += 1) {
    // Source is premultiplied, so compositing is src + dst * (1 - a).
    png.data[i * 4 + c] = Math.min(255, pixels[i * 4 + c] + background[c] * (1 - alpha));
  }
  png.data[i * 4 + 3] = 255;
}
writeFileSync(out, PNG.sync.write(png));
console.log(`${out} — ${count.toLocaleString()} particles, ${seconds}s simulated, ${width}x${height}`);
gpu.dispose();
