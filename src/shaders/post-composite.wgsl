// Bloom, pass 3: composite and grade.
//
// Combines the HDR scene with the blurred bloom mips, tonemaps once, and adds
// the finishing grade. Everything before this point works in unbounded HDR;
// this is the only pass that produces display-referred colour.

import { tonemapAces } from "@vgpu/wgsl-std/color";
import { saturate } from "@vgpu/wgsl-std/math";
import { hash2 } from "@vgpu/wgsl-std/hash";

struct Composite {
  /** Weight of each bloom mip; wider mips carry the broad halo. */
  bloomStrength: f32,
  exposure: f32,
  /** 0 = no darkening at the edges, 1 = heavy. */
  vignette: f32,
  /** Animated film grain, in output units. */
  grain: f32,
  /** Base colour of the page behind the field. */
  background: vec3f,
  time: f32,
  /** Chromatic aberration in texels at the frame edge. */
  aberration: f32,
  _pad0: f32,
  _pad1: f32,
  _pad2: f32,
};

@group(0) @binding(0) var scene: texture_2d<f32>;
@group(0) @binding(1) var bloomNear: texture_2d<f32>;
@group(0) @binding(2) var bloomFar: texture_2d<f32>;
@group(0) @binding(3) var linearSampler: sampler;
@group(0) @binding(4) var<uniform> composite: Composite;

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let centred = uv - vec2f(0.5);
  let radius = length(centred);

  // Chromatic aberration: sample the channels along slightly different scales,
  // strengthening toward the edge. Subtle here — it reads as lens character
  // rather than an effect.
  let shift = composite.aberration * radius * radius;
  let dir = select(normalize(centred), vec2f(0.0), radius < 1e-5);
  let r = textureSampleLevel(scene, linearSampler, uv + dir * shift, 0.0).rgb.r;
  let g = textureSampleLevel(scene, linearSampler, uv, 0.0).rgb.g;
  let b = textureSampleLevel(scene, linearSampler, uv - dir * shift, 0.0).rgb.b;
  var color = vec3f(r, g, b);

  // Two bloom mips: the near one keeps highlights crisp, the far one carries a
  // wide atmospheric halo. Summing two scales reads far better than one.
  let near = textureSampleLevel(bloomNear, linearSampler, uv, 0.0).rgb;
  let far = textureSampleLevel(bloomFar, linearSampler, uv, 0.0).rgb;
  color += (near + far * 1.35) * composite.bloomStrength;

  color *= composite.exposure;

  // Tonemap in HDR, before anything display-referred is added.
  color = tonemapAces(color);

  // The field is premultiplied over the page colour.
  color += composite.background;

  // Vignette, squared for a gentler shoulder.
  let falloff = 1.0 - composite.vignette * saturate(radius * 1.45) * saturate(radius * 1.45);
  color *= falloff;

  // Animated grain breaks up banding in the large dark gradients, which 8-bit
  // output would otherwise show as visible steps.
  let noise = hash2(uv * 1024.0 + vec2f(composite.time * 60.0)).x - 0.5;
  color += noise * composite.grain;

  return vec4f(color, 1.0);
}
