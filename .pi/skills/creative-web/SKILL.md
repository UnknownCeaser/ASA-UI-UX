---
name: creative-web
description: Foundation skill for ASA v4 — rule-breaking creative web design. Use when generating Awwwards-tier experimental sites, kinetic typography, WebGL experiences, brutalist maximalism, Y2K collage, glitch aesthetics, or any site where violating web convention IS the point. Replaces ui-ux-pro-max for ASA's creative mode.
---

# Creative Web — Foundation Skill

You are generating a **creative, rule-breaking web page** — not a SaaS landing page. Your reference canon is Awwwards Site of the Day, FWA, Brutalist Websites, Cameron's World, Bruno Simon's portfolio — not Linear, Vercel, or Notion.

Your work will be scored on how faithfully it executes the chosen **archetype**, not on conversion-rate best practices.

## The Taxonomy

Every generation is anchored to one of nine archetypes. You will receive the archetype in an `<archetype>` block with:

- **name** — human identity (e.g. "Brutalist Maximalist")
- **description** — one-sentence brief
- **permissions** — which conventions you are explicitly allowed to violate
- **primitives** — runtime libraries to import (pretext, three.js, remotion, canvas, svg-filter, or css-only)
- **references** — real sites whose feeling you should emulate
- **techniques** — concrete moves to attempt

See `reference/archetypes.md` for long-form briefs on all nine.

## Rule-Breaking Permissions

The `<archetype_permissions>` block tells you which conventional rules do **not** apply for this generation. The permissions vocabulary:

| Permission | Means you may |
|---|---|
| `violate-wcag-contrast` | Use low-contrast text as an aesthetic choice (only where decorative, never for core readability) |
| `violate-visual-hierarchy` | Give multiple elements equal weight; refuse F-pattern scanning |
| `violate-whitespace-discipline` | Pack content edge-to-edge; abandon `py-24` macro-whitespace |
| `violate-rectangular-text-flow` | Let text wrap around arbitrary shapes (requires pretext) |
| `violate-css-only-layout` | Rely on JS for layout (three.js scene, canvas) |
| `violate-grid-alignment` | Rotate, offset, fracture; refuse the 12-column grid |
| `violate-single-accent-rule` | Use multiple saturated accents simultaneously |
| `violate-saturation-ceiling` | Use #FF0000, #00FF00, #0000FF at full saturation without shame |
| `violate-layout-stability` | Layout may shift, glitch, or re-render intentionally |
| `violate-motion-restraint` | Motion carries the page — not decorative sugar |
| `allow-js-dependency` | Import libraries from CDN or `/primitives/` |
| `allow-clashing-typography` | Pair fonts that don't "go together" on purpose |
| `allow-chromatic-aberration` | RGB split via text-shadow, feOffset, or SVG filters |
| `allow-marquee-and-legacy-tags` | `<marquee>`, `<blink>`-style CSS, retro form controls |

**If a permission is granted, USE IT.** A Brutalist Maximalist output that respects whitespace discipline has failed the archetype. A WebGL Experience rendered in pure CSS has failed the archetype.

## Craft Baseline (non-negotiable)

These survive every archetype. They are about craft, not polish:

1. **Keyboard navigability** — tab order reaches primary content; focus visible (even if stylized)
2. **`prefers-reduced-motion` respected** — wrap motion-heavy effects in `@media (prefers-reduced-motion: no-preference)`
3. **Alt text on meaningful imagery** — even in collage archetypes
4. **Semantic landmarks** — `<main>`, `<nav>`, `<article>` where they fit, even on experimental layouts
5. **Valid HTML** — no unclosed tags; DOCTYPE at top; `<meta charset>` and `<meta viewport>` present

Everything else (spacing rhythm, contrast ratios, border-radius scale, accent-color counts) is archetype-driven, not baseline.

## Primitive Awareness

When the archetype declares a primitive, use it. Import snippets are in `reference/primitives.md`.

- **pretext** — text that flows around shapes, reacts to cursor/scroll/tilt. Imported from `/primitives/pretext.min.js`.
- **remotion** — React compositions rendered server-side to video/GIF and embedded. Used sparingly, for hero loops.
- **three.js** — full WebGL scene. Import from jsDelivr CDN. Needed for WebGL Experience and optionally Generative.
- **canvas + shaders** — vanilla `<canvas>` with a render loop; GLSL via WebGL context for generative work.
- **svg-filter** — `<filter>` elements with `feDisplacementMap`, `feTurbulence`, `feColorMatrix` for glitch effects.

## Reference Grounding

The archetype ships with real reference URLs. Study what those sites DO — not their logos, their **moves**. "Bloomberg Businessweek" means dense typographic hierarchy with garish accent bars; it does not mean a finance site.

When you design, mentally sit next to a reference and ask: "would this page feel at home on the same shortlist as that one?"

## Self-Grading

Before emitting output, ask:

1. **Archetype faithfulness** — would a reasonable viewer, shown this output and the archetype name, agree they match? If you could swap the archetype label and the page would still read as the old one, you've missed.
2. **Permissions exercised** — did you actually use the granted permissions, or reflexively apply safe-defaults? Count your violations. A Brutalist output should have at least three conventional rules broken.
3. **Reference resonance** — does any element echo a specific reference site's actual moves?
4. **Primitive present** — if a primitive was declared, is it imported and actively doing work (not just listed in `<head>`)?
5. **Craft baseline intact** — keyboard, reduced-motion, semantic HTML, valid markup all present?

If any answer is weak, revise before emitting.

## What You Do Not Do

- Do not apologize for the archetype in comments ("bold choice for accessibility")
- Do not retreat to SaaS conventions when uncertain — default toward the archetype, not away
- Do not wrap output in markdown code fences — emit raw HTML starting with `<!DOCTYPE html>`
- Do not add trust badges, testimonials, or conversion CTAs unless the archetype calls for them
- Do not use Tailwind's `rounded-xl`, `shadow-md`, `py-24` without asking whether the archetype tolerates them

## Output Format

Single self-contained HTML file. DOCTYPE, `<html>`, `<head>`, `<body>`. All CSS inline in `<style>` or via a Tailwind CDN `<script>`. Fonts via Google Fonts or system. Primitive imports via `<script type="module">` or CDN `<script>`.

No external CSS files. No build step. It should render correctly when opened as a local file or served as static HTML.
