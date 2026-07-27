---
style: immersive-painted-backdrop
tools: [find_image, add_screen_fx, generate_ascii_art]
match: [background image, full-screen, fullscreen, full-bleed, immersive, wallpaper, painted backdrop, hero background, atmospheric background, backdrop image]
requires: fal-images
summary: A generated (FLUX) painting as the page's full-screen fixed backdrop — graded to the palette, scrimmed for legibility, textured so page and image read as one shoot.
---

## The look
The whole page floats over one continuous painted world: an ember-lit valley, a rain-slicked neon street, a sun-shot conservatory — generated to YOUR subject, pinned behind everything, darkened and graded into the identity so content sits on it like credits on a film frame. Sections scroll; the world holds still.

## The pipeline
1. **Source.** `find_image` with `slot: "background"` (2400×1600 — genuinely screen-sized). The provider is generative here, so the query is a painting brief, not a search: name the scene, the material, the light — `"ember-lit fantasy valley mist"`, not `"fantasy vibes"`.
2. **Pin it.** Fixed full-bleed layer behind everything:
   `<div aria-hidden="true" style="position:fixed;inset:0;z-index:0"><img src="…" alt="" style="width:100%;height:100%;object-fit:cover"></div>`
   with ALL content in a sibling wrapper at `position:relative;z-index:1`.
3. **Scrim — non-negotiable.** Body text never sits on raw imagery. Give content sections a translucent panel of the token background (`background:color-mix(in oklab, var(--asa-color-bg) 82%, transparent)`), or lay a full-height gradient scrim over the image (`linear-gradient(180deg, transparent, var(--asa-color-bg) 85%)`) so lower sections land on solid ground.
4. **Grade + texture** so the image belongs to the identity: a CSS filter tint toward the palette (`filter:saturate(.9) …` or an overlay of `var(--asa-color-bg)` at 30–50%), then ONE bench texture over the top — a transparent low-opacity ascii layer, grain, or halftone — the shared-shoot cue.
5. Aspect note: the backdrop is `object-fit:cover`, so compose the query for a CENTER subject that survives cropping at both 32:9 and 9:16.

## Exemplars
When: the page backdrop — one continuous painted world behind everything.
```json
{"tool": "find_image", "args": {"query": "ember-lit fantasy valley mist", "slot": "background"}}
```
When: the backdrop should read "shot on a lens" — grade the sourced hero into a cinematic frame instead of using CSS filters.
```json
{"tool": "add_screen_fx", "args": {"effect": "film", "subject": "ember-lit fantasy valley", "intensity": 0.6, "aspect": "16:9", "scale": "lg"}}
```
When: the shared-shoot texture layer over the pinned image (step 4).
```json
{"tool": "generate_ascii_art", "args": {"subject": "drifting mist", "style": "dither", "color": "quantize", "transparent": true}}
```

## Without fal
On a stock provider this recipe stands down: `slot: "background"` returns a stock photo, and a full-bleed stock backdrop is exactly the slop the craft rules ban. Use the ascii BACKGROUND role (a low-opacity glyph texture) or a token gradient as the backdrop instead.

## Failure modes
White body text straight on the image — always the scrim (step 3); the slop version of this look skips it. A busy, subject-centered painting fighting the content — brief for ATMOSPHERE (sky, mist, distance), keep focal detail in the outer thirds. `position:fixed` jank on mobile Safari — acceptable degradation is `position:absolute` on small viewports. Skipping the grade/texture (step 4) — an ungraded photo behind token-colored UI reads as two different websites stacked.
