---
name: asa-media
description: Generate ASA's provider-free ASCII art, text motion, WebGL kaleidoscope, lens and screen effects as embeddable HTML fragments plus an inspected still. Use when a procedural visual treatment suits a page or identity; integrate live fragments into freeform pages, or stills into governed V7 pages.
---

# asa-media

Each engine turns an identity's tokens (and optionally a local image) into a **self-contained
fragment**: inline HTML/SVG/canvas with its own scoped script, no external requests, and an honest
reduced-motion state. The helper also captures that reduced-motion state as `still.png`.

## The loop

1. Resolve the identity first with **asa-identity** (or pass `--identity <archetypeId>` for its canonical system).
2. Generate:
   ```bash
   bash <skill-dir>/scripts/media.sh <engine> <outDir> --ds <identityOut>/design-system.json [flags]
   ```
   Prints `{"ok":true,"engine","id","source","fragment","preview","still"}` or `{"ok":false,"error"}`.
   `source` says what was drawn from: `image`, `monogram`, `token-pattern` or `tokens`.
3. **Look at `still.png` with the Read tool.** Open `preview.html` in a browser to see the motion.
4. Use it:
   - **In asa-page's freeform workflow:** integrate `fragment.html` into the authored page, adapting
     lifecycle and cleanup to the project's framework. Keep its reduced-motion and input fallbacks.
     Give fragments unique `--id` values when several share a page.
   - **In an explicitly requested governed V7 page:** bind `still.png` as an asset
     (`asa-page render … --asset <id>=<outDir>/still.png`). A still does not deliver the live interaction;
     describe that limit if motion was requested.

## Engines

| Engine | What it makes | Main flags |
|---|---|---|
| `ascii-art` | An image (or the identity monogram) sampled into coloured glyphs or an SVG dot/line/tile screen | `--image`, `--cols 24–200`, `--style luminance\|edge\|dog\|dither\|halftone\|contour\|crosshatch`, `--color quantize\|gradient\|source\|pointillism\|neon\|palette`, `--retro-palette`, `--cell-shape circle\|line\|square`, `--aspect 16:9`, `--transparent`, `--cover`, `--invert` |
| `ascii-motion` | One short line typed or glitched into place, looping, in the accent and mono face | `--text`, `--effect typewriter\|glitch` (default: the identity's signature), `--font-max` |
| `mirror-hero` | A live WebGL kaleidoscope band in bg/accent/fg, with a gradient fallback | `--segments 4–16`, `--aspect` or `--height`, `--transparent` |
| `lens` | A cursor-following magnifier over an image (fine pointers only) | `--image` (else a token pattern), `--zoom 1.4–4`, `--diameter 90–340`, `--aspect` |
| `screen-fx` | A post-processed image: `crt`, `bloom`, `film`, `vhs`, `dreamy`, `grade` | `--image` (else a token pattern), `--preset`, `--intensity`, `--aspect` or `--height` |

Common: `--id`, `--label` (accessible name), `--aspect W:H`. Images: local `.png .jpg .webp` only.

## Judgement

- Choose effects for the business's visual idea. A focused signature often reads better than several
  competing treatments; do not add a lens, kaleidoscope or screen effect just because it is available.
- `ascii-art` from a photo: `luminance` for scenes, `edge` for line-art feel, `--color source` to keep
  the photo's own colours. Without `--image` it renders the identity monogram, which suits marks and
  badges rather than scenes.
- `lens` and `screen-fx` without `--image` fall back to a token pattern. Fine for a test, rarely the
  real hero; pass a real image.
- Deeper per-engine guidance (when to use each mode, and what it degrades to) is in
  `$ASA_DIR/src/core/agent-toolkit/skills/*.md`.

## Not included

ASA's cinemagraph and interactive-character engines need the separate Scopper runtime, generated
illustration needs SVG-Agent with a model API key, and photo sourcing needs stock-photo keys. For
illustration, draw it with **svg-agent-draw** using the identity's palette from `tokens.css`, then
integrate the SVG as a local asset in the authored page. Other available artwork tools may better
suit the requested style.

## Setup

`media.sh` runs ASA's own `tsx`; inside the ASA repo it uses that checkout, otherwise
`~/Desktop/Jays-Lab/ASA-UI-UX`, or `ASA_DIR=/path/to/ASA-UI-UX` (needs `npm install` and Playwright
Chromium). Stills are captured with network blocked and `prefers-reduced-motion: reduce`.
Sources: `$ASA_DIR/src/core/bench/`.
