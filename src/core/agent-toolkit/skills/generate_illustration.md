---
tool: generate_illustration
summary: Bespoke vector illustration (Picasso/svg-agent) in the identity's palette and material — your default for hero art, section motifs, and anything you'd otherwise stock-photo.
---

## What it makes
An inline SVG `<figure class="asa-illustration">` swapped in where you drop the returned `<!--asa-asset:ID-->` placeholder. It is real vector art drawn from the identity's five named palette roles (bg/fg/accent/muted/surface) plus the illustration tokens (line weight, corner radius, detail), so it recolors deterministically if the palette shifts. Generation is fire-and-defer: you get the placeholder instantly and keep composing while the art renders.

## Choosing the mode
Only three parameters exist — the LOOK is mostly decided for you by the archetype's renderStyle, so lean on it rather than fighting it.

- `subject` (required): 2–6 words naming what to draw. This is your only creative lever.
- `scale` — caps display width, vector scales freely inside it:
  - `sm` → max-width 360px: spot art, list markers, footer motifs.
  - `md` → max-width 560px (default): section illustrations, card art.
  - `lg` → max-width 880px: hero art, full-bleed-ish focal pieces.
- `transparent` — `true` renders with no background rectangle so the art composites over a hero gradient or textured section; `false` (default) gives a self-contained block. Transparent variants are cached as a distinct asset from opaque ones.

Material comes from the archetype, not from you: art-deco-luxe/steampunk → gilded metallic sheen; solarpunk → backlit stained glass seamed with brass lead-lines; technical-blueprint → hairline strokes only, dimension callouts, no fills; y2k-vaporwave → glossy chrome; soft-organic → inflated clay; liquid-text/cyberpunk-hud/diorama-aquarium → refractive glass panes; fantasy-mythic/webgl → lit 3D volume; everything else → flat iconographic fills.

## Subject phrasing
Name a concrete THING or scene, not a mood — the engine already carries the mood, palette, and material. Nouns with one qualifier beat adjectives stacks. The subject is capped and collapsed to one line; 2–6 words is the sweet spot.

Good: `"a lighthouse on cliffs"` · `"gears inside a pocket watch"`
Bad: `"something dreamy and inspiring"` (no drawable object → mush) · `"a beautiful premium vibrant colorful hero illustration with our brand colors"` (restates what the engine controls, buries the noun)

Do not specify colors or materials in the subject — the brief injects palette-by-name and the archetype's construction directive; naming hues fights the recolor pipeline.

## Recipes

**Blueprint / hairline-linework worlds (technical-blueprint).** Feed it machinery, cutaways, exploded parts — the engine draws them as dimensioned hairline strokes with callouts. Pick subjects with legible internal structure.
```json
{"tool": "generate_illustration", "args": {"subject": "exploded turbine cross-section", "scale": "lg"}}
```

**Painterly scenic (fantasy-mythic, solarpunk).** Landscape or emblem subjects render as lit volume or leaded stained glass. Transparent lets the art float over the hero's atmosphere.
```json
{"tool": "generate_illustration", "args": {"subject": "vine-wrapped garden tower", "scale": "lg", "transparent": true}}
```

**Retro chrome / vaporwave (y2k-vaporwave).** Simple bold silhouettes take the specular bezel treatment best — one strong object, not a busy scene.
```json
{"tool": "generate_illustration", "args": {"subject": "a chrome orb sunrise", "scale": "md"}}
```

**Luxe noir / deco metallic (art-deco-luxe, steampunk).** Symmetric emblems and instruments suit the engraved brass gradient: fans, sunbursts, pocket watches, keys.
```json
{"tool": "generate_illustration", "args": {"subject": "sunburst fan emblem", "scale": "sm", "transparent": true}}
```

**Soft-organic / clay product worlds.** Rounded everyday objects inflate well into matte clay forms with soft occlusion shadows.
```json
{"tool": "generate_illustration", "args": {"subject": "a steaming teacup", "scale": "md"}}
```

**Spot motifs at rhythm points.** Repeat ONE small subject across sections — the pool dedupes by subject, so an exact-repeat subject string is free (one generation, reused), while near-synonyms burn a pooled slot each.
```json
{"tool": "generate_illustration", "args": {"subject": "paper crane in flight", "scale": "sm", "transparent": true}}
```

## Failure modes
- **Vibe-only subjects** ("energy", "innovation", "abstract flow") give the engine no geometry to construct → generic blob art. Always name a drawable noun.
- **Colors/materials in the subject** ("golden gears on navy") fight the palette-by-name brief and the archetype's material directive — the result argues with itself. Say `"gears inside a pocket watch"` and let the archetype gild it.
- **Paraphrasing a repeated subject** ("teacup", then "a cup of tea") spends two of the job's hard-capped distinct generations on one idea; past the cap, NEW subjects silently reuse an old drawing. Reuse the exact string, and spend your distinct subjects on genuinely different art.
- **Opaque block over a designed hero** — a default `transparent:false` figure lands as a solid slab on top of your gradient/texture. Anything composited over section art needs `transparent: true`.
- **`lg` for a marginal motif** (or `sm` for the hero) mis-weights the page: scale is a display-width cap, so an 880px flourish beside body copy dominates it. Match scale to the slot's real width before calling.
