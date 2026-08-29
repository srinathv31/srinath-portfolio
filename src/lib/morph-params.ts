/**
 * Parameters, formation schedule, and buffer layout for the morphing field.
 *
 * Free of any `vgpu` or `.wgsl` import so both the browser runtime
 * (src/lib/morph.ts) and the headless gate (scripts/verify-shaders.mjs) load
 * the same values. A field that drifts out of sync with a WGSL struct then
 * fails the gate instead of rendering nothing on the site.
 */

/** Matches @workgroup_size(64) in src/shaders/morph-sim.wgsl. */
export const WORKGROUP_SIZE = 64;
/** Matches struct MorphParticle: vec3 position, seed, vec3 velocity, flare. */
export const FLOATS_PER_PARTICLE = 8;
export const BYTES_PER_PARTICLE = FLOATS_PER_PARTICLE * 4;

/**
 * `density` compensates for how tightly each formation packs the same particle
 * count. A trefoil concentrates a million particles into a thin tube and blows
 * out to white; the nebula spreads them through a volume and nearly vanishes.
 * Without this the exposure can only ever be right for one of the five.
 */
export const FORMATIONS = [
  { name: "Signature", caption: "the name, assembled", density: 0.5 },
  { name: "Sphere", caption: "an even shell", density: 1.0 },
  { name: "Galaxy", caption: "bulge, arms, halo", density: 1.15 },
  { name: "Trefoil", caption: "a knot that will not undo", density: 0.38 },
  { name: "Harmonic", caption: "a sphere, folded", density: 0.9 },
] as const;

export const FORMATION_COUNT = FORMATIONS.length;

/** The word the particles spell in the first formation. */
export const SIGNATURE_TEXT = "SRINATH";

/** Seconds a formation is held before the next transition begins. */
export const HOLD_SECONDS = 4.6;
/** Seconds a transition takes. */
export const MORPH_SECONDS = 2.8;
export const CYCLE_SECONDS = HOLD_SECONDS + MORPH_SECONDS;

export const TUNING = {
  /** Spring constant pulling a particle to its formation target. */
  stiffness: 19,
  /** Velocity retained per 60Hz step. */
  damping: 0.86,
  /** Curl-noise amplitude once a formation has settled. */
  turbulence: 0.26,
  /** Extra turbulence at the midpoint of a transition, so shapes dissolve. */
  morphTurbulence: 2.6,
  noiseScale: 0.55,
  /** Overall radius of every formation, in world units. */
  scale: 1.7,

  pointerRadius: 0.85,
  pointerStrength: 26,
  /** Seconds for a pointer flare to fade. */
  flareDecay: 0.7,

  /** Billboard radius in world units, before per-particle jitter. */
  spriteSize: 0.006,
  /** Speed mapping to the hot end of the palette. */
  speedRange: 2.2,
  /** Per-particle brightness. Low, because a million of them accumulate. */
  opacity: 0.1,
  exposure: 1,
  /** Distance over which particles fade out, giving the volume depth. */
  fadeDistance: 9,
  /** Extra brightness on pointer-touched particles. */
  flareBoost: 3,

  bloomThreshold: 0.6,
  bloomKnee: 0.35,
  bloomStrength: 0.7,
  compositeExposure: 1.1,
  vignette: 0.55,
  grain: 0.012,
  aberration: 0.0025,

  /** Camera. */
  fov: 38,
  cameraDistance: 4.6,
  cameraHeight: 0.5,
  /**
   * The camera sways within +/- `swayAmplitude` rather than orbiting.
   *
   * A full orbit looks tempting but destroys the piece: the signature and the
   * galaxy both lie in the XY plane facing the camera, so a quarter turn puts
   * them edge-on and the name becomes an unreadable smear. A bounded sway keeps
   * every formation legible while still giving real parallax and depth.
   */
  swayAmplitude: 0.3,
  /** Radians per second of the sway's phase. */
  swaySpeed: 0.17,
  /** Vertical component of the sway, in world units. */
  swayHeight: 0.42,
  /** How far the pointer tilts the camera, in radians. */
  parallax: 0.09,
} as const;

export interface MorphPalette {
  /** Slow particles. */
  cool: readonly [number, number, number];
  /** Fast particles. */
  hot: readonly [number, number, number];
  /** Particles the pointer has just pushed. */
  flare: readonly [number, number, number];
  /** Page colour the field composites over. */
  background: readonly [number, number, number];
}

/**
 * Particle budget.
 *
 * The field is bound by sprite overdraw, not by the compute pass — a million
 * particles is roughly 6M vertices and a lot of blended fragments. Scaled by
 * device class rather than measured, since a runtime benchmark would have to
 * run during the very frames that matter most.
 */
export function defaultCount(): number {
  if (typeof window === "undefined") return 250_000;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  if (coarse || window.innerWidth < 768) return 180_000;
  const area = window.innerWidth * window.innerHeight;
  if (area > 3_500_000) return 1_000_000;
  return area > 1_800_000 ? 750_000 : 500_000;
}

