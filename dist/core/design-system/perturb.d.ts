/**
 * ASA V5 — deterministic, archetype-RESPECTING perturbation of a resolved DesignSystem.
 *
 * Variant.com's core act is breadth: many distinct takes on one direction. ASA's resolver is
 * purely deterministic (one archetype → one DesignSystem), so divergence WITHIN an archetype
 * comes from seeding this perturbation, not from re-prompting an LLM.
 *
 * Contract:
 *   - seed 0 (or undefined) is the IDENTITY — returns the base tokens unchanged, byte-for-byte.
 *     (So every existing caller / test that resolves without a seed is unaffected.)
 *   - seed k (k ≥ 1) is reproducible: same (tokens, k) → same perturbed tokens.
 *   - the perturbation stays WITHIN the archetype family: canvas identity (dark-vs-light) is
 *     preserved (bg/fg barely move), the accent + secondary colors move most, sharp archetypes
 *     stay sharp (radius 0 stays 0), and structural choices (grid columns, maxWidth) are fixed.
 *
 * What varies: palette (HSL nudges, accent widest), layout density (radius / gutter / space),
 * type drama (display-scale steps + weights), illustration detail. Families are NOT swapped here
 * (that needs a curated sibling vocabulary — a later, Adele-seeded refinement).
 */
import type { DesignTokens } from "./types.js";
export interface PerturbOptions {
    /** Google-Fonts-loadable sibling faces for the archetype's stance; one may replace the display
     *  face (the original stays as a fallback). Omit to leave typography faces untouched. */
    displaySiblings?: string[];
}
/**
 * Deterministically perturb resolved tokens for variant `seed`. seed 0 → identity (unchanged).
 * Pure: returns a fresh DesignTokens; the input is not mutated.
 */
export declare function perturbTokens(tokens: DesignTokens, seed: number, opts?: PerturbOptions): DesignTokens;
//# sourceMappingURL=perturb.d.ts.map