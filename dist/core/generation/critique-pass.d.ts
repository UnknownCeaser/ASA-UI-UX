/**
 * Critique Pass — optional post-generation quality assessment.
 *
 * Runs a single tool-calling LLM audit against each generated HTML file using
 * heuristics sourced from .pi/skills/critique/SKILL.md:
 *   - 25 AI slop pattern detectors (Inter font, centered hero, gradient text, etc.)
 *   - Nielsen's 10 heuristics scoring
 *   - Emil Kowalski animation quality checks
 *   - Color quality (pure grays, AI purple, WCAG contrast)
 *
 * The audit call uses pi-ai's tool-call surface so the score/issues come back
 * as schema-validated arguments — no JSON parsing of model text. The follow-up
 * improvement call returns raw HTML, so it stays as a text completion.
 *
 * Only runs when GenerationJob.enableCritique is true.
 */
import type { DesignSystem } from "../design-system/types.js";
export interface CritiqueResult {
    /** Design Health Score: 1–10 */
    score: number;
    /** Priority-tagged issues found (e.g. "P0: Uses Inter font") */
    issues: string[];
    /** Auto-revised HTML — present only when score < 6 and improvement was applied */
    improvedHtml?: string;
}
/** One audit pass — deterministic gates + the LLM score. `degraded` = the LLM audit was unreliable (no
 *  tool call / call failed), so the score is a meaningless default and callers must NOT loop on it. */
export interface AuditResult {
    score: number;
    issues: string[];
    shouldImprove: boolean;
    degraded: boolean;
}
/** Score a design (deterministic critics + one LLM audit call). No revision — pure assessment. */
export declare function auditDesign(htmlContent: string, ds?: DesignSystem): Promise<AuditResult>;
/** One revision pass — an LLM HTML rewrite that fixes the P0/P1 issues. Returns the corrected HTML. */
export declare function reviseDesign(htmlContent: string, score: number, issues: string[]): Promise<string>;
export declare function critiqueDesign(htmlContent: string, autoImprove?: boolean, ds?: DesignSystem): Promise<CritiqueResult>;
export interface CritiqueLoopResult {
    /** The final score after the last audit. */
    score: number;
    /** The final audit's issues. */
    issues: string[];
    /** The best HTML — the last revision that stuck, or the original if no revision ran. */
    html: string;
    /** How many revise+re-audit rounds ran (0 = shipped as-is). */
    iterations: number;
    /** True iff at least one revision was applied. */
    improved: boolean;
}
export interface CritiqueLoopOptions {
    /** Stop once the audit score reaches this (default 7). */
    threshold?: number;
    /** Hard cap on revise+re-audit rounds (default 2). */
    maxIterations?: number;
    ds?: DesignSystem;
    /** Called after each audit with (iteration, score) — for progress SSE. iteration 0 = the first audit. */
    onIteration?: (iteration: number, score: number) => void;
    /** Optional guard: return false to stop early (e.g. a per-job cost cap has been hit). */
    canContinue?: () => boolean;
}
/** The audit + revise primitives the loop drives — injectable so the control flow is hermetically testable. */
export interface CritiqueLoopDeps {
    audit: (html: string, ds?: DesignSystem) => Promise<AuditResult>;
    revise: (html: string, score: number, issues: string[]) => Promise<string>;
}
/**
 * The critique loop-until-quality control flow, over injectable audit/revise. Audit → while the score is
 * below threshold, the model says it can improve, and we're under the iteration cap: revise → re-audit →
 * repeat. FAIL-OPEN by design: a DEGRADED audit (weak tool-caller → meaningless default score) never loops,
 * a reviser that returns nothing usable ships the prior HTML, and `canContinue` lets a cost meter stop it.
 */
export declare function critiqueLoopWith(htmlContent: string, deps: CritiqueLoopDeps, opts?: CritiqueLoopOptions): Promise<CritiqueLoopResult>;
/** V6 — the critique loop-until-quality GATE, wired to the real LLM audit + revise passes. */
export declare function critiqueLoop(htmlContent: string, opts?: CritiqueLoopOptions): Promise<CritiqueLoopResult>;
//# sourceMappingURL=critique-pass.d.ts.map