/**
 * Stroke-based letterforms and the sampler that turns them into particle
 * targets.
 *
 * Deliberately not `canvas.fillText`. Two reasons: a webfont that has not
 * loaded yet silently rasterises as a fallback face, which would change the
 * shape of the headline formation depending on network timing; and doing it
 * this way means the headless preview renders byte-identical letterforms to the
 * browser, so what I look at offline is what ships.
 *
 * Each glyph is a set of polylines in a unit box — x and y both in [0,1], y up.
 * Rasterising is then just "distance to the nearest segment", which gives
 * uniform stroke weight and naturally rounded joins and terminals.
 */

export type Polyline = ReadonlyArray<readonly [number, number]>;

export interface Glyph {
  /** Advance width relative to cap height. */
  readonly width: number;
  readonly strokes: ReadonlyArray<Polyline>;
}

/** Geometric, slightly condensed caps. Only the letters actually used. */
export const GLYPHS: Record<string, Glyph> = {
  S: {
    width: 0.78,
    strokes: [
      [
        [0.74, 0.87], [0.6, 1.0], [0.22, 1.0], [0.04, 0.88], [0.04, 0.68],
        [0.22, 0.56], [0.56, 0.5], [0.74, 0.38], [0.74, 0.15], [0.56, 0.0],
        [0.18, 0.0], [0.03, 0.12],
      ],
    ],
  },
  R: {
    width: 0.76,
    strokes: [
      [[0.05, 0.0], [0.05, 1.0]],
      [[0.05, 1.0], [0.5, 1.0], [0.72, 0.87], [0.72, 0.68], [0.5, 0.55], [0.05, 0.55]],
      [[0.4, 0.55], [0.74, 0.0]],
    ],
  },
  I: {
    width: 0.3,
    strokes: [[[0.15, 0.0], [0.15, 1.0]]],
  },
  N: {
    width: 0.82,
    strokes: [
      [[0.05, 0.0], [0.05, 1.0]],
      [[0.05, 1.0], [0.74, 0.0]],
      [[0.74, 0.0], [0.74, 1.0]],
    ],
  },
  A: {
    width: 0.82,
    strokes: [
      [[0.04, 0.0], [0.4, 1.0], [0.76, 0.0]],
      [[0.16, 0.33], [0.64, 0.33]],
    ],
  },
  T: {
    width: 0.72,
    strokes: [
      [[0.02, 1.0], [0.7, 1.0]],
      [[0.36, 1.0], [0.36, 0.0]],
    ],
  },
  H: {
    width: 0.82,
    strokes: [
      [[0.05, 0.0], [0.05, 1.0]],
      [[0.74, 0.0], [0.74, 1.0]],
      [[0.05, 0.52], [0.74, 0.52]],
    ],
  },
  V: {
    width: 0.8,
    strokes: [[[0.04, 1.0], [0.4, 0.0], [0.76, 1.0]]],
  },
  E: {
    width: 0.72,
    strokes: [
      [[0.05, 0.0], [0.05, 1.0]],
      [[0.05, 1.0], [0.68, 1.0]],
      [[0.05, 0.52], [0.56, 0.52]],
      [[0.05, 0.0], [0.68, 0.0]],
    ],
  },
  K: {
    width: 0.78,
    strokes: [
      [[0.05, 0.0], [0.05, 1.0]],
      [[0.72, 1.0], [0.05, 0.44]],
      [[0.3, 0.63], [0.74, 0.0]],
    ],
  },
};

interface Segment {
  ax: number; ay: number; bx: number; by: number;
}

/**
 * Lays a string out on the baseline and returns its segments in a space where
 * y is up, x starts at 0, and cap height is 1.
 */
