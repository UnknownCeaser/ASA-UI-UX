---
style: gameboy-pixel-badge
tools: [generate_ascii_art]
match: [gameboy, retro, pixel, sprite, badge, 8-bit, y2k, arcade]
summary: A small figural sprite in the four-green handheld ramp — one generate_ascii_art call with color:"palette" + retroPalette:"gameboy" at sm scale, framed as a badge, not a backdrop.
---

## The look
A chunky little sprite that reads like it was lifted off a 1989 handheld: exactly four shades of pea-soup green (the engine's gameboy ramp: near-black `rgb(15,56,15)` up to pale `rgb(155,188,15)`), coarse cells, hard tonal steps, no gradients. Framed small — an emblem beside a heading or inside a card — it feels like a cartridge label, not wallpaper.

## The pipeline
1. **Subject** — name one photographable object, 2–5 words, with a bold silhouette: "toy robot figurine", "ceramic mushroom close-up". Abstract briefs sample to speckle.
2. **One call** to `generate_ascii_art` with `color:"palette"`, `retroPalette:"gameboy"`, `scale:"sm"` (sm ≈ 64 columns — the low-cols pixel chunk; md/lg dissolve the sprite feel), `aspect:"1:1"`. For a true pixel mosaic use `cellShape:"square"` (an SVG mosaic; it OVERRIDES `style`); for glyph texture instead, omit `cellShape` and use `style:"dither"` or `"luminance"`. `retroPalette` is silently ignored unless `color` is `"palette"` — its siblings are sepia, amber, ice, duotone, heatmap, sunset, viridis, cyberpunk, ember, mono (amber = phosphor terminal, ice/mono = colder badge variants).
3. **Placement** — the tool returns `<!--asa-asset:aN-->`; drop it inside a small framed slot, not full-bleed:
```html
<figure style="width:180px;border:3px solid var(--fg);padding:.5rem;image-rendering:pixelated">
  <!--asa-asset:a1-->
</figure>
```
No `cover`, no absolute-inset wrapper — this is a figure role.

**When it beats a full-colour mosaic:** when the asset is an accent that must NOT compete with page content, when the identity is retro/arcade/y2k, or when a `source`-colour render would clash with the palette. Four locked shades stay quiet and iconic; a full-colour mosaic is a photo pretending to be pixels.

## Exemplars
When: mascot badge next to the hero heading — hard pixel mosaic.
```json
{"tool": "generate_ascii_art", "args": {"subject": "toy robot figurine", "cellShape": "square", "color": "palette", "retroPalette": "gameboy", "aspect": "1:1", "scale": "sm", "transparent": true}}
```

When: glyph-text sprite (editable `<pre>` characters, terminal feel) for a card corner.
```json
{"tool": "generate_ascii_art", "args": {"subject": "pixel heart candy close-up", "style": "dither", "color": "palette", "retroPalette": "gameboy", "aspect": "1:1", "scale": "sm"}}
```

When: taller arcade-cabinet badge, brick offset for a shimmering tile rhythm.
```json
{"tool": "generate_ascii_art", "args": {"subject": "arcade cabinet front view", "cellShape": "square", "brick": true, "color": "palette", "retroPalette": "gameboy", "aspect": "3:4", "scale": "sm"}}
```

## Failure modes
- **Ramp ignored, brand colours instead** — you set `retroPalette` but left `color` unset or `quantize`; the ramp only fires with `color:"palette"`.
- **Sprite dissolves into photo-fidelity** — `scale:"lg"` (≈150 cols) reads as a halftone photo, not a sprite. Stay at `sm`, and keep the rendered slot small (≤200px).
- **Muddy blob** — a busy scene ("city street at night") has no silhouette at four shades. Pick one object against contrast.
- **`style` mysteriously ignored** — `cellShape` silently discards `style`; choose glyph OR screen, never both.
