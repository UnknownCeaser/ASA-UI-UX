---
tool: generate_cinemagraph
summary: Render the page's ONE living-photo hero — a Scopper motion loop (drifting mist, breathing key-art, a slow dolly) whose palette and camera come from the identity. Reach for it when the focal moment should breathe.
---

## What it makes
A self-contained embeddable fragment: a `<div>` wrapping a `<canvas>` plus a tiny scoped player, with every frame baked in as a PNG data URI — no external refs, works offline. Under `prefers-reduced-motion` it holds the middle frame as a poster still, so the loop degrades to a legitimate hero image. You get back a placeholder to drop into the markup; the render resolves asynchronously behind it. Hard cap: one per page — it owns the focal moment.

## Choosing the mode
`cameraMove` authors a Ken-Burns camera as a symmetric pingpong (out and back), so every move loops without a visible cut:
- `push-in` — a slow dolly toward the subject (zoom to ~1.08 at mid-loop); the cinematic default for poster-like heroes.
- `pull-out` — the reverse: the scene recedes, revealing context; reads contemplative.
- `pan-left` / `pan-right` — a lateral glide with a half-strength zoom so edges never expose; landscape energy.
- `tilt-up` / `tilt-down` — the same glide vertically; tilt-up reads aspirational (toward sky/spires), tilt-down grounds.
- `orbit` — a slight zoom-out plus ~1° rotation; the mythic "circling the monument" move.
- `drift` — a small diagonal wander, dreamlike and directionless; suits vapor, water, reverie.
- `hold` — no deliberate camera; only the displacement (sway, ripple, flicker) moves. The disciplined choice for terminal, blueprint, Swiss worlds.
- Omit it entirely → the archetype's signature move (fantasy-mythic orbits, art-deco-luxe pushes in, swiss-modernist holds).

`aspect` shapes the display box (the square render is cover-cropped into it): `16:9`/`4:3` for full-bleed heroes, `3:4`/`9:16` for a side panel or card, `1:1` intrinsic. `scale` sizes the render buffer — `sm` 240, `md` 320, `lg` 420 px.

## Subject phrasing
The subject does double duty: it searches for a real hero photograph to animate, and its keywords steer the motion scene (ember/spark → rising embers; smoke/ink/fog → curl fluids; water/mist/lake → ripple; landscape/vista/skyline → Ken-Burns scene; fire/neon/molten → flame). So write a photographable noun phrase carrying a material and an atmosphere — not an adjective pile.

Good: `"misty pine lake at dawn"` · `"molten bronze pour in a dark foundry"`.
Bad: `"epic awesome vibes"` (nothing to photograph, no motion keyword) · `"our brand's innovative future"` (abstract; sources a random stock hit and defaults the scene).

## Recipes
**Painterly scenic (fantasy-mythic, arcane ember).** The dossier's whole claim to life: a painted vista where only mist and embers move, camera circling glacially. Ember/mist words lock the right scene.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "ember sparks drifting over a misty mountain keep", "cameraMove": "orbit", "aspect": "16:9", "scale": "lg"}}
```

**Blueprint / hairline-linework worlds.** This archetype refuses cinematic glow — keep the camera locked and let a faint, precise breathe carry it; small and subordinate to the drawing.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "drafting table with vellum schematics", "cameraMove": "hold", "aspect": "4:3", "scale": "sm"}}
```

**Phosphor terminal.** The tube flickers; the camera does not. A machine-room subject keeps the sourced hero on-world, and the archetype's flicker displacement supplies the CRT life.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "glowing green terminal in a dark machine room", "cameraMove": "hold", "aspect": "16:9"}}
```

**Luxe noir / art-deco.** One slow dolly into a hot-metal subject; portrait crop for a tall marquee panel beside gilded type.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "brass elevator doors in low amber light", "cameraMove": "push-in", "aspect": "3:4", "scale": "md"}}
```

**Retro chrome / vaporwave reverie.** Water words summon the ripple scene; drift keeps the loop directionless and dreamlike.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "neon reflections on wet ocean water at dusk", "cameraMove": "drift", "aspect": "16:9", "scale": "lg"}}
```

**Verdant / soft-organic.** Foliage words reach the canopy-sway scene; tilt-up lifts the eye into the leaves.
```json
{"tool": "generate_cinemagraph", "args": {"subject": "sunlit forest canopy with drifting pollen", "cameraMove": "tilt-up", "aspect": "9:16"}}
```

## Failure modes
- **Calling it twice.** The second call is refused with a cap message — reuse the first placeholder instead of retrying.
- **Abstract subjects** ("innovation", "trust") photograph as nothing and hit no motion keyword: you get a generic stock still with the archetype default motion. Name a scene, a material, a light condition.
- **Fighting the world with the camera** — `orbit` on a blueprint or terminal identity injects cinema those dossiers explicitly refuse. When unsure, omit cameraMove and trust the archetype signature.
- **Portrait aspect + lateral pan.** The render is square, cover-cropped: a `9:16` box discards most horizontal travel, so `pan-left/right` reads as jitter there. Use `push-in`, `tilt-*`, or `hold` for tall crops.
- **Adding your own tint/overlay on top of the fragment.** The palette is already baked in-shader (colorGrade + lens read the tokens natively); a second wash muddies it. Place the fragment on the token background and leave the pixels alone.
