// Bloom, pass 2: separable Gaussian blur.
//
// Run twice per mip — once horizontally, once vertically. Separating the kernel
// turns an NxN blur into 2N taps, and the linear-sampling trick below halves it
// again by fetching two texels per sample at a weighted midpoint.

struct Blur {
  /** Texel step; set to (1/width, 0) horizontally and (0, 1/height) vertically. */
  direction: vec2f,
  /** Multiplies the step, widening the kernel without extra taps. */
  radius: f32,
  _pad: f32,
};

@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var srcSampler: sampler;
@group(0) @binding(2) var<uniform> blur: Blur;

// 9-tap Gaussian folded into 5 linear samples. Offsets are the weighted
// midpoints between texel pairs, so bilinear filtering does half the work.
const OFFSETS = array<f32, 5>(0.0, 1.4117647, 3.2941176, 5.1764706, 7.0588235);
const WEIGHTS = array<f32, 5>(0.1964825, 0.2969069, 0.09447039, 0.0103999, 0.00025);

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let step = blur.direction * blur.radius;
  var sum = textureSampleLevel(src, srcSampler, uv, 0.0).rgb * WEIGHTS[0];
  for (var i = 1u; i < 5u; i = i + 1u) {
    let offset = step * OFFSETS[i];
    sum += textureSampleLevel(src, srcSampler, uv + offset, 0.0).rgb * WEIGHTS[i];
    sum += textureSampleLevel(src, srcSampler, uv - offset, 0.0).rgb * WEIGHTS[i];
  }
  return vec4f(sum, 1.0);
}
