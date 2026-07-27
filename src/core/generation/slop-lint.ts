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

// High-PRECISION rules only (a noisy lint gets ignored). Each is a concrete, regex-detectable AI tell.
const RULES: ReadonlyArray<{ code: string; severity: SlopSeverity; test: RegExp; message: string }> = [
  { code: "font-inter", severity: "P1", test: /font-family\s*:\s*[^;{}]*\bInter\b/i, message: "Uses the Inter font (the AI-default tell) — use the identity's display/body faces." },
  { code: "font-generic-sans", severity: "P1", test: /font-family\s*:\s*[^;{}]*\b(Roboto|Arial|Helvetica Neue)\b/i, message: "Uses a generic system sans (Roboto/Arial/Helvetica Neue) instead of the identity's type." },
  { code: "ai-purple", severity: "P1", test: /#6366f1|#7c3aed|#8b5cf6|#a855f7/i, message: "Uses the AI-default indigo/violet (#6366f1 family) — off-identity slop." },
  { code: "gradient-text", severity: "P2", test: /(?:-webkit-)?background-clip\s*:\s*text/i, message: "Gradient-clipped text — an overused AI pattern; use a solid on-token colour." },
  { code: "transition-all", severity: "P2", test: /transition\s*:\s*all\b/i, message: "transition: all — animates layout props (janky); transition specific properties." },
];

/** Pure regex anti-slop lint over the finalized HTML. `ds` reserved for future token-aware checks. */
/** ASA runtime substrings that must NEVER appear outside <script>/<style> — visible raw JS is the
 *  worst possible defect (a wall of code on the page). The finalize repair pass heals the known
 *  orphaned-closer shape; this rule catches whatever variants survive it. */
const RUNTIME_TEXT_MARKERS = ["__asaIO", "__asaInit", "IntersectionObserver(function", "requestAnimationFrame(loop)"];

export function auditSlop(html: string, _ds?: DesignSystem): SlopFinding[] {
  const out: SlopFinding[] = [];
  for (const r of RULES) if (r.test.test(html)) out.push({ severity: r.severity, code: r.code, message: r.message });
  const visible = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  const naked = RUNTIME_TEXT_MARKERS.find((m) => visible.includes(m));
  if (naked) {
    out.push({
      severity: "P0",
      code: "naked-runtime-js",
      message: `Raw runtime JavaScript ("${naked}"…) is rendering as visible page text — a <script> tag boundary was broken by an edit. Re-wrap or remove the stray code.`,
    });
  }
  return out;
}

const SLOP_MARKER = "asa-slop-report";

/** Append the lint findings as an inspectable HTML comment (never visual, never blocks). Idempotent. */
export function injectSlopComment(html: string, findings: SlopFinding[]): string {
  if (findings.length === 0 || html.includes(SLOP_MARKER)) return html;
  const body = findings.map((f) => `  ${f.severity} ${f.code}: ${f.message}`).join("\n");
  const comment = `\n<!--${SLOP_MARKER}\n${body}\n-->\n`;
  const idx = html.toLowerCase().lastIndexOf("</body>");
  return idx === -1 ? html + comment : html.slice(0, idx) + comment + html.slice(idx);
}

const SECTION_MARKER = "data-asa-section";

/**
 * Stamp a stable `data-asa-section="n"` on each structural region (<section>/<main>/<header>/<footer>/
 * <article>) so the workbench can later address an element for click-to-comment edits. Idempotent.
 */
export function injectSectionIds(html: string): string {
  // Continue numbering from the highest existing index: a refine turn can ADD structural sections
  // to an already-stamped page, and those must become targetable without renumbering the old ones.
  let n = 0;
  for (const m of html.matchAll(new RegExp(`${SECTION_MARKER}="(\\d+)"`, "g"))) {
    n = Math.max(n, Number(m[1]) + 1);
  }
  return html.replace(
    /<(section|main|header|footer|article)\b((?:[^>"']|"[^"]*"|'[^']*')*?)>/gi,
    (m, tag: string, attrs: string) => (attrs.includes(SECTION_MARKER) ? m : `<${tag} ${SECTION_MARKER}="${n++}"${attrs}>`),
  );
}
