---
style: glass-loupe-showcase
tools: [add_lens, generate_illustration]
match: [luxe, jewellery, product, showcase, detail, macro, deco, noir-gold, premium]
summary: One macro-detailed hero under a cursor-following glass loupe — a single add_lens call with a photographer's subject, optionally flanked by a bespoke emblem from generate_illustration.
---

## The look
A dark-ground macro photograph — engraved metal, watch guts, fabric weave — sits as an inspection plate, and a circular glass with an accent-token rim, cast shadow, and specular highlight follows the pointer, painting a genuinely magnified 2.4× copy of the same image beneath it. The page invites you to lean in; nothing else on the page competes for the hand.

## The pipeline
1. Pick ONE surface — the page's hard limit is one lens; a second call is refused. Spend it where texture is densest.
2. Phrase `subject` like a shot list: object + material + camera distance ("gold pocket watch macro", "silk brocade weave closeup"). It is a stock-photo query against Pexels/Unsplash (fal only if the user opted into `ASA_IMAGE_PROVIDER=fal`); vibe words retrieve nothing magnifiable. Omit `subject` and the engine queries the brand name, falling back to an always-on token dot-grid pattern if keyless.
3. Call `add_lens`. Luxe reads want restraint: `scale: "sm"` (140px jeweler's monocle) or `"md"`, with `aspect: "1:1"` for a square plate or `"16:9"` for a wide hero. Zoom is fixed — you choose photo, crop, and glass size only.
4. Drop the returned `<!--asa-asset:ID-->` placeholder inside a framed figure so the plate reads curated, e.g.:
   `<section class="loupe-stage"><!--asa-asset:ID--><figcaption>Detail, hand-engraved casework</figcaption></section>`
5. Optional companion: one `generate_illustration` emblem (`scale: "sm"`, `transparent: true`) as a section motif beside or above the plate — bespoke vector in the identity's palette, gilded automatically under art-deco-luxe/steampunk archetypes. It does not feed the lens; it dresses the stage.

## Exemplars
When: jewellery or horology identity, square inspection plate in a split layout.
```json
{"tool": "add_lens", "args": {"subject": "gold pocket watch macro", "aspect": "1:1", "scale": "sm"}}
```

When: textile or fashion identity, full-width hero that rewards magnification.
```json
{"tool": "add_lens", "args": {"subject": "silk brocade fabric weave closeup", "aspect": "16:9", "scale": "md"}}
```

When: dressing the loupe section with an on-palette deco motif over the section background.
```json
{"tool": "generate_illustration", "args": {"subject": "sunburst fan emblem", "scale": "sm", "transparent": true}}
```

## Failure modes
- **Low-detail subject** ("blue gradient", brand slogans): the 2.4× glass reveals nothing and the interaction reads broken. Name texture at macro distance, or omit `subject` and let the dot-grid pattern carry it.
- **Calling add_lens twice**: the second call returns a cap message; decide the one surface up front.
- **`lg` glass on a shallow banner**: a 260px loupe covers half the image and can't reach the edges — big glass needs a tall crop (`4:3` or portrait in a side column, never `9:16` full-width).
- **Load-bearing content "inside the zoom"**: on touch/coarse pointers the loupe never appears; the plain photo plus caption must stand alone.

## Notes
Material and palette for the companion emblem come from the archetype (art-deco-luxe gilds it champagne-to-bronze); never restate colors in the illustration subject — it fights the recolor pipeline.
