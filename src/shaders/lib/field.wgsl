// Binding-free WGSL helpers shared by the nebula shaders.
// Imported modules may not declare @group/@binding, so everything here is pure.

import { simplex3d } from "@vgpu/wgsl-std/noise/simplex";
import { hashU32, unitFloat } from "@vgpu/wgsl-std/hash";

// Divergence-free 2D velocity from the curl of a 3D noise field sampled on a
// z-slice. The curl of a scalar potential never compresses the flow, so
// particles keep swirling instead of collapsing into the field's sinks.
export fn curl2d(position: vec2f, z: f32, epsilon: f32) -> vec2f {
  let dx = vec2f(epsilon, 0.0);
  let dy = vec2f(0.0, epsilon);

  let nx0 = simplex3d(vec3f(position - dx, z));
  let nx1 = simplex3d(vec3f(position + dx, z));
  let ny0 = simplex3d(vec3f(position - dy, z));
  let ny1 = simplex3d(vec3f(position + dy, z));

  let gradX = (nx1 - nx0) / (2.0 * epsilon);
  let gradY = (ny1 - ny0) / (2.0 * epsilon);

  // Perpendicular to the gradient => divergence free.
  return vec2f(gradY, -gradX);
}

// Stable per-particle random in [0,1) from its index and a salt.
export fn particleRandom(index: u32, salt: u32) -> f32 {
  return unitFloat(hashU32(index * 747796405u + salt * 2891336453u));
}

// Softened inverse-square attraction. `softening` keeps the force finite at the
// singularity; without it a particle that passes through an attractor is thrown
// out at effectively infinite speed and never comes back.
export fn attract(position: vec2f, center: vec2f, mass: f32, softening: f32) -> vec2f {
  let delta = center - position;
  let distanceSquared = dot(delta, delta) + softening * softening;
  let inverseDistance = inverseSqrt(distanceSquared);
  // delta * inverseDistance normalises; the remaining 1/d^2 is the falloff.
  return delta * inverseDistance * (mass / distanceSquared);
}
