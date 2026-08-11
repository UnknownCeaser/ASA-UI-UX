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
export declare const SANJI_LOGO_TOKENS: readonly ["color.bg", "color.fg", "color.accent", "color.muted", "color.surface", "typography.displayFamily", "typography.bodyFamily"];
export interface SanjiBrief {
    /** The brief string passed to `svg-agent generate "<brief>"`. */
    brief: string;
    /** Token dot-paths consumed (→ AssetSource.tokensConsumed). */
    tokensConsumed: string[];
}
export declare function toSanjiBrief(ds: DesignSystem): SanjiBrief;
//# sourceMappingURL=toSanjiBrief.d.ts.map