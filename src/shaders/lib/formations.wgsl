// Procedural target positions for the morphing particle field.
//
// Every formation is a pure function of the particle index, so switching shape
// costs one uniform write rather than a multi-megabyte buffer upload. Only the
// text formation needs real data, and that comes from its own storage buffer in
// the entry shader.
//
// All formations return positions in roughly the same bounding volume so the
// morph between any two reads as a transformation rather than a scale jump.

import { hashU32, unitFloat } from "@vgpu/wgsl-std/hash";
import { tau } from "@vgpu/wgsl-std/constants";

/** Stable per-particle random in [0,1) from its index and a salt. */
export fn rand(index: u32, salt: u32) -> f32 {
  return unitFloat(hashU32(index * 2654435761u + salt * 40503u + 1u));
}

/**
 * Fibonacci-sphere point. The golden-angle spiral gives a near-uniform
 * distribution with no clumping at the poles, which random spherical
 * coordinates famously do not.
 */
export fn sphereTarget(index: u32, count: u32, radius: f32) -> vec3f {
  let i = f32(index) + 0.5;
  let n = f32(count);
  let y = 1.0 - 2.0 * i / n;
  let r = sqrt(max(0.0, 1.0 - y * y));
  // 2.39996... is the golden angle; the irrational turn is what avoids bands.
  let theta = 2.399963229728653 * f32(index);
  return vec3f(cos(theta) * r, y, sin(theta) * r) * radius;
}

/**
 * A shell of particles at `radius`.
 *
 * The bare Fibonacci spiral is *too* regular at high particle counts: the
 * golden-angle lattice beats against the pixel grid and shows as visible moire
 * whorls, like a fingerprint. A small amount of jitter along the surface and
 * through the shell's thickness destroys the lattice without loosening the
 * silhouette.
 */
export fn shellTarget(index: u32, count: u32, radius: f32) -> vec3f {
  let dir = sphereTarget(index, count, 1.0);
  // Tangential jitter: nudge by a second, decorrelated direction and
  // renormalise, which moves the point along the surface rather than off it.
  let scatter = sphereTarget((hashU32(index * 7919u) % max(count, 1u)), count, 1.0);
  let jittered = normalize(dir + scatter * 0.035);
  let thickness = 1.0 + (rand(index, 51u) - 0.5) * 0.05;
  return jittered * thickness * radius;
}

/**
 * Face-on spiral galaxy: a dense central bulge, three logarithmic arms, and a
 * sparse halo.
 *
 * The disc lies in XY with its thickness along Z, i.e. facing the camera. An
 * XZ disc would be viewed nearly edge-on from the scene's default camera and
 * read as a smear rather than a spiral.
 *
 * The three-population split is what makes it look like a galaxy rather than a
 * drawn spiral: arms alone leave a hole where the core should be, and a galaxy
 * without a halo has an unnaturally hard outer edge.
 */
export fn galaxyTarget(index: u32, count: u32, radius: f32) -> vec3f {
  let population = rand(index, 11u);

  // Bulge: a small, dense, slightly flattened ellipsoid at the core.
  if (population < 0.26) {
    let dir = sphereTarget(index, count, 1.0);
    // Cube root gives uniform volume density; the extra power tightens it
    // further so the very centre reads as a bright nucleus.
    let fill = pow(rand(index, 15u), 0.55);
    return dir * fill * radius * 0.2 * vec3f(1.0, 1.0, 0.75);
  }

  // Halo: sparse, round, extends past the arms so the disc fades out.
  if (population > 0.95) {
    let dir = sphereTarget(index, count, 1.0);
    let fill = 0.45 + 0.75 * rand(index, 16u);
    return dir * fill * radius * vec3f(1.0, 1.0, 0.5);
  }

  // Arms.
  let ARMS = 3.0;
  // Start the arms outside the bulge so the two populations do not overlap.
  let t = rand(index, 17u);
  let dist = (0.16 + 0.84 * sqrt(t)) * radius;
  let arm = floor(rand(index, 12u) * ARMS);
  // Logarithmic spiral: angle grows with radius.
  let wind = 2.6;
  let theta = arm * (tau / ARMS) + (dist / radius) * wind;
  // Scatter perpendicular to the arm, wider further out so the arms diffuse
  // into the halo instead of ending abruptly.
  let spread = 0.07 + 0.16 * (dist / radius);
  let jitter = (rand(index, 13u) - 0.5) * tau * spread;
  let angle = theta + jitter;
  // Radial scatter as well, or the arms look like wires.
  let radialJitter = 1.0 + (rand(index, 18u) - 0.5) * 0.22;
  let r = dist * radialJitter;
  // Disc thins with radius.
  let thickness = 0.055 * radius * exp(-2.0 * dist / radius) + 0.008 * radius;
  let z = (rand(index, 14u) - 0.5) * 2.0 * thickness;
  return vec3f(cos(angle) * r, sin(angle) * r, z);
}

/**
 * Trefoil knot swept into a thin tube.
 *
 * The standard (2,3) parametrisation, which sits mostly in XY with real depth
 * in Z — so it presents its crossings to the camera instead of edge-on. The
 * tube is kept thin: thicken it much past this and the crossings fill in and
 * the whole thing reads as a lump rather than a knot.
 */
export fn torusKnotTarget(index: u32, count: u32, radius: f32) -> vec3f {
  let t = (f32(index) / f32(count)) * tau;
  let centre = vec3f(
    sin(t) + 2.0 * sin(2.0 * t),
    cos(t) - 2.0 * cos(2.0 * t),
    -sin(3.0 * t),
  ) * 0.32;

  // Thicken the curve into a tube by scattering inside a small ball. Cube-root
  // of a uniform gives uniform radial density; without it particles pile up on
  // the tube's axis and the tube looks like a wire with a bright core.
  let dir = sphereTarget(hashU32(index) % max(count, 1u), count, 1.0);
  let fill = pow(rand(index, 21u), 0.3333333);
  return (centre + dir * fill * 0.055) * radius;
}

/**
 * Spherical harmonic surface (the Bourke parametrisation): the radius at each
 * direction is a sum of powered sines and cosines of the spherical angles,
 * which folds the sphere into a lobed, flower-like solid.
 *
 * Built by taking a uniform direction off the Fibonacci sphere and modulating
 * its length, rather than marching a (theta, phi) grid — a grid concentrates
 * points at the poles and the seams show as bright lines.
 *
 * `abs()` before `pow` is required: an odd power of a negative sine is
 * negative, which turns lobes inside out and puts particles at the origin.
 */
export fn harmonicTarget(index: u32, count: u32, radius: f32) -> vec3f {
  let dir = sphereTarget(index, count, 1.0);
  let theta = acos(clamp(dir.y, -1.0, 1.0));
  let phi = atan2(dir.z, dir.x);

  let r =
    pow(abs(sin(4.0 * theta)), 3.0) +
    pow(abs(cos(2.0 * theta)), 3.0) +
    pow(abs(sin(6.0 * phi)), 3.0) +
    pow(abs(cos(3.0 * phi)), 3.0);

  // Thicken the surface into a shell so it catches light as a solid rather
  // than a membrane.
  let shell = 1.0 + (rand(index, 31u) - 0.5) * 0.09;
  // The sum peaks near 4; normalising keeps it inside the shared bounding
  // volume so the morph in and out is a fold, not a scale jump.
  return dir * (r * 0.42) * shell * radius;
}
