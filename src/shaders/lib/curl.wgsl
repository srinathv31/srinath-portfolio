// Divergence-free 3D flow from the curl of a vector potential.

import { simplex3d } from "@vgpu/wgsl-std/noise/simplex";

/** Three decorrelated noise fields, used as the components of the potential. */
fn potential(p: vec3f) -> vec3f {
  return vec3f(
    simplex3d(p),
    simplex3d(p + vec3f(31.416, 17.234, 47.853)),
    simplex3d(p - vec3f(19.271, 83.155, 11.907)),
  );
}

/**
 * curl(potential) — divergence free by construction, so the flow swirls
 * without ever compressing particles into sinks.
 *
 * `epsilon` is a finite-difference step in noise space, where cells are ~1 unit
 * across: too large and the derivative quantises to the lattice and shows
 * axis-aligned seams, too small and f32 cancellation makes it noisy.
 */
export fn curl3d(p: vec3f, epsilon: f32) -> vec3f {
  let dx = vec3f(epsilon, 0.0, 0.0);
  let dy = vec3f(0.0, epsilon, 0.0);
  let dz = vec3f(0.0, 0.0, epsilon);

  let px1 = potential(p + dx);
  let px0 = potential(p - dx);
  let py1 = potential(p + dy);
  let py0 = potential(p - dy);
  let pz1 = potential(p + dz);
  let pz0 = potential(p - dz);

  let twoEps = 2.0 * epsilon;
  return vec3f(
    ((py1.z - py0.z) - (pz1.y - pz0.y)) / twoEps,
    ((pz1.x - pz0.x) - (px1.z - px0.z)) / twoEps,
    ((px1.y - px0.y) - (py1.x - py0.x)) / twoEps,
  );
}
