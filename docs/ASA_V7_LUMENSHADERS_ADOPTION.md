# ASA V7 — Lumenshaders adoption assessment

**Written 2026-07-25.** Assessed from a clone of `github.com/Leonxlnx/lumenshaders` at depth 1.

## Verdict

Adopt, as the implementation of the `surface` axis — after `placement` has been measured. It is a
better fit than the Tier B plan in `ASA_V7_3D_PLAN.md`, which assumed a vendored same-origin three.js
chunk under the no-CDN CSP. Lumenshaders needs no such dependency.

## What it is

MIT (© 2026 Leonxlnx). **3,085 lines of JavaScript, zero external dependencies.** WebGL2 + GLSL,
nine art modes (liquid chrome, silk ribbons, gradient blooms, aura rings, light rays, halftone fields,
data glyphs, reeded glass, pixel mosaics), driven by a parameter synthesizer. Designs serialize to a
compact `LMN1.<base64>` code that reproduces them exactly.

## Why it fits V7 specifically

- **`renderAt(phase)` is a documented deterministic entry point.** Six lines: `getParams()` →
  `pushUniforms(P, phase)` → `drawArrays`. No wall-clock in the render path; `performance.now()` is
  confined to the live playback loop, which V7 would not use for poster generation.
- **37 uniforms — a closed vocabulary with combinatorial reach.** Structure (`mode`, `genome`,
  `synth`, `g1–g3`, `complex`, `cell`, `lines`), geometry (`scale`, `warp`, `stretch`, `flow`,
  `travel`), colour (`c1–c4`, `bg`, `hue`, `sat`, `ca`, `irid`, `mix`, `blend`), material (`gloss`,
  `light`, `glow`, `soft`, `grain`, `vig`, `exposure`, `contrast`), control (`phase`, `seed`, `res`).
- **Colour is an input.** V7 feeds its own design tokens into `c1–c4`/`bg`, so the same mode reads as
  a different family per register — *axes shared, interpretation per-family*, for free.
- **A serialized code is exactly the `ArtistryIntent` contract**, which carries "intent and evidence,
  never implementation code." The document stores `LMN1.…`; the engine reproduces the artifact. No
  model-authored markup, ever.
- **`engine.js` has a single DOM reference.** The render core separates cleanly from the app.

It also replaces hand-written work. The `liquid-chrome` and `depth-planes` SceneField painters added
on 2026-07-24 are bespoke canvas functions, one per variant — enumeration that scales with engineering
hours. Lumenshaders covers "liquid chrome" as one of nine modes across 37 parameters. This is the
composition-over-enumeration argument, already built.

## What to vendor

`js/engine.js` (291 lines) + `js/shaders.js` (682) ≈ **970 lines**, plus the genome/parameter logic
from `js/main.js`. Discard `ui.js`, `modals.js`, `exporter.js`, `gifenc.js`, `webmmux.js`, `zip.js` —
V7 renders in-page and has its own asset pipeline. Vendor rather than depend: one author, no releases,
MIT permits it.

## Risks and mitigations

1. **GPU float precision.** `renderAt` is deterministic on a given GPU; drivers may differ in low bits.
   That would break the exact-digest evidence carry-forward the calibration pipeline depends on.
   **Mitigation, which fits V7's model exactly: pre-render the poster server-side once, pin its
   digest, and treat the live shader as progressive enhancement over the pinned poster.** The governed
   artifact is the poster; the shader is decoration on top of it.
2. **IIFE globals, not ES modules** (`var Engine = (function(){…})()`). Needs a thin wrapper.
3. **No `prefers-reduced-motion`** — pause is a spacebar binding. Wire the media query to the poster,
   which is required anyway for the WebGL2 fallback.
4. **Uber-shader compile cost** on first paint is unmeasured. Benchmark before adopting; a single
   program with 37 uniforms is not free.
5. **WebGL2 required.** Poster-required fail-closed, as with the dotLottie precedent.

## Sequencing

`placement` first — it targets the one failing threshold (genericity 2.125 against a ≤2.00 bar).
Lumenshaders targets the axis after. Three consecutive hypotheses about what moves the bar have been
refuted this session; this should be adopted against a measured baseline rather than on enthusiasm.
