/**
 * ASA V5 — deterministic layout TEMPLATES (the cheap end of the generation spectrum).
 *
 * A template is a reusable layout SKELETON authored once, entirely against the design-token CSS
 * variables. Because it references `var(--asa-*)` and never hardcodes colour/type, re-theming it to a
 * different palette-family member (or a whole new identity) is a pure re-render — no LLM. That makes a
 * template render the ~$0.00 counterpart to the multi-turn composition agent:
 *
 *   layout   → the template function (deterministic)
 *   palette  → the resolved DesignSystem tokens (deterministic — resolve.ts)
 *   text     → content slots, filled deterministically OR by a cheap copy pass (not the full agent)
 *
 * Templates do NOT replace the composition agent — they're a second generation MODE for the fan-out to
 * mix in (e.g. 1 agent-composed "hero" vibe + N template re-skins), which is what makes a "decent number
 * of generations for $20/mo" feasible. Distinctiveness is preserved the same way palettes handle it: a
 * FAMILY of skeletons per layout-stance, rotated by a variant index, not one template for everyone.
 */
export {};
//# sourceMappingURL=types.js.map