/**
 * Where the cycle is at time `t`.
 *
 * Returns the two formations being blended and an eased 0..1 between them.
 * `from === to` with `morph === 0` during a hold.
 */
export function scheduleAt(
  t: number,
  order: readonly number[],
): { from: number; to: number; morph: number; active: number } {
  const cycle = Math.floor(t / CYCLE_SECONDS);
  const phase = t - cycle * CYCLE_SECONDS;

  const from = order[cycle % order.length];
  const to = order[(cycle + 1) % order.length];

  if (phase < HOLD_SECONDS) {
    return { from, to: from, morph: 0, active: from };
  }

  const raw = (phase - HOLD_SECONDS) / MORPH_SECONDS;
  // Smootherstep: zero first *and* second derivative at both ends, so the
  // field neither jerks into motion nor snaps to a stop.
  const morph = raw * raw * raw * (raw * (raw * 6 - 15) + 10);
  // The label flips at the halfway point, when the old shape is gone.
  return { from, to, morph, active: raw < 0.5 ? from : to };
}

/** Initial particle state: a loose ball, so the first formation visibly assembles. */
export function seedParticles(count: number, radius = 3.2) {
  const data = new Float32Array(new ArrayBuffer(count * BYTES_PER_PARTICLE));
  let state = 0x1f123bb5;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };

  for (let i = 0; i < count; i += 1) {
    const offset = i * FLOATS_PER_PARTICLE;
    // Uniform in the ball: cube root of a uniform for the radius.
    const theta = random() * Math.PI * 2;
    const z = random() * 2 - 1;
    const r = Math.cbrt(random()) * radius;
    const planar = Math.sqrt(Math.max(0, 1 - z * z));
    data[offset] = Math.cos(theta) * planar * r;
    data[offset + 1] = z * r;
    data[offset + 2] = Math.sin(theta) * planar * r;
    data[offset + 3] = random(); // seed
    // velocity starts at zero; flare (offset + 7) starts at zero
  }
  return data;
}

export type Vec3 = [number, number, number];

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/**
 * Camera position and basis at a given time.
 *
 * The basis is needed in three places — the view matrix, the billboard
 * orientation, and the pointer ray — so it lives here rather than being derived
 * three times. `parallax` values are the smoothed pointer position in NDC.
 */
export function cameraAt(
  clock: number,
  parallaxX = 0,
  parallaxY = 0,
  reducedMotion = false,
): { eye: Vec3; right: Vec3; up: Vec3; forward: Vec3 } {
  const phase = reducedMotion ? 0 : clock * TUNING.swaySpeed;
  const angle = Math.sin(phase) * TUNING.swayAmplitude + parallaxX * TUNING.parallax;
  // A second, slower harmonic on height so the motion never looks like a loop.
  const height =
    TUNING.cameraHeight +
    Math.sin(phase * 0.61) * TUNING.swayHeight +
    parallaxY * TUNING.parallax * 2;
  const eye: Vec3 = [
    Math.sin(angle) * TUNING.cameraDistance,
    height,
    Math.cos(angle) * TUNING.cameraDistance,
  ];
  // The camera always looks at the origin, so forward is just -eye normalised.
  const forward = normalize([-eye[0], -eye[1], -eye[2]]);
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return { eye, right, up, forward };
}

/** Opacity multiplier for the formation blend at time `t`. */
export function densityAt(from: number, to: number, morph: number): number {
  const a = FORMATIONS[from]?.density ?? 1;
  const b = FORMATIONS[to]?.density ?? 1;
  return a + (b - a) * morph;
}

/** Half-extents of the camera frustum at the subject's distance, in world units. */
function frustumAt(aspect: number): { halfWidth: number; halfHeight: number } {
  const halfHeight = Math.tan((TUNING.fov * Math.PI) / 180 / 2) * TUNING.cameraDistance;
  return { halfHeight, halfWidth: halfHeight * aspect };
}

/**
 * Radius the formations are built at, for a given viewport aspect.
 *
 * Formations are defined in world units, so on a portrait phone a fixed radius
 * runs them straight off both edges. Shrinking the whole subject to the
 * frustum keeps every shape fully in frame at any aspect, and reads as the
 * camera pulling back rather than as the shapes changing size.
 */
export function subjectScale(aspect: number): number {
  const { halfWidth, halfHeight } = frustumAt(aspect);
  // The widest formation (the trefoil) reaches about 1.0 x the radius.
  return Math.min(TUNING.scale, halfWidth * 0.82, halfHeight * 0.92);
}

/**
 * The box the signature must fit inside, in pre-radius units (the shader
 * multiplies the targets by the subject radius).
 *
 * Margins keep the name clear of the overlay chrome at the edges of the frame.
 */
export function signatureBox(aspect: number): {
  maxHalfWidth: number;
  maxHalfHeight: number;
} {
  const { halfWidth, halfHeight } = frustumAt(aspect);
  const scale = subjectScale(aspect);
  return {
    maxHalfWidth: (halfWidth * 0.86) / scale,
    maxHalfHeight: (halfHeight * 0.42) / scale,
  };
}
