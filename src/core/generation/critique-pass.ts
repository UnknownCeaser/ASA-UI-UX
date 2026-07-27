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

import { completeSimple, type Tool } from "@earendil-works/pi-ai/compat";
import { type Static, Type } from "@sinclair/typebox";
import { getAsaApiKey, getAsaModel, forcedToolChoice } from "./model-config.js";
import { auditLensUsage, lensFindingsAsIssues } from "../bench/lens-critic.js";
import { auditCoherence, coherenceFindingsAsIssues } from "../bench/coherence-critic.js";
import type { DesignSystem } from "../design-system/types.js";

export interface CritiqueResult {
  /** Design Health Score: 1–10 */
  score: number;
  /** Priority-tagged issues found (e.g. "P0: Uses Inter font") */
  issues: string[];
  /** Auto-revised HTML — present only when score < 6 and improvement was applied */
  improvedHtml?: string;
}

// ─── Audit schema ────────────────────────────────────────────────────────────

const auditSchema = Type.Object({
  score: Type.Number({
    minimum: 1,
    maximum: 10,
    description: "Overall Design Health Score 1-10. 1 = unusable, 10 = production-quality.",
  }),
  issues: Type.Array(Type.String(), {
    description:
      "Priority-tagged issues, one per array entry. Format each as 'P0: <critical>', 'P1: <major>', or 'P2: <minor>'. Reference the specific AI slop pattern or heuristic that was violated.",
  }),
  shouldImprove: Type.Boolean({
    description: "True iff the score is below 6 AND the listed issues are fixable through HTML/CSS edits.",
  }),
});

const auditTool: Tool<typeof auditSchema> = {
  name: "submit_design_audit",
  description:
    "Submit the design audit results: an overall score, a list of priority-tagged issues, and a flag for whether automatic improvement should be attempted. Call exactly once.",
  parameters: auditSchema,
};

const AUDIT_SYSTEM_PROMPT = `You are a senior design engineer conducting a quality audit of an HTML/CSS UI design. Check for AI slop patterns, animation anti-patterns, and design quality issues, then call submit_design_audit exactly once.

## AI Slop Pattern Checklist (check each):
1. Inter, Roboto, Arial, Open Sans — monoculture font choices
2. Centered hero with generic headline — default layout bias
3. Purple/blue gradient aesthetic — AI aesthetic fingerprint
4. Gradient text (background-clip: text) — overused effect
5. Neon glow on dark backgrounds — AI dark mode cliché
6. Generic card grid as primary layout — template default
7. "transition: all" — animation anti-pattern
8. scale(0) entry animation — nothing appears from nothing
9. ease-in on UI elements — feels sluggish
10. Missing :active states on buttons — no tactile feedback
11. Pure #000 or #fff for large areas — harsh contrast
12. Pure gray neutrals (gray-500, gray-600) — untinted, flat
13. Glassmorphism as a primary aesthetic (not accent) — overused
14. Generic placeholder text "Lorem ipsum" — not realistic
15. No focus-visible styles — accessibility failure
16. Arbitrary z-index values (z-50, z-10 everywhere) — no system
17. Missing empty/loading/error states for interactive elements
18. Generic stock-photo hero placeholder — no personality
19. Symmetric centered layout when asymmetry would be stronger
20. Missing hover states on interactive elements
21. Inconsistent spacing (mixing 12px, 13px, 15px irregularly)
22. All caps overused on body text — not just headings
23. Shadow inconsistency (mixing multiple shadow scales)
24. Color used as only indicator of state — accessibility failure
25. No max-width on body text (lines > 75ch)

## Nielsen Heuristics (factor into the overall score):
- Visibility of system status
- Match between system and real world
- User control and freedom
- Consistency and standards
- Error prevention`;

// ─── Public API ──────────────────────────────────────────────────────────────

// The audit returns a small tool-call (score + issues); bound it so a mis-behaving provider can't ramble
// past the tool call (pi-ai's default cap is model.maxTokens/3). The IMPROVEMENT pass is NOT capped here —
// it emits a full corrected HTML document and needs the model's normal budget. Env-overridable.
const AUDIT_MAX_TOKENS = Math.max(256, Number(process.env["ASA_CRITIQUE_MAX_TOKENS"] ?? 2048));

/** One audit pass — deterministic gates + the LLM score. `degraded` = the LLM audit was unreliable (no
 *  tool call / call failed), so the score is a meaningless default and callers must NOT loop on it. */
export interface AuditResult {
  score: number;
  issues: string[];
  shouldImprove: boolean;
  degraded: boolean;
}