function layout(text: string, tracking: number): { segments: Segment[]; width: number } {
  const segments: Segment[] = [];
  let pen = 0;

  for (const char of text.toUpperCase()) {
    if (char === " ") {
      pen += 0.45 + tracking;
      continue;
    }
    const glyph = GLYPHS[char];
    if (!glyph) continue;

    for (const stroke of glyph.strokes) {
      for (let i = 0; i < stroke.length - 1; i += 1) {
        segments.push({
          ax: pen + stroke[i][0], ay: stroke[i][1],
          bx: pen + stroke[i + 1][0], by: stroke[i + 1][1],
        });
      }
    }
    pen += glyph.width + tracking;
  }

  return { segments, width: Math.max(pen - tracking, 1e-6) };
}

export interface TextTargetOptions {
  /** How many target positions to produce — one per particle. */
  count: number;
  /** Stroke weight relative to cap height. */
  weight?: number;
  /** Extra space between glyphs, relative to cap height. */
  tracking?: number;
  /**
   * Largest half-width the headline may occupy, in pre-radius units (the
   * shader multiplies these targets by the formation radius).
   */
  maxHalfWidth: number;
  /** Largest half-height, same units. */
  maxHalfHeight: number;
  /** Deterministic seed, so a reload reproduces the same assembly. */
  seed?: number;
}

/**
 * Produces `count` xy positions distributed evenly over the strokes of `text`.
 *
 * Sampling is by stroke length rather than over a rasterised bitmap: pick a
 * segment with probability proportional to its length, pick a point along it,
 * then jitter perpendicular to it by the stroke weight. That gives an exactly
 * uniform line density at any particle count and costs O(count) with no
 * intermediate image — a 1024x256 mask plus rejection sampling would be both
 * slower and blockier at the terminals.
 *
 * The returned array is xy pairs in [-1,1]-ish units, ready to be multiplied by
 * the formation radius in the shader.
 */
export function textTargets(text: string, options: TextTargetOptions) {
  const {
    count,
    weight = 0.1,
    tracking = 0.14,
    maxHalfWidth,
    maxHalfHeight,
    seed = 0x2f6e2b1,
  } = options;

  const { segments, width } = layout(text, tracking);
  const result = new Float32Array(new ArrayBuffer(count * 2 * 4));
  if (segments.length === 0) return result;

  // Cumulative length table for length-proportional segment selection.
  const cumulative = new Float64Array(segments.length);
  let total = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const s = segments[i];
    total += Math.hypot(s.bx - s.ax, s.by - s.ay);
    cumulative[i] = total;
  }

  let state = seed >>> 0;
  const random = () => {
    // xorshift32 — reproducible across engines, which matters because the
    // headless preview and the browser must produce the same headline.
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };

  // Fit inside the caller's box. The layout is `width` wide and 1 tall in cap
  // heights, so the two constraints are half-width = width*unit/2 and
  // half-height = unit/2. Taking the smaller keeps the headline inside the
  // camera frustum at any aspect — without this a portrait phone runs the name
  // off both edges of the screen.
  const unit = Math.min((2 * maxHalfWidth) / width, 2 * maxHalfHeight);
  const offsetX = -(width * unit) / 2;
  const offsetY = -(1 * unit) / 2;

  for (let i = 0; i < count; i += 1) {
    // Binary search the cumulative table.
    const pick = random() * total;
    let lo = 0;
    let hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < pick) lo = mid + 1;
      else hi = mid;
    }
    const s = segments[lo];

    const t = random();
    let x = s.ax + (s.bx - s.ax) * t;
    let y = s.ay + (s.by - s.ay) * t;

    // Jitter inside a disc of the stroke's half-weight. sqrt keeps the density
    // uniform across the disc rather than clustering on the centreline.
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * weight * 0.5;
    x += Math.cos(angle) * radius;
    y += Math.sin(angle) * radius;

    result[i * 2] = offsetX + x * unit;
    result[i * 2 + 1] = offsetY + y * unit;
  }

  return result;
}

/** Exposed for tests: the laid-out advance width of `text` in cap heights. */
export function textWidth(text: string, tracking = 0.14): number {
  return layout(text, tracking).width;
}
