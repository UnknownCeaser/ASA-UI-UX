---
name: asa-page
description: Author marketing and editorial web pages as ASA v7 PageDocuments (typed JSON over a governed 28-component catalog) and compile, render and capture them with ASA's provider-free compiler and Preact renderer — narrow/medium/wide screenshots plus contrast, clipping, overflow and dead-link checks. Use to build or iterate on a landing page or editorial page in an ASA identity; resolve the identity first with asa-identity, make media with asa-media.
---

# asa-page

You author a page as a **PageDocument**: JSON naming catalog components, their props, variants and
media bindings. The compiler validates it and the renderer owns all markup and CSS. You never write
HTML or CSS, and you never edit `page.html` (it is regenerated).

## The loop

1. Seed a governed starting document from a one-line brief:
   ```bash
   bash <skill-dir>/scripts/page.sh seed <archetypeId> "<brief>" page.json \
     [--register <id>] [--kind marketing|editorial] [--ds <identityOut>/design-system.json]
   ```
   `page.sh registers <archetypeId>` lists registers with their style axes and media recipe.
2. **Rewrite the seed.** Its copy is placeholder ("Primary signal", "For visitors evaluating …",
   headlines cut from the brief). Before editing a component, read its contract:
   ```bash
   bash <skill-dir>/scripts/page.sh catalog            # one line per component: use/avoid, variants, slots
   bash <skill-dir>/scripts/page.sh catalog Hero       # full props JSON Schema, defaults, variants, examples
   ```
3. Check it compiles (fast, no browser):
   ```bash
   bash <skill-dir>/scripts/page.sh compile page.json [--ds …]
   ```
   Errors carry a code and a JSON-pointer `path`, e.g. `V7_COMPONENT_PROPS_INVALID /nodes/1/props/body`.
4. Render and capture:
   ```bash
   bash <skill-dir>/scripts/page.sh render page.json <outDir> [--ds …] [--asset <id>=<file>]… [--no-capture]
   ```
   Writes `page.html`, `narrow.png` (390), `medium.png` (768), `wide.png` (1440), a `*-full-page.png`
   for each, and `findings.json`. Prints `{"ok":true,"findingCount":0,…}`, or
   `{"ok":false,"stage":"compile"|"capture",…}`.
5. **Look at `wide.png`, `narrow.png` and `wide-full-page.png` with the Read tool.** Judge hierarchy,
   whether the identity is legible, and whether the copy is real. Fix the document and re-render. A
   clean capture is mechanical evidence only; it does not mean the page is good.

Use the same `--ds` for every command when you resolved a varied identity; without it the
archetype's canonical system is used.

## Rules the gates enforce

- **Props are closed.** Every component schema has `additionalProperties: false` and length limits.
  Read `catalog <Component>` instead of guessing names.
- **Links must land.** An `href` like `#book` fails capture unless a section renders that id. Use
  `#start` (the CTA) or a node `id`.
- **Display copy must fit.** Overlong or repeated display text, mid-word breaks, clipped navigation and
  low-contrast critical text are rejected. Shorten the copy; do not fight the layout.
- **No harness language in copy.** Do not leave brief, prompt or instruction wording in the page
  (`V7_CONTENT_HARNESS_LEAK`, `V7_CONTENT_ORCHESTRATION_LEAK`).
- **Distinctiveness gate.** `artistry.evidenceNodeIds` must name nodes that carry the signature move.
  `compile` reports `score` against `minimumScore`.
- Some components belong to specific identities (`V7_COMPONENT_ARCHETYPE_INCOMPATIBLE`). Keep the ones
  the seed chose for the register unless you have a reason.

## Media

Bind an asset on a node, then pass the file at render time:

```json
"bindings": { "assets": { "media": { "assetId": "hero-art", "alt": "Brass gear engraving" } } }
```
```bash
page.sh render page.json out --asset hero-art=./gear.svg
```

| Component | Slots | Alt |
|---|---|---|
| `Hero` | `media`, `background` | `media` required, `background` decorative |
| `Image` | `media` (required) | required |
| `MediaSection` | `media` | required |
| `EditorialMasthead`, `CTA`, `SceneField` | `background` | decorative |

Files: `.png .jpg .webp` (re-encoded to WebP) or `.svg` (an illustration). Optional
`presentation: { "fit": "cover"|"contain", "focalPoint": {"x","y"}, "scrim": "none"|"light"|"medium"|"strong",
"blendMode": "normal"|"multiply"|"screen"|"overlay"|"soft-light", "loading": "eager"|"lazy" }`.
Make art with **asa-media** (`still.png`) or draw it with **svg-agent-draw** in the identity's palette.

See [the document contract](references/page-document.md) for the full shape, placement and every
diagnostic code.

## Setup

`page.sh` runs ASA's own `tsx`; inside the ASA repo it uses that checkout, otherwise
`~/Desktop/Jays-Lab/ASA-UI-UX`, or `ASA_DIR=/path/to/ASA-UI-UX` (needs `npm install` and Playwright
Chromium). Capture blocks every HTTP(S) request, so all media must be passed as local files.
Sources: `$ASA_DIR/src/core/v7/` (`catalog.ts`, `compiler.ts`, `contracts.ts`, `README.md`).
