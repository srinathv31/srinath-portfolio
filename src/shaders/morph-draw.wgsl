// Morphing particle field — rendering.
//
// One instance per particle, six vertices per instance forming a camera-facing
// billboard. Particle state is read straight out of the storage buffer the
// compute pass wrote, so nothing is uploaded per frame at any particle count.
//
// Output is HDR (rgba16float): values deliberately exceed 1.0 so the bloom pass
// has real highlights to bleed. Tonemapping happens once, at composite.

import { saturate } from "@vgpu/wgsl-std/math";
import { MorphParticle } from "./lib/morph-particle.wgsl";

struct View {
  viewProjection: mat4x4f,
  /** Camera basis, for building camera-facing billboards. */
  cameraRight: vec3f,
  /** World-space size of a particle at unit distance. */
  spriteSize: f32,
  cameraUp: vec3f,
  /** Speed that maps to fully hot colour. */
  speedRange: f32,
  cameraPosition: vec3f,
  exposure: f32,
  colorCool: vec3f,
  /** Distance at which depth fade reaches full strength. */
  fadeDistance: f32,
  colorHot: vec3f,
  /** Colour of pointer-flared particles. */
  flareBoost: f32,
  colorFlare: vec3f,
  opacity: f32,
};

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> particles: array<MorphParticle>;

struct VertexOut {
  @builtin(position) position: vec4f,
  /** Offset within the billboard, in [-1,1]; drives the radial falloff. */
  @location(0) local: vec2f,
  @location(1) color: vec3f,
  @location(2) intensity: f32,
};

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
  let corner = QUAD[vertexIndex];

  // Camera-facing billboard: offset along the camera's right/up axes so the
  // quad always presents flat to the viewer without a per-particle matrix.
  let toCamera = view.cameraPosition - particle.position;
  let distance = length(toCamera);

  // Vary size per particle so the field has grain rather than looking like a
  // uniform stipple, and keep sprites from collapsing below a pixel far away.
  let sizeJitter = 0.55 + 0.9 * particle.seed;
  let size = view.spriteSize * sizeJitter;
  let offset = (view.cameraRight * corner.x + view.cameraUp * corner.y) * size;

  let world = particle.position + offset;

  let speed = length(particle.velocity);
  let heat = saturate(speed / max(view.speedRange, 1e-5));

  // Fade with distance so the far side of the volume recedes; without it the
  // field reads flat and the orbit stops feeling three-dimensional.
  let depthFade = 1.0 - saturate(distance / max(view.fadeDistance, 1e-5)) * 0.72;

  var color = mix(view.colorCool, view.colorHot, heat);
  // Pointer-touched particles flash toward the flare colour and brighten.
  color = mix(color, view.colorFlare, saturate(particle.flare));

  var out: VertexOut;
  out.position = view.viewProjection * vec4f(world, 1.0);
  out.local = corner;
  out.color = color;
  out.intensity =
    view.opacity * view.exposure * depthFade *
    (1.0 + view.flareBoost * particle.flare) *
    (0.65 + 0.35 * heat);
  return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4f {
  let distanceSquared = dot(in.local, in.local);
  if (distanceSquared > 1.0) {
    discard;
  }
  // Gaussian-ish core with a soft skirt. The quartic falloff keeps the core
  // tight enough to stay a point while the skirt gives bloom something to grab.
  let falloff = 1.0 - distanceSquared;
  let core = falloff * falloff * falloff;
  let glow = falloff * 0.35;
  let alpha = (core + glow) * in.intensity;

  // Premultiplied, additive-friendly: values above 1.0 are intentional and are
  // what the bright pass picks up.
  return vec4f(in.color * alpha, alpha);
}
