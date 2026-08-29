# srinath-portfolio

Next.js portfolio with a set of generative background scenes, one per route.

## The scenes

| Route | Component | Tech |
|---|---|---|
| `/` | `SkyAndSea` | WebGL 1 |
| `/v2` | `ConstellationNetwork` | WebGL 1 |
| `/v3` | `FlowField` | WebGL 1 |
| `/v4` | `GravitationalOrbits` | WebGL 1 |
| `/v5` | `ParticleSea` | WebGL 1 |
| `/v6` | `Nebula` | **WebGPU compute**, via [vgpu](https://vgpu.sh) |

## `/v6` — the WebGPU nebula

The five WebGL scenes all run their simulation in JavaScript and re-upload a
vertex buffer every frame. WebGL 1 has no compute shaders and no storage
buffers, so that is the only option available to them, and it is what caps them
at 80–250 particles.

`/v6` moves the whole simulation onto the GPU:

- **`src/shaders/nebula-sim.wgsl`** — a `@compute` kernel that advects every
  particle through a divergence-free curl-noise flow field, a set of
  gravitational attractors, and a pointer force. State lives in a ping-ponged
  storage buffer.
- **`src/shaders/nebula-draw.wgsl`** — instanced sprites that read particle
  state straight out of the buffer the compute pass just wrote, stretched along
  the velocity vector so fast particles read as motion.
- **`src/lib/nebula.ts`** — the pipeline; framework-free, returns a teardown.
- **`src/lib/nebula-params.ts`** — tuning and buffer layout, deliberately free
  of any `vgpu` import so the shader gate can exercise the same values.

The practical difference: **~90,000 particles instead of ~200**, and the CPU
writes about 120 bytes of uniforms per frame instead of re-uploading ~110 KB of
vertex data. Positions never leave VRAM.

Other things that fall out of the port:

- A theme change is a uniform write, not a teardown. The WebGL scenes rebuild
  their entire GL context — recompiling shaders and re-randomising particles —
  every time the theme toggles.
- The simulation pauses in a hidden tab.
- If WebGPU is unavailable, or the adapter will not grant
  `maxStorageBuffersInVertexStage`, the component falls back to the WebGL
  `SkyAndSea` scene.

## Verifying shaders

**`next build` and `next dev` never validate WGSL.** Neither the Turbopack path
nor the webpack loader does; both exit `0` and ship invalid shaders unchanged.
Do not use them as a shader compiler.

The gate is:

```bash
npm run verify:shaders
```

which resolves every `.wgsl` import graph, validates it against a real WebGPU
device, then renders the pipeline headlessly and asserts on the pixels and on
the particle state that come back — that particles moved, stayed in bounds,
respected the speed clamp, contain no NaNs, and that the `Particle` struct still
lines up with what `nebula-params.ts` writes.

It needs a device. On a machine without a GPU (CI containers included):

```bash
npx vgpu install-software-renderer   # portable Mesa lavapipe, ~22 MB
```

`npm run check:wgsl` is the faster compile-only check.

## Development

```bash
npm run dev      # http://localhost:3000
npm run build
npm run lint
```

`.wgsl` files are resolved by `@vgpu/wgsl/loader-webpack`, registered for both
Turbopack and webpack in `next.config.ts`. The ambient type for `*.wgsl` imports
lives in `src/wgsl-env.d.ts`.
