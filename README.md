<p align="center"><img src="assets/sieve-hero.svg" alt="SIEVE — spatial and temporal quantization" width="100%"/></p>

<p align="center"><strong>A compiler for dithered vector motion.</strong><br/>Native SVG. No playback runtime.</p>

The header is compiled by SIEVE itself: a tilted torus, a fixed blue-noise lattice, and rotating illumination. Rebuild it with `npm run hero:build`.

## Relationship to PHASOR

[PHASOR](https://github.com/thelabcorner/Phasor) compiles supported Web Animations API keyframes into native SVG animation. SIEVE applies the same compilation philosophy to spatial quantization: it samples continuous fields, dithers them into discrete marks, and encodes their evolution over time.

Both produce standalone SVG without a playback runtime and report the limits of their compilation fidelity. SIEVE is an independent sister project, not a PHASOR extension or dependency. Its sampled-field compiler and temporal grouping implementation are separate.

## Quick start

```sh
npm ci
npm test
npm run example
npm run playground
```

Open http://127.0.0.1:9298.

```ts
import { compile, fields } from "./dist/index.js";
const { svg, report } = compile({
  width: 640, height: 400,
  source: fields.sphere(),
  cell: { pitch: 5, fill: .82, shape: "square" },
  dither: { method: "bayer", size: 4 },
  palette: ["transparent", "#d4d4d8"],
  motion: { duration: 4000, fps: 24 },
  requireLoopClosure: true,
});
```

Custom fields receive x and y in SVG units, normalized phase t in [0,1], and a context containing width, height and seconds. Fields must be pure and deterministic for reproducible output. Values are clamped to [0,1]. Palette entries represent equally spaced tonal levels, not perceptual color matching. Use transparent as the lowest level for positive marks. Cells outside complete grid rows/columns are omitted. Supersampling averages subcell samples before quantization.

## Algorithms and compilation

- Ordered Bayer, clustered-dot, seeded white-noise rank maps, toroidal Gaussian void-and-cluster blue-noise rank maps and caller-provided rank maps.
- Serpentine Atkinson and Floyd–Steinberg diffusion. Spatial threshold maps remain fixed over time; diffusion is independent per sample and can flicker.
- Static extraction, exact periodic pattern detection, horizontal runs for full square marks, temporal signature grouping and discrete per-palette path frames.
- Auto compares the actual serialized sizes of the two eligible motion representations, choosing the smaller. Budget violations refuse with a typed SieveError. Static frames are available through result.frame(index).
- The compiler records endpoint seam mismatch and can refuse nonclosed loops; otherwise repeated output resets to the first sampled state. Finite playback holds the final sample.
- Optional temporal audits probe intermediate positions and report observed sample-and-hold error. `compileAdaptive` evaluates finite candidate frame rates and selects the smallest eligible output. No claim is made about unsampled times.
- Candidate construction is pruned when a proven lower bound exceeds the byte budget; the report distinguishes skipped encodings from measured sizes. A hard grid cap protects against excessive per-frame allocations.

```ts
import { compileAdaptive, fields } from "./dist/index.js";
const result = compileAdaptive({
  width: 320, height: 200,
  source: fields.sphere(),
  cell: { pitch: 4 },
  motion: { duration: 2000 },
  rates: [12, 18, 24, 30, 48],
  maxMismatch: 0.04,
  subdivisions: 3,
});
console.log(result.trials, result.report.temporalAudit);
```

The playground compiles off the main UI thread using a module worker. The live preview runs as an actual standalone SVG image; paused timeline positions render static sampled states. The displayed live clock approximates image playback timing.

## Examples

<p align="center">
  <a href="examples/studies/01-crystal.svg"><img src="examples/studies/01-crystal.svg" width="32%" alt="Crystal"/></a>
  <a href="examples/studies/02-trefoil.svg"><img src="examples/studies/02-trefoil.svg" width="32%" alt="Trefoil"/></a>
  <a href="examples/studies/03-gyroid.svg"><img src="examples/studies/03-gyroid.svg" width="32%" alt="Gyroid"/></a>
</p>
<p align="center">
  <a href="examples/studies/04-contours.svg"><img src="examples/studies/04-contours.svg" width="48%" alt="Contours"/></a>
  <a href="examples/studies/05-caustic.svg"><img src="examples/studies/05-caustic.svg" width="48%" alt="Interference"/></a>
</p>

<p align="center"><sub>CRYSTAL · TREFOIL · GYROID · CONTOURS · INTERFERENCE</sub></p>

## SVG input

The browser-only adapter (`sampleSvg` from `@thelabcorner/sieve/browser`) accepts a conservative static SVG profile: basic geometry, groups, gradients and clipping with local references. It rejects scripts, event handlers, CSS, fonts, external references, nested SVG, embedded images and animation. It samples alpha, gamma-encoded luminance or darkness via browser Canvas at compile time. This does not embed a raster in the export and is not a general-purpose SVG sanitizer.

## Fidelity

The exact claim is limited to discrete quantized grid states, not continuous motion or exact browser rasterization. Cell geometry rounds to six decimal places; small cells or extreme scales may introduce rounding error. Output is designed for standalone SVG/image use; inline patterns may need ID namespacing. The compiler does not yet implement event-root finding, arbitrary animated SVG ingestion, object-space lattice tracking, or spatiotemporal blue-noise synthesis. See `evidence/` for measured benchmarks and browser validation when generated.

## Commands

`npm test` — portable unit suite. `npm run bench` — measured compiler cases. `npm run test:browser` — Chromium differential. `npm run example` — native SVG studies and header. `npm run playground` — local lab.

## References

Robert Ulichney, [The void-and-cluster method for dither array generation](https://cv.ulichney.com/papers/1993-void-cluster.pdf). [SVG Animations](https://svgwg.org/specs/animations/). PHASOR's compile-and-report architecture.

Experimental source distribution; not published to npm. License not yet selected.
