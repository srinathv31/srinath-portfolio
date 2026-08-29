// Instanced particle rendering.
//
// One instance per particle, six vertices per instance forming a screen-aligned
// quad. Positions are read straight out of the storage buffer the compute pass
// just wrote, so nothing is uploaded per frame and the vertex stage needs a
// single storage binding.

import { saturate } from "@vgpu/wgsl-std/math";
import { Particle } from "./lib/particle.wgsl";

struct View {
  // Simulation-space bounds: x is `aspect`, y is 1.0.
  bounds: vec2f,
  // Sprite radius in clip-space units, x and y separately so the quad stays
  // square on a non-square canvas.
  spriteRadius: vec2f,
  // Slow particles take colorLow, fast ones colorHigh.
  colorLow: vec3f,
  colorHigh: vec3f,
  // Speed (simulation units/sec) that maps to colorHigh.
  speedRange: f32,
  // Global opacity; lets the CPU fade the whole field in on load.
  opacity: f32,
  // Seconds of fade at the start and end of a particle's life.
  fadeTime: f32,
  lifespan: f32,
};

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> particles: array<Particle>;

struct VertexOut {
  @builtin(position) position: vec4f,
  // Offset within the sprite quad, in [-1,1]; drives the radial falloff.
  @location(0) local: vec2f,
  @location(1) color: vec3f,
  @location(2) alpha: f32,
};

// Two triangles over the unit quad corners.
const QUAD = array<vec2f, 6>(
  vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
  vec2f(-1.0,  1.0), vec2f(1.0, -1.0), vec2f( 1.0, 1.0),
);

@vertex
fn vs_main(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32,
) -> VertexOut {
  let particle = particles[instanceIndex];

  // Simulation space -> clip space.
  let normalized = particle.position / view.bounds;
  let center = normalized * 2.0 - vec2f(1.0);

  let speed = length(particle.velocity);
  let normalizedSpeed = saturate(speed / max(view.speedRange, 1e-5));

  // Stretch fast particles along their direction of travel. This reads as
  // motion blur without a second pass, and it is why speed has to reach the
  // vertex stage at all.
  let corner = QUAD[vertexIndex];
  let stretch = 1.0 + normalizedSpeed * 1.5;
  var offset = corner * view.spriteRadius;
  if (speed > 1e-5) {
    let forward = particle.velocity / speed;
    let side = vec2f(-forward.y, forward.x);
    // Rotate the quad into the velocity frame, then lengthen it.
    offset = (forward * corner.x * stretch + side * corner.y) * view.spriteRadius;
  }

  // Fade in after spawn and out before death, so recycling is invisible.
  let lifetime = view.lifespan * particle.lifeScale;
  let fade = max(view.fadeTime, 1e-5);
  let fadeIn = saturate(particle.age / fade);
  let fadeOut = saturate((lifetime - particle.age) / fade);

  var out: VertexOut;
  out.position = vec4f(center + offset, 0.0, 1.0);
  out.local = corner;
  out.color = mix(view.colorLow, view.colorHigh, normalizedSpeed);
  out.alpha = fadeIn * fadeOut * view.opacity;
  return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4f {
  // Soft radial falloff; discarding outside the disc keeps overdraw down, which
  // matters when a hundred thousand additive sprites overlap.
  let distanceSquared = dot(in.local, in.local);
  if (distanceSquared > 1.0) {
    discard;
  }
  let falloff = 1.0 - distanceSquared;
  let intensity = falloff * falloff * in.alpha;

  // Premultiplied: colour is already scaled by intensity, so the blend state is
  // "premultiplied" rather than SRC_ALPHA. Additive glow without the
  // double-multiply the WebGL components had.
  return vec4f(in.color * intensity, intensity);
}
