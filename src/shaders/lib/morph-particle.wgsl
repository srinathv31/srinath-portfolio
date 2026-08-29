// Particle state for the morphing field.
//
// One struct in one buffer so the vertex stage needs a single storage binding.
// vec3f aligns to 16, so laying the two vec3s out with their scalar companions
// packs into exactly 32 bytes with no padding holes:
//   [ position.xyz | seed ][ velocity.xyz | flare ]
export struct MorphParticle {
  position: vec3f,
  /** Per-particle random in [0,1), fixed for the particle's whole life. */
  seed: f32,
  velocity: vec3f,
  /** 0..1 brightness boost, decays after the pointer hits this particle. */
  flare: f32,
};
