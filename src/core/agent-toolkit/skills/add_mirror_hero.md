---
tool: add_mirror_hero
summary: Live WebGL kaleidoscope banner in the identity's own palette — the one-per-page signature "wow" hero band, not an image.
---

## What it makes
A self-contained `<div>` fragment holding a `<canvas>` plus a tiny scoped IIFE: a fragment shader folds the frame into N mirrored wedges and flows thin sine bands through them, so the accent reads as luminous filaments over the bg with sparse fg glints — never a flooded solid disc. You insert the returned `<!--asa-asset:ID-->` placeholder (typically as the hero background band); the fragment lands inline at finalize. It degrades honestly: reduced-motion renders exactly one still frame, and no-WebGL shows a conic+radial gradient built from the same three tokens, so every path stays on-identity.

## Choosing the mode
- `segments: 4–6` — broad, slow-breathing quadrant/hex folds; the pattern reads as large architectural facets. Calm, structural.
- `segments: 8` (default) — the classic kaleidoscope: mandala-like, balanced filament density.
- `segments: 10–12` — fine rosette; filaments tighten into lace. Good behind large display type.
- `segments: 13–16` — near-radial shimmer, almost a sunburst; densest, busiest, best kept `sm` or transparent.
- `aspect: "16:9"` / `"4:3"` — width:100% band whose height derives from the ratio (ResizeObserver keeps the shader undistorted). Use for full-bleed hero bands.
- `aspect: "1:1"` / `"3:4"` / `"9:16"` — square/portrait medallion; suits a split hero or side column.
- Omit `aspect` → fixed height from `scale`: `sm`=320px, `md`=460px, `lg`=640px (capped 80vh). Set at most one sizing intent — `aspect` wins and `scale` is ignored when both are present.
- `transparent: true` — the dark ground becomes alpha (premultiplied); only the filaments and glints composite over whatever the page already painted. Use over textured or gradient sections; the fallback becomes an accent-only radial fade, no opaque block.

## Subject phrasing
There is no subject string — this shader takes no prompt. The palette is baked from the identity's bg/accent/fg tokens at build time, so the hero IS the identity with zero art direction from you. Do not smuggle scene words into other fields or reach for this tool hoping for "a kaleidoscope of autumn leaves" — if the page needs depicted subject matter, that is `generate_illustration` ("brass astrolabe on ebony", good) or a cinemagraph, not this ("swirling galaxy hero", wrong tool entirely). Your only expressive levers here are segment count, geometry, and transparency; choose them like you'd choose a chandelier, not a painting.

## Recipes
**Luxe noir / art-deco-luxe.** Low segment count so facets read as gilded elevator-door panels; gold accent filaments glint on lacquer. Full-bleed band under centered display caps.
```json
{"tool": "add_mirror_hero", "args": {"segments": 6, "aspect": "16:9"}}
```

**Blueprint / hairline-linework worlds.** The kaleidoscope's thin ridged bands pass as constructed hairlines only when fine and quiet: high segments, transparent, over the cyanotype ground so it reads like a compass-rose survey figure, not a glow.
```json
{"tool": "add_mirror_hero", "args": {"segments": 12, "transparent": true, "scale": "sm"}}
```

**Phosphor terminal.** Emissive filaments on absolute black are already period-correct; a portrait medallion beside an 80-column figlet banner keeps the grid honest instead of a full-width intrusion.
```json
{"tool": "add_mirror_hero", "args": {"segments": 8, "aspect": "3:4", "scale": "sm"}}
```

**Painterly scenic (fantasy-mythic, solarpunk, verdant-brass).** Transparent filaments floated over an existing painted or gradient hero — the shader becomes arcane ember-work drifting above the scene rather than replacing it.
```json
{"tool": "add_mirror_hero", "args": {"segments": 10, "aspect": "16:9", "transparent": true}}
```

**Retro chrome / y2k-vaporwave.** Dense near-sunburst at full landscape: maximal shimmer is the point; let it be the loudest thing in the viewport.
```json
{"tool": "add_mirror_hero", "args": {"segments": 16, "aspect": "16:9", "scale": "lg"}}
```

**Swiss / editorial restraint.** A square, small, opaque medallion in one grid cell — the single permitted ornament, not a band.
```json
{"tool": "add_mirror_hero", "args": {"segments": 8, "aspect": "1:1", "scale": "sm"}}
```

## Failure modes
- **Calling it twice.** Hard limit one per page; the second call returns a refusal and you must reuse the first placeholder. Plan its slot before invoking.
- **Passing `aspect` AND expecting `scale` to size it.** With `aspect` set the band is width:100% and `scale` does nothing; if you wanted a small square, put it in a constrained container yourself.
- **Opaque hero over a lovingly textured section.** The default paints a solid bg-token block that erases the page's own ground. Over paper grain, scanlines, or painted scenery, set `transparent: true`.
- **Segments out of range or fractional.** Schema rejects <4 or >16; the engine also clamps/rounds — but don't send 3 or 20 hoping for exotic folds; pick within 4–16.
- **Using it as illustration.** It can't depict anything. Pages needing a subject (a dragon, a teacup) get mush-by-mismatch: pair this as background band with `generate_illustration` foreground instead.
