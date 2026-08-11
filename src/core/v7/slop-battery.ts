/**
 * The named slop battery — deterministic checks for the template tells that remain EXPRESSIBLE in
 * the governed IR. Adopted from Impeccable v4's detector doctrine (59 named rules, JSON out, exit
 * codes) but populated from ASA's own 13 rounds of labels: most of Impeccable's web-generic rules
 * (cards-in-cards, arbitrary fonts, bounce easing, forbidden variants) are already inexpressible
 * here — that is the IR thesis working — so this battery is the residue, each check traceable to a
 * reviewer sentence or a named ban.
 *
 * ALL-REPORT by design, wired into the board record (packet phase), not the compiler: these are
 * taste-adjacent tells, and the arc's doctrine is that enforce-flips are data-gated (provenance
 * waited for r13's report data; these wait for a board that correlates findings with verdicts).
 *
 * Checks and their provenance:
 *   same-glyph-feature-grid   — the "identical icon-top feature-card triplet" ban (V6 prompt bans,
 *                               Impeccable cliché list); the sameness is the tell, not the icons.
 *   all-sections-marked       — prompt rule: "leave the rest unmarked so the marked ones mean
 *                               something"; a page with every root section marked has no argument.
 *   no-sections-marked        — the inverse: r10's reviewers named the flat undifferentiated
 *                               column as dead space.
 *   duplicate-display-copy    — r10 mercury: "the same 'cast in light / poured, polished' vocabulary"
 *                               across sections; r13's mercury editorial author independently found
 *                               a headline duplicated across masthead and article.
 *   heading-level-skip        — Impeccable's skipped-headings rule, decidable over authored
 *                               Heading levels in document order.
 *   pure-black-ink            — Impeccable's pure-black rule, decidable over emitted register CSS.
 */
import type { PageDocument, PageNode } from "./contracts.js";

export interface SlopFinding {
  check: string;
  nodeId?: string;
  evidence: string;
}

const DISPLAY_PROPS = ["headline", "heading", "title"] as const;

function everyNodeOf(nodes: readonly PageNode[]): PageNode[] {
  return nodes.flatMap((node) => [node, ...everyNodeOf(Object.values(node.slots ?? {}).flat())]);
}

export function auditDocumentSlop(document: PageDocument): SlopFinding[] {
  const findings: SlopFinding[] = [];
  const flat = everyNodeOf(document.nodes);

  for (const node of flat) {
    if (node.component !== "FeatureGrid") continue;
    const items = Array.isArray(node.props.items) ? node.props.items as { glyph?: string }[] : [];
    const glyphs = items.map((item) => item.glyph).filter((glyph): glyph is string => typeof glyph === "string");
    if (items.length >= 3 && glyphs.length === items.length && new Set(glyphs).size === 1) {
      findings.push({
        check: "same-glyph-feature-grid",
        nodeId: node.id,
        evidence: `${node.id} gives all ${items.length} items the same "${glyphs[0]}" glyph — matched icon rows are the template tell; vary them or drop them`,
      });
    }
  }

  const roots = document.nodes.filter((node) => node.component !== "Navbar" && node.component !== "Footer");
  const marked = roots.filter((node) => node.marks && Object.values(node.marks).some((value) => value !== undefined && value !== "none"));
  if (roots.length >= 4 && marked.length === roots.length) {
    findings.push({
      check: "all-sections-marked",
      evidence: `every one of ${roots.length} sections carries marks — when everything is drawn forward, nothing is; unmark the sections that are not the argument`,
    });
  }
  if (roots.length >= 5 && marked.length === 0) {
    findings.push({
      check: "no-sections-marked",
      evidence: `none of ${roots.length} sections carries a mark — the flat undifferentiated column blinded reviewers name as dead space`,
    });
  }

  const seen = new Map<string, string>();
  for (const node of flat) {
    for (const prop of DISPLAY_PROPS) {
      const value = node.props?.[prop];
      if (typeof value !== "string") continue;
      const normalized = value.trim().toLowerCase().replace(/\s+/g, " ");
      if (normalized.split(" ").length < 3) continue;
      const prior = seen.get(normalized);
      if (prior && prior !== node.id) {
        findings.push({
          check: "duplicate-display-copy",
          nodeId: node.id,
          evidence: `${node.id} repeats ${prior}'s display copy verbatim ("${value.trim().slice(0, 60)}") — one claim, one place`,
        });
      } else {
        seen.set(normalized, node.id);
      }
    }
  }

  let lastLevel: number | undefined;
  for (const node of flat) {
    if (node.component !== "Heading") continue;
    const level = typeof node.props.level === "number" ? node.props.level : undefined;
    if (level === undefined) continue;
    if (lastLevel !== undefined && level > lastLevel + 1) {
      findings.push({
        check: "heading-level-skip",
        nodeId: node.id,
        evidence: `${node.id} jumps from h${lastLevel} to h${level} — a reader's outline loses a rung`,
      });
    }
    lastLevel = level;
  }

  return findings;
}

/** Pure-black paint in emitted register CSS. Report-only: a family may commit to true black as a
 *  voice, but it should be a decision someone can point at, not a default nobody chose. */
export function auditCssSlop(css: string): SlopFinding[] {
  const findings: SlopFinding[] = [];
  for (const match of css.matchAll(/([^{}]+)\{[^{}]*(?:color|background(?:-color)?)\s*:\s*(#000(?:000)?)\b[^{}]*\}/g)) {
    findings.push({
      check: "pure-black-ink",
      evidence: `${match[1]!.trim().slice(0, 80)} paints ${match[2]} — pure black reads as unconsidered next to a governed palette's own dark`,
    });
  }
  return findings;
}
