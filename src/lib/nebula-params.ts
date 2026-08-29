/**
 * Pure simulation parameters and buffer layout for the nebula.
 *
 * Deliberately free of any `vgpu` or `.wgsl` import so it can be loaded both by
 * the browser runtime (src/lib/nebula.ts) and by the headless shader gate
 * (scripts/verify-shaders.mjs). Both therefore exercise the same uniform bag —
 * if a field here stops matching the WGSL struct, the gate fails rather than
 * the site silently rendering nothing.
 */

/** Matches MAX_ATTRACTORS in src/shaders/nebula-sim.wgsl. */
export const MAX_ATTRACTORS = 6;
/** Matches @workgroup_size(64) in src/shaders/nebula-sim.wgsl. */
export const WORKGROUP_SIZE = 64;
/** Matches struct Particle in src/shaders/lib/particle.wgsl. */
export const FLOATS_PER_PARTICLE = 8;
export const BYTES_PER_PARTICLE = FLOATS_PER_PARTICLE * 4;

export interface NebulaPalette {
  /** Colour of slow-moving particles, linear RGB in [0,1]. */
  colorLow: readonly [number, number, number];
  /** Colour at `speedRange`, linear RGB in [0,1]. */
  colorHigh: readonly [number, number, number];
}

/**
 * Tuning, chosen by rendering the field headlessly at a range of values and
 * looking at the results. Broadly: the flow supplies motion, gravity supplies
 * structure, and the two have to stay in balance — push gravity much past this
 * and the whole population collapses onto the attractors within a few seconds.
 */
export const TUNING = {
  /** Simulation units per noise cell. Lower is larger, smoother structure. */
  noiseScale: 1.4,
  noiseSpeed: 0.12,
  flowSpeed: 0.3,
  gravity: 0.03,
  /** Keeps the attractor force finite at its centre. */
  softening: 0.12,
  damping: 0.988,
  maxSpeed: 0.8,
  lifespan: 14,
  pointerRadius: 0.28,
  pointerForce: 0.6,
  /** Sprite radius in clip-space units before the aspect correction. */
  spriteRadius: 0.005,
  opacity: 0.16,
  /** Speed that maps to colorHigh. */
  speedRange: 0.22,
  fadeTime: 1.2,
} as const;

export const ATTRACTOR_COUNT = 4;

/**
 * Attractor layout in simulation space (x scaled by aspect, y in [0,1]).
 * Off-centre and unequal so the field never looks symmetric. Unused slots carry
 * mass 0, which the shader skips.
 */
export function attractorLayout(aspect: number): number[][] {
  const points: Array<[number, number, number]> = [
    [0.26, 0.64, 1.0],
    [0.74, 0.36, 0.85],
    [0.52, 0.82, 0.45],
    [0.44, 0.18, 0.5],
  ];
  const slots = points.map(([x, y, mass]) => [x * aspect, y, mass, 0]);
  while (slots.length < MAX_ATTRACTORS) slots.push([0, 0, 0, 0]);
  return slots;
}

/**
 * The half of the simulation uniforms that only changes on resize.
 * `dt`, `time`, `pointer` and `pointerActive` are written per frame.
 */
export function simStatics(opts: {
  aspect: number;
  count: number;
  reducedMotion?: boolean;
}) {
  return {
    attractors: attractorLayout(opts.aspect),
    bounds: [opts.aspect, 1],
    count: opts.count,
    attractorCount: ATTRACTOR_COUNT,
    pointerRadius: TUNING.pointerRadius,
    pointerForce: TUNING.pointerForce,
    noiseScale: TUNING.noiseScale,
    noiseSpeed: TUNING.noiseSpeed,
    flowSpeed: opts.reducedMotion ? TUNING.flowSpeed * 0.45 : TUNING.flowSpeed,
    gravity: TUNING.gravity,
    softening: TUNING.softening,
    damping: TUNING.damping,
    maxSpeed: TUNING.maxSpeed,
    lifespan: TUNING.lifespan,
    // Per-frame fields still need a value before the first dispatch.
    pointer: [0, 0],
    pointerActive: 0,
    dt: 0,
    time: 0,
  };
}

/** The render uniforms. */
export function viewUniforms(opts: { aspect: number; palette: NebulaPalette }) {
  return {
    bounds: [opts.aspect, 1],
    // Clip space is normalised per axis, so the x radius is divided by the
    // aspect ratio to keep sprites square on a wide canvas.
    spriteRadius: [TUNING.spriteRadius / opts.aspect, TUNING.spriteRadius],
    colorLow: [...opts.palette.colorLow],
    colorHigh: [...opts.palette.colorHigh],
    speedRange: TUNING.speedRange,
    opacity: TUNING.opacity,
    fadeTime: TUNING.fadeTime,
    lifespan: TUNING.lifespan,
  };
}

/**
 * Initial particle state. Deterministic, so a reload does not restart from a
 * visibly different field, and ages are staggered across the whole lifespan so
 * respawns never happen in visible waves.
 */
export function seedParticles(count: number, aspect: number) {
  // Backed by an explicit ArrayBuffer so the result is a `BufferSource`
  // (a plain `new Float32Array(n)` widens to ArrayBufferLike under TS 5.7+).
  const data = new Float32Array(new ArrayBuffer(count * BYTES_PER_PARTICLE));
  let state = 0x9e3779b9;
  const random = () => {
    // xorshift32 — enough for scatter, and reproducible across browsers.
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0xffffffff;
  };

  for (let i = 0; i < count; i += 1) {
    const offset = i * FLOATS_PER_PARTICLE;
    data[offset] = random() * aspect;
    data[offset + 1] = random();
    // Velocity starts at zero; the flow field takes over immediately.
    const lifeScale = 0.6 + random() * 0.8;
    data[offset + 4] = random() * TUNING.lifespan * lifeScale;
    data[offset + 5] = lifeScale;
  }
  return data;
}

/**
 * Particle budget. The simulation is bound by sprite overdraw rather than by
 * the compute pass, so the count tracks screen area and coarse device class.
 */
export function defaultCount(): number {
  if (typeof window === "undefined") return 40_000;
  const area = window.innerWidth * window.innerHeight;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  if (coarse || window.innerWidth < 768) return 25_000;
  return area > 2_200_000 ? 90_000 : 60_000;
}
