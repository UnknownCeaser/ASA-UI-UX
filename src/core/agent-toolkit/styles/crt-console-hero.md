---
style: crt-console-hero
tools: [add_screen_fx, generate_ascii_art]
match: [crt, terminal, phosphor, scanline, console, retro-computer, vhs, arcade]
summary: A hero photograph shot off a phosphor tube — add_screen_fx crt (bloom halo, RGB fringe, 4px scanlines, rounded vignette) over an emissive subject, optionally with a faint ASCII glyph field pinned behind it.
---

## The look
The hero reads as a photograph of a monitor, not a photo on a page: dark scanlines striping every 4px, a 2.5px RGB fringe on every edge, highlights blooming into a phosphor halo, and a rounded vignette enclosing it like curved glass. Behind it, an optional dim ASCII field makes the whole section feel like a console still warming up.

## The pipeline
1. Phrase the subject as a 2–5 word stock-photo query with a LIGHT SOURCE in it ("neon", "glow", "dawn") — crt's bloom pass needs highlights above threshold or you get scanlines over mud.
2. Call `add_screen_fx` with `effect:"crt"`, intensity 1.0–1.3 for a full tube-material hero, 0.4–0.6 for a faint tube. Intensity only scales strength (bloom, grain, scanline darkness, overlay opacity); geometry is fixed — low intensity is a *faint* tube, not a finer one. Pick `aspect:"4:3"` for the authentic monitor frame, `"16:9"` full-bleed; inside a fixed-ratio card always pass `aspect` or the fragment height-locks (sm 320 / md 460 / lg 640px) and crops badly.
3. Drop the returned placeholder comment where the hero image goes — it resolves to a block-level `role="img"` `<div>` with a live canvas. One per page.
4. Optional BG layer: `generate_ascii_art` with `style:"edge"` or `"dither"`, `color:"palette"` + `retroPalette:"amber"` (or `"gameboy"`), `cover:true`, `transparent:true`, wrapped by you:

```html
<div style="position:absolute;inset:0;z-index:0;opacity:.18"><!-- ascii placeholder --></div>
<div style="position:relative;z-index:1"><!-- crt placeholder --></div>
```

5. When VHS beats CRT: the world is trashy-degraded (Y2K, vaporwave, glitch) rather than enclosed-and-glowing — `vhs` swaps the tube for 6px chroma smear, tight 3px scanlines, coarse grain, and no vignette/bloom; push intensity to ~1.3 so the ghosting reads as intent.

## Exemplars
When: full phosphor-terminal hero, the tube IS the material.
```json
{"tool": "add_screen_fx", "args": {"effect": "crt", "subject": "green terminal screen glow", "intensity": 1.2, "aspect": "4:3", "scale": "lg"}}
```

When: degraded-tape worlds (vaporwave, glitch) where enclosure would feel too polished.
```json
{"tool": "add_screen_fx", "args": {"effect": "vhs", "subject": "arcade cabinet neon night", "intensity": 1.3, "aspect": "16:9"}}
```

When: the console backdrop behind the tube — faint amber glyph wallpaper.
```json
{"tool": "generate_ascii_art", "args": {"subject": "vintage computer terminal", "style": "dither", "color": "palette", "retroPalette": "amber", "cover": true, "transparent": true, "aspect": "16:9"}}
```

## Failure modes
- **Dark subject, dead bloom.** A uniformly dark photo gives scanlines over mud — put an emissive word in the subject; never crank intensity to compensate (geometry doesn't scale; 1.5 on a bland photo is grain soup).
- **ASCII backdrop clipped to its top slice.** Without `cover:true` + `transparent:true` + your own `position:absolute;inset:0` wrapper, the `<pre>` sizes by width and crops at the fold.
- **Second screen-fx call.** One per page; a second call is rejected — reuse the first placeholder.
- **BG layer too loud.** The glyph field at full opacity competes with the tube; keep it ~0.12–0.25 opacity so it reads as ambient console noise, not a second hero.
