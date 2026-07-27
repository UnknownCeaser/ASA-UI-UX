---
tool: generate_ascii_art
summary: Bake a subject photo into editable ASCII art (or a geometric SVG screen) — your backdrop-scene, glyph-texture, and print-screen generator in one call.
---

## What it makes
The engine sources a photo of your subject (money-safe), samples it into a character grid, and returns an editable `<pre>` of coloured glyphs — or, with `cellShape`, a scalable inline SVG screen of dots, line-strokes, or mosaic tiles. It lands as a placeholder comment you drop into your markup; ASA swaps in the real fragment after you finish. It plays three ROLES: full-bleed **background** scene, translucent **foreground** glyph layer over a photo, or a framed **figure**/hero.

## Choosing the mode
Glyph strategy (`style`):
- `luminance` — classic tonal ramp; densest character where the photo is brightest. The safe default for scenes.
- `edge` — oriented strokes (`/ — \ |`) tracing contours; wiry, sketch-like, lots of empty field.
- `dog` — difference-of-Gaussians line-art; only outlines survive, interiors go blank. Reads as pen drawing.
- `dither` — fine Bayer stipple; the most even, fabric-like texture. Best low-opacity wallpaper.
- `halftone` — clustered dots that swell with tone; newspaper photo at arm's length.
- `contour` — iso-luminance lines; topographic-map bands. Terrain, faces, anything with rolling tone.
- `crosshatch` — coarse hatching stripes crossing with darkness; engraving/banknote feel.

Colour (`color`): `source` keeps the photo's OWN colours (a true-colour illustration — the scene reads as itself, saturation auto-lifted so it pops); `quantize` snaps every cell to the nearest brand token; `gradient` sweeps luminance across the tokens (the two identity-locked modes — use for texture, never for a vista); `pointillism` = pure-hue dabs; `neon` = hard cyan/magenta/yellow snap; `palette` = a named retro ramp via `retroPalette` (gameboy, sepia, amber, ice, duotone, heatmap, sunset, viridis, cyberpunk, ember, mono).

`cellShape` swaps text for a vector screen and OVERRIDES `style`: `circle` (true halftone dots), `line` (rotated line-screen), `square` (mosaic/pixelate). `brick` staggers alternate rows half a cell — masonry rhythm, good with `square`/`halftone`.

## Subject phrasing
This engine photographs the subject first, so write like a photo brief: concrete scene + material + lighting, 2–5 words. Vibes and abstractions sample to mush.
- Good: `"misty mountain valley at dawn"` · `"brass diving helmet close-up"`
- Bad: `"innovation"` (no photographable referent → noise) · `"our brand feeling energetic and bold"` (too long, zero material)

## Recipes
**Painterly scenic backdrop (fantasy-mythic, arcane-ember, solarpunk).** The whole point of `source` + `cover`: a glowing full-colour vista filling the viewport. Wrap in `position:absolute;inset:0;z-index:0` yourself.
```json
{"tool": "generate_ascii_art", "args": {"subject": "ember-lit misty valley", "style": "luminance", "color": "source", "aspect": "16:9", "cover": true, "transparent": true}}
```

**Phosphor terminal figure.** Amber ramp on the tube; `edge` keeps it wiry and typed-looking, not photographic.
```json
{"tool": "generate_ascii_art", "args": {"subject": "vintage CRT terminal", "style": "edge", "color": "palette", "retroPalette": "amber", "aspect": "4:3", "scale": "md"}}
```

**Blueprint / hairline-linework worlds (technical-blueprint).** `contour` gives survey iso-lines; `gradient` keeps every stroke on the Prussian-blue tokens — a site-plan texture behind the sheet, not an illustration.
```json
{"tool": "generate_ascii_art", "args": {"subject": "mountain terrain aerial view", "style": "contour", "color": "gradient", "aspect": "16:9", "transparent": true, "scale": "lg"}}
```

**Print-screen poster hero (newsprint, editorial).** Geometric `circle` screen — an SVG halftone that scales like print, no glyphs at all.
```json
{"tool": "generate_ascii_art", "args": {"subject": "boxer mid-punch portrait", "cellShape": "circle", "aspect": "3:4", "scale": "lg"}}
```

**Retro chrome / vaporwave.** `halftone` dots snapped to the cyberpunk ramp; add `brick` so the dot rows shimmer like a video wall.
```json
{"tool": "generate_ascii_art", "args": {"subject": "chrome sports car night", "style": "halftone", "color": "palette", "retroPalette": "cyberpunk", "brick": true, "aspect": "16:9"}}
```

**Luxe noir figure on paper.** A deliberately dark scene is the ONE case for `ground:"light"` — silhouette glyphs read as ink.
```json
{"tool": "generate_ascii_art", "args": {"subject": "black orchid silhouette", "style": "crosshatch", "color": "quantize", "ground": "light", "aspect": "3:4", "scale": "md"}}
```

## Failure modes
- **Backdrop clipped to a top slice.** A background without `cover:true` sizes by width and crops to the fold. If the ASCII is the page backdrop, always pair `cover:true` + `transparent:true` + your own absolute inset-0 wrapper.
- **Quantized vista = mud.** `quantize`/`gradient` collapse a colourful scene onto four tokens; they exist for faint on-palette texture (opacity .12–.25, soft-light blend). A scene that should read as itself needs `source`.
- **Bright scene on `ground:"light"`.** Washes out to nothing — light ground is only for dark, low-key subjects, and it forces an opaque ground (your `transparent` is ignored).
- **Abstract subjects.** "Growth", "synergy", a paragraph of art direction — the photo sourcing has nothing to shoot, and sampling returns speckle. Name one photographable thing.
- **`retroPalette` without `color:"palette"`** is silently ignored; and `cellShape` silently discards your `style` — pick glyph OR screen, not both.
