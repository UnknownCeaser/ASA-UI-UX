/**
 * Coherence critic (ASA V5, Wave 4) — a DETERMINISTIC gate that verifies a composed page actually built
 * from its identity, rather than reinventing colours/fonts. The whole coherence spine of ASA V5 is that
 * the page CSS and every bench asset (logo / cinemagraph / ascii-art / lens / mirror hero) are briefed
 * from ONE token tree; a page that ignores the `--asa-*` tokens and hardcodes its own palette will not
 * re-theme and will drift from its own logo and generated assets. That's the failure this catches.
 *
 * High-signal + false-positive-averse: it fires only when the token spine is EGREGIOUSLY ignored (zero
 * token colour usage on a colour-heavy page), not when a page merely derives a few shades (which the
 * design-system prompt explicitly allows). Folded into critiqueDesign next to the lens critic.
 */
import type { DesignSystem } from "../design-system/types.js";
export type CoherenceSeverity = "P0" | "P1" | "P2";
export interface CoherenceFinding {
    severity: CoherenceSeverity;
    code: string;
    message: string;
}
/** Audit a page's use of the identity token spine. Pure. `ds` supplies the identity fonts to look for. */
export declare function auditCoherence(html: string, ds: DesignSystem): CoherenceFinding[];
/** Format findings as the `"P1: <message>"` issue strings the critique pass collects. */
export declare function coherenceFindingsAsIssues(findings: CoherenceFinding[]): string[];
//# sourceMappingURL=coherence-critic.d.ts.map