/** Score a design (deterministic critics + one LLM audit call). No revision — pure assessment. */
export async function auditDesign(htmlContent: string, ds?: DesignSystem): Promise<AuditResult> {
  const model = getAsaModel("critique");
  const apiKey = getAsaApiKey("critique");
  const forceAudit = forcedToolChoice("critique", auditTool.name);
  const auditOpts = {
    maxTokens: AUDIT_MAX_TOKENS,
    ...(apiKey ? { apiKey } : {}),
    // V6: FORCE submit_design_audit so a weak tool-caller can't silently skip it (which would degrade the
    // critique loop's score → fail-open). Providers without tool-choice → undefined → unchanged behavior.
    ...(forceAudit ? { toolChoice: forceAudit } : {}),
  };

  const userPrompt = `Audit this HTML/CSS design. Check all 25 AI slop patterns, animation quality, and Nielsen heuristics. Submit your assessment via submit_design_audit.

\`\`\`html
${htmlContent.slice(0, 14000)}
\`\`\``;

  let score = 5;
  let issues: string[] = [];
  let shouldImprove = false;
  let degraded = false;

  // Deterministic gates — cheap (no LLM), always run, prepended so the mechanical defects the effect
  // layers + identity spine can introduce surface even if the LLM audit misses them.
  const lensIssues = lensFindingsAsIssues(auditLensUsage(htmlContent));
  const coherenceIssues = ds ? coherenceFindingsAsIssues(auditCoherence(htmlContent, ds)) : [];
  const deterministicIssues = [...coherenceIssues, ...lensIssues];

  try {
    const auditResponse = await completeSimple(
      model,
      {
        systemPrompt: AUDIT_SYSTEM_PROMPT,
        messages: [{ role: "user", timestamp: Date.now(), content: [{ type: "text", text: userPrompt }] }],
        tools: [auditTool],
      },
      auditOpts,
    );
    const toolCall = auditResponse.content.find((c) => c.type === "toolCall" && c.name === auditTool.name);
    if (toolCall && toolCall.type === "toolCall") {
      const args = toolCall.arguments as Static<typeof auditSchema>;
      score = args.score;
      issues = args.issues;
      shouldImprove = args.shouldImprove;
    } else {
      degraded = true; // model didn't emit the tool call → score is a default, don't trust/loop on it
      issues = ["P2: Critique skipped — model did not emit submit_design_audit tool call"];
    }
  } catch (err) {
    degraded = true;
    issues = [`P2: Critique LLM call failed — ${String(err)}`];
  }

  // Prepend deterministic findings (mechanical + high-confidence). A deterministic P0/P1 forces improvement.
  if (deterministicIssues.length > 0) {
    issues = [...deterministicIssues, ...issues];
    if (deterministicIssues.some((i) => i.startsWith("P0") || i.startsWith("P1"))) shouldImprove = true;
  }

  return { score, issues, shouldImprove, degraded };
}

/** One revision pass — an LLM HTML rewrite that fixes the P0/P1 issues. Returns the corrected HTML. */
export async function reviseDesign(htmlContent: string, score: number, issues: string[]): Promise<string> {
  const model = getAsaModel("critique");
  const apiKey = getAsaApiKey("critique");
  const streamOpts = apiKey ? { apiKey } : undefined;

  const improvePrompt = `This design scored ${score}/10 with these issues:
${issues.join("\n")}

Fix the P0 and P1 issues in the HTML below. Output ONLY the corrected complete HTML file — no explanation.

\`\`\`html
${htmlContent.slice(0, 12000)}
\`\`\``;

  const improveResponse = await completeSimple(
    model,
    {
      systemPrompt:
        "You are an expert front-end developer. Fix the listed design issues in the HTML file. Output ONLY the corrected HTML — no markdown, no explanation.",
      messages: [{ role: "user", timestamp: Date.now(), content: [{ type: "text", text: improvePrompt }] }],
    },
    streamOpts,
  );

  // Strip <think>...</think> defensively in case the model is a reasoner.
  return improveResponse.content
    .filter((c) => c.type === "text")
    .map((c) => (c as { type: "text"; text: string }).text)
    .join("")
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .trim();
}

export async function critiqueDesign(
  htmlContent: string,
  autoImprove: boolean = false,
  ds?: DesignSystem,
): Promise<CritiqueResult> {
  const a = await auditDesign(htmlContent, ds);
  if (!autoImprove || !a.shouldImprove) return { score: a.score, issues: a.issues };
  const improvedHtml = await reviseDesign(htmlContent, a.score, a.issues);
  return { score: a.score, issues: a.issues, improvedHtml };
}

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
export async function critiqueLoopWith(
  htmlContent: string,
  deps: CritiqueLoopDeps,
  opts: CritiqueLoopOptions = {},
): Promise<CritiqueLoopResult> {
  const threshold = opts.threshold ?? 7;
  const maxIterations = Math.max(0, opts.maxIterations ?? 2);
  let html = htmlContent;
  let iterations = 0;
  let audit = await deps.audit(html, opts.ds);
  opts.onIteration?.(0, audit.score);

  while (
    iterations < maxIterations &&
    audit.score < threshold &&
    audit.shouldImprove &&
    !audit.degraded &&
    (opts.canContinue?.() ?? true)
  ) {
    const revised = await deps.revise(html, audit.score, audit.issues);
    if (!revised || revised.length < 100) break; // reviser produced nothing usable → keep the prior HTML
    html = revised;
    iterations++;
    audit = await deps.audit(html, opts.ds);
    opts.onIteration?.(iterations, audit.score);
  }

  return { score: audit.score, issues: audit.issues, html, iterations, improved: iterations > 0 };
}

/** V6 — the critique loop-until-quality GATE, wired to the real LLM audit + revise passes. */
export function critiqueLoop(htmlContent: string, opts: CritiqueLoopOptions = {}): Promise<CritiqueLoopResult> {
  return critiqueLoopWith(htmlContent, { audit: auditDesign, revise: reviseDesign }, opts);
}
