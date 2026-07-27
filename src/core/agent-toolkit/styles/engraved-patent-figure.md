---
style: engraved-patent-figure
tools: [generate_illustration, generate_ascii_art]
match: [blueprint, patent, engraving, crosshatch, technical, schematic, hairline, cyanotype, steampunk]
summary: US-patent-plate linework — hairline vector construction via generate_illustration, or photo-sampled hatch/contour ink via generate_ascii_art quantized to the palette.
---

## The look
A numbered-plate figure: a machine or object rendered as unfilled hairline strokes — every surface implied by hatching and contour, never by a fill — sitting on paper or blueprint ground like FIG. 1 in a 1900s patent. Interiors stay open; darkness comes from stroke density, so the piece reads as ink, not print.

## The pipeline
1. Pick the leg. **Vector leg** when the subject needs invented internal structure (cutaways, exploded parts, mechanisms) — under the technical-blueprint archetype, `generate_illustration` already draws hairline strokes with dimension callouts and no fills; phrase the subject as machinery with legible internals ("exploded turbine cross-section", "gears inside a pocket watch"). **Sampled leg** when the subject is a real photographable thing (a locomotive, a diving helmet, terrain) — `generate_ascii_art` with `style:"crosshatch"` gives pen-engraving hatch stripes that cross with darkness, or `style:"contour"` for topographic iso-lines; `color:"quantize"` snaps every glyph to the nearest brand token so the hatch stays on ink colors.
2. Invoke; drop the returned `<!--asa-asset:ID-->` placeholder exactly where the plate belongs.
3. Frame it as a patent plate: caption above, plate rule below.
```html
<figure style="border:1px solid currentColor;padding:1.5rem">
  <figcaption style="font-variant:small-caps">Fig. 1 — Regulator assembly</figcaption>
  <!--asa-asset:a1-->
</figure>
```
4. Slots: `lg` + `4:3` or `3:4` for a hero plate; `sm` transparent spot figures at section rhythm points. For a faint drafting-texture backdrop, sampled leg + `transparent:true` at opacity .12–.25.

## Exemplars
When: hero plate with invented internals (vector leg, no fills by archetype).
```json
{"tool": "generate_illustration", "args": {"subject": "exploded pocket watch mechanism", "scale": "lg"}}
```

When: a real object engraved in crossing hatch, silhouette as ink on paper.
```json
{"tool": "generate_ascii_art", "args": {"subject": "brass diving helmet close-up", "style": "crosshatch", "color": "quantize", "ground": "light", "aspect": "3:4", "scale": "md"}}
```

When: survey iso-line texture behind the sheet, strokes swept across the tokens.
```json
{"tool": "generate_ascii_art", "args": {"subject": "mountain terrain aerial view", "style": "contour", "color": "gradient", "aspect": "16:9", "transparent": true, "scale": "lg"}}
```

## Failure modes
- **Filled shapes on the vector leg.** The hairline-only material comes from the technical-blueprint archetype, not from you; putting "no fills" or colors in the subject fights the recolor pipeline. Name the machinery and let the archetype construct it.
- **Bright subject on `ground:"light"`.** Washes out to a faint smear — light ground is for dark, low-key subjects only, and it forces an opaque ground (your `transparent` is ignored).
- **Abstract subjects on the sampled leg.** "Precision engineering" has no photographable referent; sampling returns speckle. Name one concrete thing.
- **`retroPalette` without `color:"palette"`, or `cellShape` alongside `style`** — both are silently discarded; a `cellShape` screen replaces the hatch glyphs entirely, killing the engraving.
