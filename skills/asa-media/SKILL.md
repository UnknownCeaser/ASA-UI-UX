---
name: asa-media
description: Generate ASA's provider-free ASCII art, text motion, WebGL kaleidoscope, lens and screen effects as embeddable HTML fragments plus an inspected still, and record the animated ones as seamless looping MP4 and GIF for social posts or a website. Use when a procedural visual treatment suits a page or identity; integrate live fragments into freeform pages, or stills into governed V7 pages.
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
3. **Look at `still.png` with the Read tool.** Open `preview.html` in a browser to see the motion,
   or record it (below) and inspect the contact sheet.
4. Use it:
   - **In asa-page's freeform workflow:** integrate `fragment.html` into the authored page, adapting
     lifecycle and cleanup to the project's framework. Keep its reduced-motion and input fallbacks.
     Give fragments unique `--id` values when several share a page.
   - **In an explicitly requested governed V7 page:** bind `still.png` as an asset
     (`asa-page render … --asset <id>=<outDir>/still.png`). A still does not deliver the live interaction;
     describe that limit if motion was requested.

## Recording video

To deliver motion outside a page (a social post, a GIF in an email or README, a looping website
video), record a generated fragment:

```bash
bash <skill-dir>/scripts/media.sh record <outDir> [--also 1:1,9:16] [--seconds N] [--fps N] [--width px]
```

Prints `{"ok","seconds","fps","seam":{"method","psnr","adjacentPsnr","ok"},"mp4","gif","also","contactSheet"}`
and writes them to `<outDir>/record/` (or `--out`). Capture is frame-exact rather than real time:
the recorder runs the fragment's animation clock itself, so the same fragment always gives the same
video and no frame is dropped.

| Engine | Loop | Defaults |
|---|---|---|
| `ascii-motion` | Exact: one cycle of its frame list (3s) | 12fps; text centred and fitted to the frame (`--no-fit` keeps the page size); `--fps` must be a multiple of 12 |
| `mirror-hero` | The shader never repeats, so the last second dissolves into the first | 8s, 30fps, `--crossfade 1` |
| `screen-fx` | Grain changes every frame; a short dissolve closes the loop | 4s, 30fps, `--crossfade 0.5` |
| `lens` | Exact: the cursor follows a figure-eight that returns to its start | 6s, 30fps |
| `ascii-art` | Static; use `still.png` | — |

**Look at `contact.png` with the Read tool** before delivering: eight frames spanning the loop, first
and last included. Check the subject reads at the smallest size you will deliver. `seam.ok` is false
when the loop's wrap is visibly harsher than an ordinary frame step (an exact loop must be pixel
identical); the files are still written, but say so rather than calling the loop seamless. A
crossfaded seam shows a brief double exposure mid-dissolve; lengthen `--crossfade` to soften it.

`--also` adds MP4s at other aspects: `ascii-motion` is letterboxed in the identity background so no
glyph is cut; imagery is centre-cropped. MP4s are H.264 with the long side capped at 1920px; the
GIF is 960px wide at up to 20fps. Grain-heavy presets make large MP4s; shorten `--seconds` if size
matters.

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
`record` also needs `ffmpeg` on PATH and renders WebGL in software (SwiftShader), so an 8s
kaleidoscope takes about a minute.
Sources: `$ASA_DIR/src/core/bench/`.
