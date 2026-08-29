// Bloom, pass 1: bright extraction.
//
// Isolates the part of the HDR scene above a threshold, with a soft knee so
// highlights ramp in rather than popping at a hard cutoff.

import { luminanceThreshold } from "@vgpu/wgsl-std/color";

struct Bright {
  threshold: f32,
  /** Width of the soft ramp below the threshold. */
  knee: f32,
  intensity: f32,
  _pad: f32,
};

@group(0) @binding(0) var scene: texture_2d<f32>;
@group(0) @binding(1) var sceneSampler: sampler;
@group(0) @binding(2) var<uniform> bright: Bright;

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let color = textureSampleLevel(scene, sceneSampler, uv, 0.0).rgb;
  let keep = luminanceThreshold(color, bright.threshold, bright.knee);
  return vec4f(keep * bright.intensity, 1.0);
}
