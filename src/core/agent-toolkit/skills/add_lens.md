---
tool: add_lens
summary: Cursor-following glass loupe over a hero photograph — the one tactile "lean in and inspect" interaction; reach for it when the hero rewards close looking.
---

## What it makes
The tool returns a placeholder that resolves into a self-contained `<figure>`: a full-width hero image plus a circular glass that follows the pointer and paints a genuinely magnified (2.4×) copy of the same image, with an accent-token rim, cast shadow, and specular highlight. It only wakes for fine pointers with hover — on touch it degrades to a plain hero image, and reduced-motion drops the fade transition. Hard limit: one per page; a second call is refused, so spend it on the surface with the richest detail.

## Choosing the mode
- `subject` (optional, 2–5 words) — a photo-search query sent to the stock-image provider (Pexels/Unsplash). Omit it and the engine searches for the brand name, and if no provider yields a photo it falls back to a procedural dot-grid + rings pattern in the identity's palette — always magnifiable, never blank.
- `scale: "sm"` — 140 px loupe: a jeweler's monocle; discreet, good inside a card or split column.
- `scale: "md"` — 190 px loupe (the default): the editorial product-zoom read.
- `scale: "lg"` — 260 px loupe: a hand magnifier; only earns its size over a tall, dense hero.
- `aspect` — shapes the FIGURE, not the loupe. `16:9` / `4:3` crop the photo with object-fit cover (the magnify math stays exact under the crop); `1:1` makes a square inspection plate; `3:4` / `9:16` build a portrait column. Omit it and the image keeps its natural aspect at full width.

Zoom is not a parameter — it is fixed. You are choosing photo, crop, and glass size only.

## Subject phrasing
The subject is a stock-photo query, so write like a photographer's shot list: concrete scene + material + light. Vibes and abstractions retrieve mush.
- Good: `"weathered brass compass macro"` — object, material, camera distance.
- Good: `"circuit board green closeup"` — the loupe will find solder joints to reveal.
- Bad: `"innovation"` — retrieves a generic handshake; nothing to magnify.
- Bad: `"our premium platform experience"` — brand copy is not a scene.
Favor subjects with fine texture (engraving, weave, foliage, machinery): the magnifier is only as good as the detail it uncovers. A smooth gradient sky magnifies to nothing.

## Recipes
**Blueprint / hairline-linework worlds** (technical-blueprint, swiss-modernist). The loupe IS the archetype's "DETAIL A" circled inset, made live. Point it at drafting-texture subjects; keep the glass small like a thread-counter.
```json
{"tool": "add_lens", "args": {"subject": "vintage engineering blueprint drawing", "aspect": "16:9", "scale": "sm"}}
```

**Phosphor terminal / cyberpunk-hud.** Magnify hardware, not glow — the loupe over a board reads as diagnostics. If no provider key is configured, the token dot-grid fallback already looks like a scope trace, so this archetype survives keyless.
```json
{"tool": "add_lens", "args": {"subject": "circuit board macro green", "aspect": "16:9", "scale": "md"}}
```

**Painterly scenic** (fantasy-mythic, arcane-ember, verdant-brass). Frame it as a scrying glass over a torch-lit vista; large glass, portrait or 4:3 tableau so descending the crop feels like entering the valley.
```json
{"tool": "add_lens", "args": {"subject": "misty mountain forest dusk", "aspect": "4:3", "scale": "lg"}}
```

**Retro chrome / y2k-vaporwave.** The loupe as a CD-ROM-era "zoom viewer" widget over a liminal mall or chrome-object photo; the accent rim does the chrome work.
```json
{"tool": "add_lens", "args": {"subject": "neon mall interior night", "aspect": "16:9", "scale": "md"}}
```

**Luxe noir / art-deco.** A jeweler's inspection: dark-ground macro of metal, stone, or engraving; small glass, square plate — restraint sells the money.
```json
{"tool": "add_lens", "args": {"subject": "gold pocket watch macro", "aspect": "1:1", "scale": "sm"}}
```

**Newsprint / editorial.** A proofreader's loupe over set type or press machinery; natural aspect (no crop) lets a tall archival photo run at its own proportions.
```json
{"tool": "add_lens", "args": {"subject": "letterpress metal type closeup"}}
```

## Failure modes
- **Calling it twice.** The second call is refused with a cap message; the first placement wins. Decide up front which single surface deserves it.
- **Low-detail subjects** ("blue gradient", "minimal abstract shape"): the 2.4× glass reveals nothing and the interaction reads broken. Pick subjects with texture at macro distance, or omit `subject` and let the dot-grid pattern carry it.
- **`9:16` in a full-width hero slot**: a portrait figure at width:100% becomes a skyscraper of cropped image. Reserve portrait aspects for split layouts or side columns; heroes want `16:9`/`4:3`.
- **`lg` glass over an `sm`-height figure**: a 260 px loupe on a shallow banner covers half the image and can never center on the top/bottom edges. Match glass to canvas — big glass needs a tall crop.
- **Treating the loupe as the mobile experience.** On coarse pointers it never appears; the page must stand with the plain photo alone, so never put load-bearing content "inside the zoom".
- **Writing brand slogans as `subject`.** It is a photo query, not alt text — the fragment's label is derived from the identity automatically.
