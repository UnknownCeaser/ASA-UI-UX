---
name: asa-identity
description: Choose and resolve an ASA aesthetic identity (24 archetypes such as swiss-modernist, art-deco-luxe, steampunk, cyberpunk-hud) into a concrete design system with ASA's deterministic resolver (no API key) — DTCG tokens, CSS variables, a DESIGN.md and a rendered specimen to inspect. Use when a site, app or asset needs a committed visual direction; then build pages with asa-page and media with asa-media.
---

# asa-identity

An ASA **identity** is a whole visual world: a written dossier (materials, light, type, composition,
signature moments, what mediocre versions get wrong) plus machine axes that resolve to exact tokens.
Resolution is deterministic: the same identity and options always give the same design system.

## The loop

1. List the identities and their style registers:
   ```bash
   bash <skill-dir>/scripts/identity.sh list
   ```
   One JSON line each: `{"id","name","description","registers":[…]}`.
2. **Read the dossier** of each candidate before choosing. The palette is the least of it.
   ```bash
   bash <skill-dir>/scripts/identity.sh show <archetypeId>
   ```
3. Resolve it:
   ```bash
   bash <skill-dir>/scripts/identity.sh resolve <archetypeId> <outDir> [--prompt "…"] [variation flags]
   ```
   Prints one JSON line: `{"ok":true,"colors":{…},"validation":{"ok":true,…},"designSystem":…,"specimen":…}`
   or `{"ok":false,"error":…}`.
4. **Look at `specimen.png` with the Read tool.** Check that display type, body copy and the accent
   action read as the world the dossier describes, and that body text holds contrast on `bg`. Vary and
   re-resolve until it does.

## Outputs

| File | Use |
|---|---|
| `design-system.json` | The full resolved system. Read for freeform authoring; pass with `--ds` to ASA media or the optional V7 page renderer. |
| `tokens.json` | W3C DTCG tokens with an `com.asa.designSystem` extension, for token pipelines. |
| `tokens.css` | `:root { --asa-color-accent: …; --asa-typography-displayFamily: …; … }` for any codebase. |
| `DESIGN.md` | Human-readable system: palette, type, spacing, voice, layout. Hand it to people or agents. |
| `specimen.html` / `specimen.png` | One-screen type and colour specimen (skip with `--no-specimen`). |

## Choosing

- Match the **world** to the brief (who it is for, what it should feel like), not a colour you have in
  mind. `show` ends with "What mediocre executions get wrong"; avoid those moves later.
- Treat the dossier as aesthetic guidance and the resolved tokens as a useful starting point for
  **asa-page's freeform composition**. The content and business determine the page structure. Existing
  branding or a deliberate custom direction can take precedence over a preset.
- The **registers** listed by `list` and `show` belong to the optional governed V7 renderer. Choose one
  with `asa-page seed --register` only when that workflow is requested; freeform pages do not need it.
- When preserving brand colours, inspect their use in the actual page. A valid token file alone does
  not verify the rendered palette or text contrast.

## Variation

All are optional and orthogonal. Same values give the same result.

| Flag | Effect |
|---|---|
| `--palette-variant N` | Another member of the identity's curated palette family (0 = canonical; wraps). The first lever for a different colour story. |
| `--layout-variant N` | Another curated layout skeleton for the identity's stance (0 = canonical; wraps). |
| `--variant N` | Seeded perturbation of palette, type and density that stays inside the identity's mood (0 = none). |
| `--palette bg=#hex,accent=#hex,…` | Override palette roles (`bg fg accent muted surface`) for a brand colour. Re-check contrast in the specimen. |
| `--prompt "…"` | Records the brief in the system's metadata and DESIGN.md. |

## Setup

`identity.sh` runs ASA's own `tsx`. Inside the ASA repo it uses that checkout; installed elsewhere it
defaults to `~/Desktop/Jays-Lab/ASA-UI-UX`. Point it at another checkout with
`ASA_DIR=/path/to/ASA-UI-UX` (the checkout needs `npm install`). The specimen uses Playwright Chromium
with network blocked, so fonts fall back to what is installed locally.
Sources: `$ASA_DIR/src/core/archetypes/` (dossiers in `library/*.md`) and `src/core/design-system/`.
