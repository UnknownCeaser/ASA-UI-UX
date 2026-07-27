---
style: living-key-art
tools: [generate_cinemagraph]
match: [fantasy, cinematic, key-art, painted, living, breathe, mythic, luxe, film]
requires: fal-images
summary: A fal-generated painted vista that breathes — one cinemagraph whose subject is written as a matte-painting prompt with a motion keyword, plus a world-matched camera move.
---

## The look
A full-bleed hero that reads as commissioned key art — a matte-painted vista in the identity's palette — except it is alive: mist ripples across the lake, embers lift off the ruin, the camera circles a monument at glacial speed. It holds the focal moment the way a film poster does, but it moves like a memory.

## The pipeline
1. Phrase the subject as a PAINTING PROMPT, not a photo search. Under `ASA_IMAGE_PROVIDER=fal`, the subject string is passed verbatim to fal text-to-image (`falProvider().search` → `falTextToImage(query, …)`), so say "matte painting of…" / "painted key art of…" and name light and material.
2. Embed exactly one motion keyword — the subject's keywords steer the scene: ember/spark → rising embers, smoke/ink/fog → curl fluids, water/mist/lake → ripple, landscape/vista/skyline → Ken-Burns, fire/neon/molten → flame.
3. Pick `cameraMove` per world: `orbit` for mythic monuments, `push-in` for luxe poster energy, `drift` for reverie/water. Omit it to inherit the archetype signature.
4. Call `generate_cinemagraph` ONCE (hard cap: one per page). It returns `<!--asa-asset:aN-->`.
5. Drop the placeholder as the hero's sole art layer, on the token background — no tint or overlay (the palette is baked in-shader):
   `<section class="hero"><!--asa-asset:a1--><h1>…</h1></section>`
   Use `16:9` + `scale: lg` full-bleed; `3:4` for a tall marquee panel. Avoid `pan-*` on portrait crops (square render is cover-cropped; lateral travel reads as jitter).

## Exemplars
When: mythic/fantasy hero — a painted keep, mist and embers alive, camera circling.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "matte painting of ember sparks over a mist-wreathed mountain keep at dusk", "cameraMove": "orbit", "aspect": "16:9", "scale": "lg"}}
```

When: luxe-noir marquee panel — one slow dolly into painted hot metal.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "painted key art of molten gold pouring in a dark foundry", "cameraMove": "push-in", "aspect": "3:4", "scale": "md"}}
```

When: dreamlike waterworld reverie — ripple scene, directionless wander.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "painted misty lake vista with drifting fog at dawn", "cameraMove": "drift", "aspect": "16:9", "scale": "lg"}}
```

## Without fal
With stock (Unsplash → Pexels default), the same subject is a photo SEARCH query, so drop the "matte painting of" prefix and keep a photographable noun phrase with the motion keyword ("misty pine lake at dawn"). You get a living photograph instead of living key art — still a legitimate breathing hero, and under `prefers-reduced-motion` it degrades to the middle-frame poster still either way.

## Failure modes
- Adjective piles ("epic mythic vibes") give fal nothing to paint and hit no motion keyword: name a scene, a material, a light condition.
- No motion keyword → the archetype default scene may mismatch the painting (embers on a lake). Carry mist/ember/water explicitly.
- Calling it twice — the second call returns a cap message; reuse the first placeholder.
- Washing the fragment with a CSS tint or gradient overlay muddies the in-shader grade; place it bare on the token background.
