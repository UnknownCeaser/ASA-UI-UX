/**
 * V6 — always-on, no-LLM anti-slop lint + comment-mode section ids (finalize-chain passes).
 *
 * ASA's anti-slop discipline lives mostly in PROMPT text (the craft floor) and behind the optional
 * enableCritique LLM audit. This ports the regex-DETECTABLE tells into a pure, unconditional pass that runs
 * on every finalized page — Open Design's encoded anti-slop rules ("#6366f1 is the AI-default tell"), as
 * code. It never blocks a page (findings ride along as an inspectable HTML comment); paired with a build-time
 * section-id stamp so the workbench can later offer click-an-element "comment to edit".
 */
import type { DesignSystem } from "../design-system/types.js";
export type SlopSeverity = "P0" | "P1" | "P2";
export interface SlopFinding {
    severity: SlopSeverity;
    code: string;
    message: string;
}
export declare function auditSlop(html: string, _ds?: DesignSystem): SlopFinding[];
/** Append the lint findings as an inspectable HTML comment (never visual, never blocks). Idempotent. */
export declare function injectSlopComment(html: string, findings: SlopFinding[]): string;
/**
 * Stamp a stable `data-asa-section="n"` on each structural region (<section>/<main>/<header>/<footer>/
 * <article>) so the workbench can later address an element for click-to-comment edits. Idempotent.
 */
export declare function injectSectionIds(html: string): string;
//# sourceMappingURL=slop-lint.d.ts.map