---
style: neon-pointillism-portrait
tools: [generate_ascii_art]
match: [neon, pointillism, vaporwave, hud, cyberpunk, glow, dots, portrait]
summary: A portrait rebuilt from glowing pigment dabs — one generate_ascii_art call in pointillism or neon colour on the dark ground, wrapped in a soft bloom.
---

## The look
A face or figure dissolved into thousands of luminous dabs: each glyph is a dot of PURE pigment — hue snapped to a 12-spoke colour wheel (pointillism) or hard cyan/magenta/yellow/green (neon) — floating on the vibe's dark background so every dab reads as a point of light. Up close it is confetti; at arm's length the portrait assembles itself, Seurat by way of a signal analyser.

## The pipeline
1. **Phrase the subject as a photo brief** — one photographable person or object, 2–5 words with material and light: `"jazz singer stage portrait"`, not "soulful energy". The engine photographs it first, then samples.
2. **One `generate_ascii_art` call.** `color:"pointillism"` for hsl pigment dabs (near-grey cells with saturation < 0.15 fall back to neutral grey ground, so the dabs pop against them), or `color:"neon"` for nearest-in-RGB snap to the CMY+green set. Pair with `style:"halftone"` (clustered dots swell with tone) or `style:"dither"` (even stipple). Portrait aspects: `3:4` or `9:16`. Keep the default **dark ground** — never `ground:"light"`; the dabs must glow.
3. **Insert the placeholder** (`<!--asa-asset:aN-->`) inside a bloom wrapper — a light CSS glow sells the "luminous pigment" read:

```html
<figure style="filter:drop-shadow(0 0 14px rgba(255,0,255,.35)) drop-shadow(0 0 4px rgba(0,255,255,.3));background:var(--bg)">
  <!--asa-asset:a1-->
</figure>
```

For a hero, add `transparent:true` and sit the figure on the page's own dark surface; `scale:"lg"` for a headline portrait, `md` for a card.

## Exemplars
When: hero portrait as pure-hue pigment dabs, painterly wheel-snapped colour.
```json
{"tool": "generate_ascii_art", "args": {"subject": "jazz singer stage portrait", "style": "halftone", "color": "pointillism", "aspect": "3:4", "scale": "lg", "transparent": true}}
```

When: hard cyberpunk/HUD read — CMY channel snap, brick-staggered rows shimmer like a video wall.
```json
{"tool": "generate_ascii_art", "args": {"subject": "woman in neon rain", "style": "dither", "color": "neon", "brick": true, "aspect": "9:16", "scale": "md", "transparent": true}}
```

When: tall neon side-panel figure beside copy, even stipple texture.
```json
{"tool": "generate_ascii_art", "args": {"subject": "chrome mannequin head", "style": "halftone", "color": "neon", "aspect": "3:4", "scale": "sm", "transparent": true}}
```

## Failure modes
- **Grey mush instead of dabs.** Pointillism renders low-saturation cells (s < 0.15) as neutral grey — a colourless subject ("stone bust", "fog") yields no dabs. Name a colourful, well-lit subject.
- **Washed out.** `ground:"light"` (or dropping the asset on a light section) kills the glow; both engine modes assume the dark ground. Keep the wrapper background dark.
- **Neon reads as four flat posterized blobs.** `color:"neon"` snaps to only cyan/magenta/yellow/green; on a flat-lit subject that is banding, not pointillism. Switch to `color:"pointillism"` or a subject with tonal range.
- **`retroPalette` set alongside these modes** is silently ignored (it only applies to `color:"palette"`); and adding `cellShape` discards your `style` glyph choice — this recipe is a glyph look, so omit `cellShape`.
