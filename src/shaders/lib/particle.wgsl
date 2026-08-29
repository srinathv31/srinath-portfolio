// Particle state shared by the simulation and the renderer.
//
// One struct in one buffer, rather than parallel arrays, so the vertex stage
// needs a single storage binding. `maxStorageBuffersInVertexStage` defaults to
// 0 in WebGPU, and every extra binding is another thing to request from the
// adapter — keeping it at one keeps the device request minimal.
//
// Layout: vec2f fields align to 8, so the struct is 32 bytes with no padding.
export struct Particle {
  position: vec2f,
  velocity: vec2f,
  age: f32,
  // Per-particle multiplier on the global lifespan, so the field does not
  // respawn in visible waves.
  lifeScale: f32,
  // Incremented on every respawn; salts the spawn hash so a recycled particle
  // does not reappear where it started.
  generation: f32,
  spare: f32,
};
