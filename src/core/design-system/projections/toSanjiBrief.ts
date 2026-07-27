/**
 * Projection: DesignSystem → Sanji (svg-agent) logo brief.
 *
 * One of the per-consumer "projections" (cf. project.ts's toCssVars/flattenToCss) that map the single
 * source of truth — the design system's tokens — into a specific bench tool's input dialect. This emits
 * the exact `Palette: name=#hex, … / Typography: … / Background: …` brief shape Sanji's plan stage
 * already parses (svg-agent/src/llm/compose.ts), so the generated logo adopts ASA's palette + type
 * instead of inventing its own — the coherence mechanism.
 *
 * Colours are given BY NAME so the resulting Sanji IR references them by name; a later token-only edit
 * can then recolor the logo deterministically (recompile the IR, no LLM) instead of regenerating.
 */

import type { DesignSystem } from "../types.js";

/** The token dot-paths this projection reads — recorded on the asset so a token edit knows to re-project. */
export const SANJI_LOGO_TOKENS = [
  "color.bg",
  "color.fg",
  "color.accent",
  "color.muted",
  "color.surface",
  "typography.displayFamily",
  "typography.bodyFamily",
] as const;

export interface SanjiBrief {
  /** The brief string passed to `svg-agent generate "<brief>"`. */
  brief: string;
  /** Token dot-paths consumed (→ AssetSource.tokensConsumed). */
  tokensConsumed: string[];
}

/** First non-heading, non-empty line of the markdown brief — the one-line mood. */
function moodLine(md: string): string {
  return md
    .split("\n")
    .map((s) => s.trim())
    .find((s) => s.length > 0 && !s.startsWith("#")) ?? "";
}

export function toSanjiBrief(ds: DesignSystem): SanjiBrief {
  const c = ds.tokens.color;
  const t = ds.tokens.typography;
  const palette = [
    `bg=${c.bg.hex}`,
    `fg=${c.fg.hex}`,
    `accent=${c.accent.hex}`,
    `muted=${c.muted.hex}`,
    `surface=${c.surface.hex}`,
  ].join(", ");
  const display = t.displayFamily.family[0] ?? "sans-serif";
  const body = t.bodyFamily.family[0] ?? "sans-serif";
  const subject = ds.meta.prompt?.trim() || ds.meta.name;
  const mood = moodLine(ds.brief);

  const brief = [
    `Design a logo mark + wordmark for: ${subject}.`,
    `Palette: ${palette}`,
    `Typography: ${display} (display) / ${body} (body)`,
    `Background: ${c.bg.hex}`,
    mood ? `Identity / mood: ${mood}` : "",
    `Use ONLY these palette colours, referenced BY NAME (not inlined hex). Keep the mark legible on the background, simple, and scalable.`,
  ]
    .filter(Boolean)
    .join("\n");

  return { brief, tokensConsumed: [...SANJI_LOGO_TOKENS] };
}
