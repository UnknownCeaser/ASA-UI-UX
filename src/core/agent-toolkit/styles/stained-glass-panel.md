---
style: stained-glass-panel
tools: [generate_illustration]
match: [stained-glass, solarpunk, verdant-brass, nouveau, cathedral, leaded, botanical]
summary: Backlit leaded-glass hero art — jewel-tone regions seamed by brass lead-lines from generate_illustration, floated transparent over a god-ray gradient section.
---

## The look
A cathedral-grade glass panel glowing from behind: amber, bottle-green, cobalt, and rose regions seamed by heavy brass lead-lines, sitting over a section washed with diagonal golden god-rays. Light appears to come THROUGH the art, not bounce off it — a warm bloom softens the highlights. Frozen, it reads as a leaded-glass poster.

## The pipeline
1. **Subject phrasing.** Name a concrete botanical or architectural THING, 2–6 words — vines, towers, conservatory arches, sunflowers, greenhouses. Do NOT say "stained glass", colors, or "brass" in the subject: under solarpunk the archetype's renderStyle already renders as backlit stained glass seamed with brass lead-lines, and naming hues fights the palette-by-name recolor pipeline.
2. **Invoke** `generate_illustration` with `transparent: true` (mandatory here — the default opaque figure lands as a solid slab over your gradient) and `scale: "lg"` for the hero bay, `"sm"` for repeated leaded spot-lights.
3. **Placeholder.** Drop the returned `<!--asa-asset:ID-->` exactly where the panel belongs, inside the god-ray wrapper.
4. **Composite.** Wrap in a section that supplies the backlight the glass needs:

```html
<section style="position:relative;overflow:hidden;background:
  linear-gradient(115deg, transparent 20%, rgba(255,214,120,.22) 34%, transparent 46%),
  radial-gradient(ellipse at 70% -10%, rgba(255,196,90,.35), transparent 60%),
  var(--bg)">
  <!--asa-asset:a1-->
</section>
```

Prefer a portrait or square slot for a single bay; for a greenhouse triptych, one `lg` central panel flanked by two exact-repeat `sm` subjects (repeats are free — the pool dedupes by subject string).

## Exemplars
When: hero panel for a solarpunk/botanical landing page.
```json
{"tool": "generate_illustration", "args": {"subject": "vine-wrapped garden tower", "scale": "lg", "transparent": true}}
```

When: conservatory-arch bay behind a product headline.
```json
{"tool": "generate_illustration", "args": {"subject": "greenhouse arch with sunflowers", "scale": "lg", "transparent": true}}
```

When: repeated leaded spot motif at section breaks (reuse this exact string each time).
```json
{"tool": "generate_illustration", "args": {"subject": "bee among glass blossoms", "scale": "sm", "transparent": true}}
```

## Failure modes
- **Flat vector "stained glass"** — the dossier's named anti-pattern. Cause: page section has no backlight, so the panel sits on a dead ground. Fix the wrapper: god-ray gradient plus warm radial bloom behind the placeholder.
- **Colors or materials in the subject** ("cobalt glass vines on brass") argue with the archetype's construction directive and the recolor pipeline. Say the noun; let the archetype glaze it.
- **`transparent` omitted** → an opaque block over your gradient. Anything composited over section art needs `transparent: true`.
- **Paraphrased repeats** ("garden tower", then "a tower of vines") burn two of the hard-capped distinct generations; past the cap new subjects silently reuse old drawings. Repeat the exact subject string.
