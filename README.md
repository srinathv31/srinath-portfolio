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
| `/v7` | `ParticleMorph` | **WebGPU compute + HDR bloom** |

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

## `/v7` — the morphing field

The landing page. Up to a million particles, simulated entirely on the GPU,
continuously morphing between five formations on a ~7.4 second cycle:

| # | Formation | |
|---|---|---|
| 01 | Signature | the particles assemble into `SRINATH` |
| 02 | Sphere | an even shell |
| 03 | Galaxy | bulge, three logarithmic arms, halo |
| 04 | Trefoil | a (2,3) torus knot swept into a tube |
| 05 | Harmonic | a spherical-harmonic surface |

Every formation except the signature is a **pure function of the particle
index**, so changing shape costs one uniform write rather than a buffer upload —
at a million particles that is four bytes instead of 32 MB per transition. Each
particle staggers its own transition, so the field dissolves and reassembles as
a wave rather than snapping.

The signature is the exception: it needs real data, sampled from stroke-based
letterforms in `src/lib/letterforms.ts`. Those are deliberately not
`canvas.fillText` — a webfont that has not loaded yet rasterises as a fallback
face, which would change the headline's shape depending on network timing, and
this way the headless preview renders byte-identical letterforms to the browser.

Rendering is three stages:

1. A million camera-facing billboards into an `rgba16float` target, deliberately
   exceeding 1.0 so there are real highlights.
2. A bloom chain — bright extraction with a soft knee, then separable Gaussian
   blur at half and quarter resolution.
3. Composite: two bloom mips, ACES tonemap, vignette, chromatic aberration, and
   animated grain (which is what keeps the large dark gradients from banding in
   8-bit output).

Some things that are less obvious than they look:

- **The camera sways rather than orbits.** A full orbit is tempting, but the
  signature and the galaxy both lie in the XY plane facing the camera, so a
  quarter turn puts them edge-on and the name becomes an unreadable smear.
- **Each formation carries a density multiplier.** A trefoil concentrates a
  million particles into a thin tube and clips to white; the harmonic spreads
  them over a surface. Without per-formation compensation the exposure can only
  ever be right for one of the five.
- **The subject scales to the frustum.** Formations are defined in world units,
  so on a portrait phone a fixed radius runs them off both edges.
- Falls back to the WebGL `SkyAndSea` scene when WebGPU is unavailable, with the
  chapter selector hidden rather than left as controls that do nothing.

`node scripts/preview-morph.mjs` renders the cycle headlessly as a contact
sheet, using the same schedule, camera and parameters the site does.

## Verifying shaders

**`next build` and `next dev` never validate WGSL.** Neither the Turbopack path
nor the webpack loader does; both exit `0` and ship invalid shaders unchanged.
Do not use them as a shader compiler.

The gate is:

```bash
npm run verify:shaders
```

which resolves every `.wgsl` import graph, validates it against a real WebGPU
device, then renders both pipelines headlessly and asserts on the pixels and
particle state that come back — that particles moved, stayed in bounds,
respected the speed clamp, contain no NaNs, that the structs still line up with
what the params modules write, that the `/v7` field actually converges onto the
signature, that the signature fits the camera frustum at the tested aspect, and
that the schedule visits all five formations.

The assertions have teeth: breaking a struct's field order, a WGSL identifier,
the spring constant, or the responsive fit all fail it with a non-zero exit.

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
