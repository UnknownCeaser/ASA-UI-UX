---
style: pixel-fantasy-vista
tools: [generate_ascii_art]
match: [pixel, pixelate, pixel-art, fantasy, mythic, arcane-ember, vista, key-art, 8-bit]
requires: fal-images
summary: A fal-painted fantasy key-art vista quantized into chunky, editable pixel-art via the cellShape:"square" mosaic screen.
---

## The look
A painted fantasy vista — ember light over a misty valley, a citadel on a crag — rendered as a grid of chunky colour tiles, like SNES-era key-art blown up on a poster. Because `cellShape:"square"` is a run-length SVG mosaic (not a raster), the pixels stay crisp at any size and every tile remains editable. With `color:"source"` the FLUX painting's own golds and teals survive quantization and glow against the vibe's dark ground.

## The pipeline
1. **Source.** With `ASA_IMAGE_PROVIDER=fal`, `subject` becomes the FLUX text-to-image prompt. Write a painting brief, 2–5 words, one photographable/paintable referent plus material and light: `"ember-lit fantasy citadel valley"`. Abstractions ("adventure", "epic feeling") sample to speckle.
2. **Invoke** `generate_ascii_art` with `cellShape:"square"`. The screen OVERRIDES any `style` glyph — omit `style`. Pixel size comes from `scale`: sm≈64 columns (chunkiest, most 8-bit), md≈100, lg≈150 (fine mosaic). `aspect:"16:9"` for a hero band, `"3:4"` for a poster panel.
3. **Colour.** `color:"source"` keeps the painting's full palette — the flagship. `color:"quantize"` snaps every tile to the four brand tokens: use it only when the mosaic must melt into the identity as texture, never for the scene itself.
4. **Place the placeholder.** The tool returns `<!--asa-asset:aN-->`; drop it exactly where the asset lands. Framed hero: `<figure style="max-width:min(100%,720px)"><!--asa-asset:a1--></figure>`. Full-bleed backdrop: pass `cover:true` + `transparent:true` and wrap in `<div aria-hidden="true" style="position:absolute;inset:0;z-index:0"><!--asa-asset:a1--></div>` with content at z-index:1. Note `ground:"light"` forces an opaque ground — skip it here; a bright vista wants the default dark ground.

## Exemplars
When: the flagship — full-colour painted vista as a chunky pixel hero.
```json
{"tool": "generate_ascii_art", "args": {"subject": "ember-lit fantasy citadel valley", "cellShape": "square", "color": "source", "aspect": "16:9", "scale": "sm"}}
```

When: the vista is the page's backdrop, composited behind content.
```json
{"tool": "generate_ascii_art", "args": {"subject": "misty dragon mountain dawn", "cellShape": "square", "color": "source", "aspect": "16:9", "cover": true, "transparent": true, "scale": "md"}}
```

When: a token-locked mosaic texture panel that must sit inside the brand palette.
```json
{"tool": "generate_ascii_art", "args": {"subject": "arcane forest ruins", "cellShape": "square", "color": "quantize", "aspect": "3:4", "transparent": true, "scale": "lg"}}
```

## Without fal
Stock (Unsplash → Pexels) sources a real photograph of the subject instead of a painting — phrase for landscapes that exist ("misty mountain valley at dawn", not "dragon citadel"). The square mosaic still quantizes a good photo into a handsome pixel vista; it loses the painted-key-art fantasy register but remains a shippable hero.

## Failure modes
- **Fine mosaic reads as a blurry photo, not pixel-art.** `scale:"lg"` (~150 cols) dissolves the chunk. Drop to `"sm"` for the 8-bit read.
- **Quantized scene turns to mud.** Four brand tokens cannot carry a sunset. If the vista should read as itself, use `color:"source"`; reserve `quantize` for low-opacity texture.
- **Backdrop clipped to a top slice.** A background without `cover:true` sizes by width and crops at the fold — pair `cover:true` + `transparent:true` + your own inset-0 wrapper.
- **Glyphs instead of pixels.** Passing `style` alongside `cellShape` does nothing — the screen silently discards it; and omitting `cellShape` gives ASCII text, not a mosaic.
