---
tool: add_screen_fx
summary: Cinematic post-processing finish over a sourced hero photograph — reach for it when the hero should read as "shot on a lens" (CRT, film, VHS, bloom, dreamy, grade), never for text or decoration.
---

## What it makes
You get back a placeholder comment that resolves to a self-contained `<div>` holding a live `<canvas>`: the engine sources a real photograph for your `subject` (Pexels/Unsplash, or a token pattern if sourcing fails), draws it cover-fit, and runs a declarative pass-stack over it in the browser (grain animates via rAF; reduced-motion gets one static pass; on any failure the plain photo shows through). Insert the placeholder where the hero image goes — it is a block-level image, `role="img"`, one per page.

## Choosing the mode
- `crt` (default) — bloom halo + 2.5px RGB fringe + dark scanlines every 4px + strong rounded vignette: a phosphor tube, glowing and enclosed.
- `bloom` — a wide soft glow (10px radius, strong) plus gentle vignette; highlights halo, nothing else is touched.
- `film` — warm ember gradient at soft-light + vignette + fine animated grain: analog print stock, no scanlines.
- `vhs` — 6px chroma smear + tight 3px scanlines + coarse grain, NO vignette or bloom: degraded tape, deliberately trashy.
- `dreamy` — the softest bloom (14px) washed with a cool ice gradient at screen blend: ethereal, cold, hazy.
- `grade` — one sunset gradient map at soft-light, zero texture: pure color unification when the photo just needs to sit inside the palette.

`intensity` multiplies only strength-type params (bloom strength, grain amount, scanline darkness, overlay opacity) — geometry (fringe offset, scanline period, blur radius) stays fixed. So 0.4 crt is a *faint* tube, not a finer one.

## Subject phrasing
The subject is a 2–5 word stock-photo search query, not art direction — the effect supplies the treatment, the subject must supply a findable, high-contrast scene. Name a concrete thing plus a lighting/setting word.

Good: `"neon arcade cabinet"` · `"foggy mountain ridge dawn"`
Bad: `"nostalgic retro-futuristic vibes"` (no noun a photo library indexes) · `"our brand ethos of trust"` (abstract; you'll get a handshake stock cliché)

## Recipes
**Phosphor terminal / cyberpunk-HUD worlds.** The tube IS the material — crt at full strength or above, over an emissive subject so the bloom pass has highlights to seize.
```json
{"tool": "add_screen_fx", "args": {"effect": "crt", "subject": "green terminal screen glow", "intensity": 1.2, "aspect": "4:3"}}
```

**Y2K / vaporwave / retro chrome.** VHS smear over a liminal sodium-lit scene; push intensity so the chroma ghosts read as intent, not accident.
```json
{"tool": "add_screen_fx", "args": {"effect": "vhs", "subject": "empty mall escalator night", "intensity": 1.3, "aspect": "16:9", "scale": "lg"}}
```

**Painterly scenic (arcane-ember, fantasy-mythic, brass patina worlds).** film's ember soft-light grade + grain warms a photo into the world's candlelight; keep intensity near 1 so grain stays fine.
```json
{"tool": "add_screen_fx", "args": {"effect": "film", "subject": "candlelit library shelves", "aspect": "3:4"}}
```

**Luxe noir / art-deco-luxe.** bloom at low intensity: only the highlights (a chandelier, brass edge-light) halo, the blacks stay black.
```json
{"tool": "add_screen_fx", "args": {"effect": "bloom", "subject": "gold chandelier dark room", "intensity": 0.6, "aspect": "16:9"}}
```

**Soft-organic / dreamy editorial.** dreamy's cool wash suits mist, water, glass; a portrait crop makes it a side column hero.
```json
{"tool": "add_screen_fx", "args": {"effect": "dreamy", "subject": "morning fog lake surface", "intensity": 0.8, "aspect": "9:16", "scale": "md"}}
```

**Palette-unifier for any photographic hero.** When the photo fights the tokens but the world forbids texture (swiss-modernist, data-editorial), grade quietly pulls it into one temperature.
```json
{"tool": "add_screen_fx", "args": {"effect": "grade", "subject": "city skyline dusk", "intensity": 0.7}}
```

## Failure modes
- **Blueprint / hairline-linework worlds refuse this tool.** technical-blueprint explicitly calls a blur/glow "cinematic finish" a mediocre execution — describe form with linework instead; skip screen-fx entirely there.
- **Placing it over text or a whole section.** It processes a hero IMAGE; it will source a photo and paint over whatever you meant to keep readable. One per page — a second call is rejected; reuse the first placeholder.
- **Dark-subject + crt/bloom.** Bloom needs highlights above threshold; a uniformly dark photo yields scanlines over mud. Put a light source in the subject ("neon", "glow", "dawn").
- **Cranking intensity to fix a weak subject.** 1.5 vhs on a bland photo is grain soup — the fix is a stronger scene, since geometry (smear distance, scanline pitch) never scales.
- **Omitting `aspect` inside a fixed-ratio slot.** Without it the fragment is height-locked (sm 320 / md 460 / lg 640 px, capped 80vh) and stretches full-width; in a square card that crops badly — pass `"1:1"` and let the box size itself.
