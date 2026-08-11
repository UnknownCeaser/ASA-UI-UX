/**
 * ASA V5 — DesignSystem value validation. The token primitives DOCUMENT invariants (hex format,
 * fontWeight ∈ [1,1000], cubicBezier x ∈ [0,1], finite non-negative dimensions/durations) but the
 * types can't enforce them. The curated v1 tables always pass; this is the choke point a LATER
 * generative resolver (palette synthesis from a seed) or a workbench token-edit must clear before
 * the tokens reach a rendered page or a bench asset — so a malformed value can't propagate silently.
 */
import type { DesignSystem } from "./types.js";
export interface ValidationResult {
    ok: boolean;
    /** Each error is prefixed with the offending token's canonical path. */
    errors: string[];
}
export declare function validateDesignSystem(ds: DesignSystem): ValidationResult;
//# sourceMappingURL=validate.d.ts.map