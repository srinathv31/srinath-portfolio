// Morphing particle field — simulation.
//
// Each particle is pulled toward a target position that is itself a blend of
// two formations. Because every formation except the text is a pure function of
// the particle index, changing shape is a single uniform write: no buffer
// upload, no CPU work proportional to the particle count. At a million
// particles that is the difference between a 32 MB transfer per transition and
// four bytes.

import { curl3d } from "./lib/curl.wgsl";
import { MorphParticle } from "./lib/morph-particle.wgsl";
import {
  rand,
  sphereTarget,
  shellTarget,
  galaxyTarget,
  torusKnotTarget,
  harmonicTarget,
} from "./lib/formations.wgsl";

struct Sim {
  /** Pointer ray origin in world space. */
  rayOrigin: vec3f,
  dt: f32,
  /** Pointer ray direction, normalised. */
  rayDirection: vec3f,
  time: f32,

  count: u32,
  /** Formation being blended from / to, and the eased 0..1 blend between them. */
  fromFormation: u32,
  toFormation: u32,
  morph: f32,

  /** Spring constant pulling a particle to its target. */
  stiffness: f32,
  /** Velocity retained per second; below 1 this is a critical-damping knob. */
  damping: f32,
  /** Amplitude of the curl-noise turbulence layered on top of the spring. */
  turbulence: f32,
  noiseScale: f32,

  /** Extra turbulence while a morph is in flight, so shapes dissolve. */
  morphTurbulence: f32,
  /** Radius of the pointer's push, in world units. */
  pointerRadius: f32,
  pointerStrength: f32,
  pointerActive: f32,

  /** Overall scale of every formation. */
  scale: f32,
  /** Seconds for a flare to decay to zero. */
  flareDecay: f32,
  _pad0: f32,
  _pad1: f32,
};

@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read> src: array<MorphParticle>;
@group(0) @binding(2) var<storage, read_write> dst: array<MorphParticle>;
/** Text formation targets, rasterised on the CPU. xy in the z=0 plane. */
@group(0) @binding(3) var<storage, read> textTargets: array<vec2f>;

const FORMATION_TEXT: u32 = 0u;
const FORMATION_SPHERE: u32 = 1u;
const FORMATION_GALAXY: u32 = 2u;
const FORMATION_KNOT: u32 = 3u;
const FORMATION_HARMONIC: u32 = 4u;

fn formationTarget(which: u32, index: u32, count: u32, radius: f32) -> vec3f {
  switch which {
    case 0u: {
      let flat = textTargets[index];
      // Give the glyphs a little depth so the orbiting camera still reads the
      // field as volumetric when it is spelling the name.
      let depth = (rand(index, 41u) - 0.5) * 0.09 * radius;
      return vec3f(flat * radius, depth);
    }
    case 1u: { return shellTarget(index, count, radius * 0.62); }
    case 2u: { return galaxyTarget(index, count, radius * 0.82); }
    case 3u: { return torusKnotTarget(index, count, radius * 0.62); }
    default: { return harmonicTarget(index, count, radius * 0.8); }
  }
}

@compute @workgroup_size(64)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= sim.count) {
    return;
  }

  var particle = src[index];
  var position = particle.position;
  var velocity = particle.velocity;

  let radius = sim.scale;
  let a = formationTarget(sim.fromFormation, index, sim.count, radius);
  let b = formationTarget(sim.toFormation, index, sim.count, radius);

  // Stagger each particle's transition across the morph window. The field then
  // dissolves and reforms as a wave instead of every particle arriving at once,
  // which is the difference between a shape "snapping" and it "assembling".
  let stagger = particle.seed * 0.45;
  let local = clamp((sim.morph - stagger) / max(1.0 - stagger, 1e-4), 0.0, 1.0);
  // Smoothstep on the per-particle progress, so each one eases individually.
  let eased = local * local * (3.0 - 2.0 * local);
  // 'target' is a reserved word in WGSL.
  let goal = mix(a, b, eased);

  // Spring toward the target.
  var acceleration = (goal - position) * sim.stiffness;

  // Curl-noise turbulence keeps the field alive once it has settled, and is
  // boosted mid-morph so shapes visibly come apart before re-forming.
  // sin(pi * morph) peaks at the halfway point and is zero at both ends.
  let inFlight = sin(3.14159265 * sim.morph);
  let turbulence = sim.turbulence + sim.morphTurbulence * inFlight * inFlight;
  let flow = curl3d(position * sim.noiseScale + vec3f(0.0, 0.0, sim.time * 0.08), 0.06);
  acceleration += flow * turbulence;

  // Pointer push. The cursor is a ray through the scene rather than a point, so
  // the force is measured against the closest point on that ray — this is what
  // makes a 2D cursor feel like it is disturbing a 3D volume.
  var flare = particle.flare;
  if (sim.pointerActive > 0.5) {
    let toParticle = position - sim.rayOrigin;
    let along = max(dot(toParticle, sim.rayDirection), 0.0);
    let closest = sim.rayOrigin + sim.rayDirection * along;
    let offset = position - closest;
    let distance = length(offset);
    if (distance < sim.pointerRadius && distance > 1e-5) {
      let falloff = 1.0 - distance / sim.pointerRadius;
      let push = falloff * falloff;
      acceleration += (offset / distance) * push * sim.pointerStrength;
      flare = max(flare, push);
    }
  }
  flare = max(flare - sim.dt / max(sim.flareDecay, 1e-3), 0.0);

  velocity = (velocity + acceleration * sim.dt) * pow(sim.damping, sim.dt * 60.0);
  position += velocity * sim.dt;

  particle.position = position;
  particle.velocity = velocity;
  particle.flare = flare;
  dst[index] = particle;
}
