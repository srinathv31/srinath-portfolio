// Nebula particle simulation.
//
// Advects every particle through a divergence-free curl-noise flow field, a set
// of gravitational attractors, and a pointer force — entirely on the GPU. State
// lives in a ping-ponged storage buffer, so positions never travel back over the
// bus: the CPU writes ~120 bytes of uniforms per frame no matter how many
// particles there are. The WebGL version of this scene re-uploaded ~110 KB per
// frame and was capped at 200 particles by JS, not by the GPU.

import { curl2d, particleRandom, attract } from "./lib/field.wgsl";
import { Particle } from "./lib/particle.wgsl";

// Kept in sync with MAX_ATTRACTORS in src/lib/nebula.ts.
const MAX_ATTRACTORS: u32 = 6u;

struct Sim {
  // xy = position in simulation space, z = mass, w = unused.
  // Mass 0 disables the slot, so the count can change without recompiling.
  attractors: array<vec4f, 6>,
  // Pointer position in simulation space.
  pointer: vec2f,
  // Simulation-space bounds: x is `aspect`, y is 1.0.
  bounds: vec2f,
  dt: f32,
  time: f32,
  count: u32,
  attractorCount: u32,
  // 0 = no pointer (touch lifted / cursor left the canvas), 1 = active.
  pointerActive: f32,
  pointerRadius: f32,
  // Signed: positive attracts, negative repels.
  pointerForce: f32,
  noiseScale: f32,
  noiseSpeed: f32,
  flowSpeed: f32,
  gravity: f32,
  softening: f32,
  damping: f32,
  maxSpeed: f32,
  // Seconds a particle lives before respawning. Recycling keeps density even;
  // without it the flow field's attractors slowly eat the whole population.
  lifespan: f32,
};

@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read> src: array<Particle>;
@group(0) @binding(2) var<storage, read_write> dst: array<Particle>;

// Deterministic spawn position, salted by generation so a respawned particle
// does not reappear where it first started.
fn spawnPosition(index: u32, generation: u32) -> vec2f {
  let rx = particleRandom(index, generation * 3u + 11u);
  let ry = particleRandom(index, generation * 3u + 12u);
  return vec2f(rx * sim.bounds.x, ry * sim.bounds.y);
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
  var age = particle.age + sim.dt;
  var generation = u32(particle.generation);

  // Curl-noise flow. Advancing the noise's z with time turns the static field
  // into a slowly evolving current.
  // The epsilon is a finite-difference step in *noise* space, where cells are
  // ~1 unit across. It has to stay well under a cell or the derivative
  // quantises to the lattice and the flow shows axis-aligned seams; too small
  // and f32 cancellation makes it noisy. 0.02 sits in the usable band.
  let flow = curl2d(position * sim.noiseScale, sim.time * sim.noiseSpeed, 0.02);
  var acceleration = flow * sim.flowSpeed;

  // Gravitational attractors. Bounded loop over a fixed-size uniform array:
  // no dynamic indexing, so this unrolls cleanly.
  for (var i = 0u; i < MAX_ATTRACTORS; i = i + 1u) {
    if (i >= sim.attractorCount) {
      break;
    }
    let attractor = sim.attractors[i];
    acceleration += attract(position, attractor.xy, attractor.z * sim.gravity, sim.softening);
  }

  // Pointer force, smoothly falling to zero at pointerRadius so particles do
  // not snap when the cursor crosses the threshold.
  if (sim.pointerActive > 0.5) {
    let toPointer = sim.pointer - position;
    let distance = length(toPointer);
    if (distance > 1e-5 && distance < sim.pointerRadius) {
      let falloff = 1.0 - distance / sim.pointerRadius;
      acceleration += (toPointer / distance) * falloff * falloff * sim.pointerForce;
    }
  }

  velocity = (velocity + acceleration * sim.dt) * sim.damping;

  // Clamp speed rather than relying on damping alone: a close attractor pass
  // can otherwise push a particle across the screen in one step, which reads as
  // a flash of noise.
  let speed = length(velocity);
  if (speed > sim.maxSpeed) {
    velocity = velocity * (sim.maxSpeed / speed);
  }

  position += velocity * sim.dt;

  // Respawn on age or on leaving the bounds.
  let lifetime = sim.lifespan * particle.lifeScale;
  let outOfBounds =
    position.x < -0.05 || position.x > sim.bounds.x + 0.05 ||
    position.y < -0.05 || position.y > sim.bounds.y + 0.05;

  if (age > lifetime || outOfBounds) {
    generation = generation + 1u;
    position = spawnPosition(index, generation);
    velocity = vec2f(0.0);
    age = 0.0;
  }

  particle.position = position;
  particle.velocity = velocity;
  particle.age = age;
  particle.generation = f32(generation);
  dst[index] = particle;
}
