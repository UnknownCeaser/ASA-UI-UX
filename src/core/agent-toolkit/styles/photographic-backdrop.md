---
style: photographic-backdrop
tools: [find_image, add_screen_fx, generate_ascii_art]
match: [real photo, photograph, photography, photo background, photo backdrop, full-screen photo, photo-led, cinematic photo, editorial photo, hero photo]
summary: A REAL photograph as the page's full-bleed backdrop — graded, scrimmed, and textured so it reads as art direction, not a stock drop.
---

## The look
One photograph carries the whole page's atmosphere — a rain-blurred city at dusk behind an editorial, a macro fabric weave behind a fashion label, a mountain haze behind an outdoors brand. Content floats over it on translucent token panels. The difference between this and the stock-photo slop it superficially resembles is entirely in the TREATMENT: the photo is graded into the identity and never carries raw text.

## The pipeline
1. **Source.** `find_image` with `slot: "background"` (2400×1600). Query for a photographable scene with a mood, not a concept: `"rain-blurred city dusk"`, `"linen weave macro"` — the photo must read at a glance while cropped by `object-fit:cover` at any aspect.
2. **Pin it** behind everything:
   `<div aria-hidden="true" style="position:fixed;inset:0;z-index:0"><img src="…" alt="" style="width:100%;height:100%;object-fit:cover"></div>`
   with all content in a sibling at `position:relative;z-index:1`.
3. **Scrim — non-negotiable.** Running text sits on translucent token panels (`background:color-mix(in oklab, var(--asa-color-bg) 80%, transparent)`) or above a full-height gradient scrim into `var(--asa-color-bg)`. Headlines may sit on the photo only over its quiet regions.
4. **Grade** the photo into the identity — either CSS (`filter` tint + an overlay of the token bg at 30–50%) or, for a cinematic identity, run the hero through `add_screen_fx` (film/grade) and use THAT as the backdrop band instead.
5. **Texture** one bench layer over it (grain via screen-fx, a faint halftone/dither ascii layer) — the shared-shoot cue that fuses photo and UI.

## Exemplars
When: the page's atmospheric backdrop — a real photograph, cover-cropped.
```json
{"tool": "find_image", "args": {"query": "rain-blurred city dusk", "slot": "background"}}
```
When: the identity is cinematic — grade the photo into a filmic band rather than CSS-filtering it.
```json
{"tool": "add_screen_fx", "args": {"effect": "grade", "subject": "rain-blurred city dusk", "intensity": 0.7, "aspect": "16:9", "scale": "lg"}}
```
When: the fusing texture layer over the pinned photo.
```json
{"tool": "generate_ascii_art", "args": {"subject": "film grain wash", "style": "dither", "color": "quantize", "transparent": true}}
```

## Failure modes
Text straight on the photo — the scrim is the whole game; skipping it recreates the exact slop the craft rules ban. A photo with a centered subject that fights the layout — pick atmosphere (weather, texture, distance), keep subjects in the outer thirds. Ungraded photo under token-colored UI — reads as two unrelated sites; always step 4. Using `slot: "hero"` (1600×900) for a full-page backdrop — use `"background"` (2400×1600) or it softens on large screens.
