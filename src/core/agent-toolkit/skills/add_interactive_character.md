---
tool: add_interactive_character
summary: One mesh-rigged creature that watches the cursor — a Live2D-style living centerpiece for pages whose world demands a subject that breathes, not a video of one.
---

## What it makes
A self-contained `<div class="asa-rig">` host with an inline module: the Scopper rig runtime (PixiJS/WebGL) plus a PNG-textured mesh bundle. The engine sources a real subject photo, decomposes it into parts (the rig prompt is fixed to wing/tail/head/body — legs and horns stay baked into the body so they never become dangling clutter layers), and skins it with 6 bones. In the browser the head and appendages curl toward the pointer, hover raises a breathing flutter, wheel and click feed trigger poses; reduced-motion holds the rest pose and no-WebGL degrades to a static poster note. You get a placeholder comment to place — put it where a hero centerpiece lives.

## Choosing the mode
- `aspect: "1:1"` — square stage; best for a medallion/emblem creature inside a card or cartouche.
- `aspect: "4:3"` / `"16:9"` — landscape stage; the creature owns a wide hero band. 16:9 wants a long horizontal subject (a coiled dragon, a gliding ray).
- `aspect: "3:4"` / `"9:16"` — portrait stage for a standing figure or a side column. Omit `aspect` → fixed height instead (capped at 80vh).
- `scale: "sm"` → 340px tall, `"md"` (default) → 480px, `"lg"` → 640px. Only applies when `aspect` is omitted — aspect wins and sizes by width.
- `transparent: true` — Pixi alpha canvas, no solid ground; the creature floats over the page's own backdrop (a painted vista, a cyanotype grid). Omit → an opaque block filled with the vibe's bg token, which reads as a framed diorama.

## Subject phrasing
The string is a photo-search query first and a decompose prompt second. Name one whole creature, full-body, ideally on plain ground, with appendages the rig can find (wings, a tail, a distinct head). Materials/treatments belong to the page around it, not this string.

Good: `"a red dragon full body"` · `"a koi fish side view"`
Bad: `"mystical vibes with wings"` (no findable subject → no photo → dropped) · `"a crowd of ravens at dusk over rooftops"` (multi-subject scene; decompose can't isolate parts → mush).

## Recipes
**Painterly scenic (fantasy-mythic, arcane-ember, verdant-brass).** The dossier's own signature moment — "a rigged wyrm whose head and wing track the pointer, so the visitor feels watched." Float it transparent over the painted vista so it belongs to the scene, not a box.
```json
{"tool": "add_interactive_character", "args": {"subject": "a red dragon full body", "aspect": "16:9", "transparent": true}}
```

**Blueprint / hairline-linework worlds.** Keep the opaque ground — the creature becomes FIG. 1 inside a callout frame; portrait aspect reads like a plate. Pick a mechanical-adjacent subject (a crane, an owl) the annotations can leader into.
```json
{"tool": "add_interactive_character", "args": {"subject": "a white owl full body", "aspect": "3:4"}}
```

**Phosphor terminal.** Small and contained — a `sm` opaque block sits like a framed pane in a tmux grid; the vibe's near-black bg token fills the stage so the canvas reads as another terminal window.
```json
{"tool": "add_interactive_character", "args": {"subject": "a black raven perched", "scale": "sm"}}
```

**Retro chrome / vhs / y2k.** A square transparent mascot over gradient chrome; hover flutter plays as the era's cursor-chasing pet.
```json
{"tool": "add_interactive_character", "args": {"subject": "a goldfish side view", "aspect": "1:1", "transparent": true}}
```

**Luxe noir / art-deco.** Full-height portrait figure as the page's single indulgence — `lg` with no aspect gives the tall fixed stage; keep the opaque ground so the vibe's deep bg becomes the velvet behind it.
```json
{"tool": "add_interactive_character", "args": {"subject": "a black panther full body", "scale": "lg"}}
```

## Failure modes
- **Calling it twice.** Hard limit of one per page (WebGL budget) — the second call returns a refusal; reuse the first placeholder instead.
- **Scene subjects.** "A dragon over a burning castle" gives decompose nothing to segment; if it finds fewer than 2 parts the asset silently drops. One creature, plain background.
- **Pairing `aspect` with `scale` expecting both.** `aspect` switches sizing to width-driven `aspect-ratio`; `scale` is ignored. Choose one axis of control.
- **Appendage-free subjects.** A snail or a pebble rigs, but only the generic-bend path fires — barely alive. Prefer subjects with a wing, tail, or distinct head so the tuned curl behaviors engage.
- **Treating it as guaranteed.** No image provider, no decompose backend, or spent rig budget → the tool degrades out and the slot renders empty. Never make the layout structurally depend on it; give it a hero slot that still composes without it.
