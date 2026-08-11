/**
 * Lens-aware critic (ASA V5, Lens Wave 4) — a DETERMINISTIC static audit of a composed page for lens /
 * effect / craft misuse. Cheap (no LLM, no render), falsifiable, and folded into the critique pass so
 * every generated page is checked for the failure modes the effect layers can introduce:
 *
 *   • a letterform-distorting MEDIA-ONLY effect (chroma / halo / glass) landing on body copy or on
 *     interactive text (the craft-floor legibility rule, mechanically enforced);
 *   • kinetic-type on long running copy (it wraps EVERY word in a span — fine for a headline, a mess on
 *     a paragraph);
 *   • an <img> under a media effect with no alt text;
 *   • hand-rolled motion (an agent-authored @keyframes / animation) with NO prefers-reduced-motion guard
 *     anywhere (the built-in effects ship their own guard; this catches motion the agent added on top);
 *   • a darkening page-safe effect (vignette / grain) wrapping a section of body copy — an advisory to
 *     verify text stays legible under the overlay.
 *
 * These are HEURISTICS over the HTML string (no DOM parser dependency) — tuned to be high-signal and
 * false-positive-averse. A finding names the effect + the offending tag so it is actionable.
 */
export type LensFindingSeverity = "P0" | "P1" | "P2";
export interface LensFinding {
    severity: LensFindingSeverity;
    /** Stable machine code for the rule (for tests / dedup). */
    code: string;
    /** Human-readable, actionable message (already priority-agnostic; the severity is separate). */
    message: string;
}
/**
 * Audit a composed HTML page for lens/effect/craft misuse. Pure + deterministic. Returns findings in a
 * stable order (P0 → P1 → P2); an empty array means the page is clean by these rules.
 */
export declare function auditLensUsage(html: string): LensFinding[];
/** Format findings as the `"P1: <message>"` issue strings the critique pass collects. */
export declare function lensFindingsAsIssues(findings: LensFinding[]): string[];
//# sourceMappingURL=lens-critic.d.ts.map