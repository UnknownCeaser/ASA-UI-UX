/**
 * Copy budgets — the affordance half of container fit.
 *
 * The compiler refuses over-long display copy and warns when a word forces the type under its floor,
 * but until now those numbers reached the author only as rejection text, one spent tool call at a
 * time. This module computes the same numbers from the same constants BEFORE any copy is written, so
 * the catalog can advertise, per text slot: how many words the role permits, and how long its longest
 * unbroken word may run before the stylesheet's word cap shrinks the type beneath the role's floor.
 * One arithmetic, three consumers: stylesheet cap, compile warning, authoring budget.
 */
import { assessDisplayFit, assessDisplayWordFit, V7_DISPLAY_FIT } from "./display-fit.js";
import type { PageNode } from "./contracts.js";

export interface V7DisplayCopyRole {
  component: string;
  property: string;
  maxWords: number;
  /** The px floor the word cap defends for this role; absent for section-scale headings wrapping freely. */
  floorPx?: number;
}

/**
 * The display-role registry: every prop the compiler word-caps or geometry-checks, in one place.
 * `displayCopyRefs` (compiler) and `copyBudgetsFor` (authoring surface) both read it, so the refusal
 * and the affordance cannot disagree. Ticker items are word-capped in the compiler's own traversal
 * (array-valued), and Heading display text is geometry-budgeted separately — see copyBudgetsFor.
 */
export const V7_DISPLAY_COPY_ROLES: readonly V7DisplayCopyRole[] = [
  { component: "Hero", property: "headline", maxWords: 14, floorPx: V7_DISPLAY_FIT.headlineFloorPx },
  { component: "CTA", property: "headline", maxWords: 14, floorPx: V7_DISPLAY_FIT.headlineFloorPx },
  { component: "EditorialMasthead", property: "headline", maxWords: 14, floorPx: V7_DISPLAY_FIT.headlineFloorPx },
  { component: "ArticleBody", property: "heading", maxWords: 16 },
  { component: "FeatureGrid", property: "heading", maxWords: 10 },
  { component: "StoryIndex", property: "heading", maxWords: 10 },
];

export interface V7CopyBudget {
  property: string;
  maxWords?: number;
  /** Longest total text that holds the display floor (display Heading only — other roles wrap freely). */
  maxChars?: number;
  /** Longest single unbroken word before the word cap shrinks the type under the role's floor. */
  maxWordChars?: number;
  note: string;
}

/**
 * The copy budgets for a component's display-bearing text slots at a given column share (1 outside
 * any Field). Returns [] for components with no display-scale text.
 */
export function copyBudgetsFor(component: string, columnShare = 1): V7CopyBudget[] {
  if (component === "Heading") {
    const line = assessDisplayFit(1, columnShare);
    const word = assessDisplayWordFit(1, columnShare, V7_DISPLAY_FIT.floorPx);
    return [{
      property: "text",
      maxChars: line.maxChars,
      maxWordChars: word.maxWordChars,
      note: `display variant: ≤${line.maxChars} characters total and longest word ≤${word.maxWordChars} characters hold display scale; section/label variants wrap freely`,
    }];
  }
  if (component === "Ticker") {
    return [{ property: "items[]", maxWords: 8, note: "≤8 words per item" }];
  }
  return V7_DISPLAY_COPY_ROLES.filter((role) => role.component === component).map((role) => {
    if (role.floorPx === undefined) {
      return { property: role.property, maxWords: role.maxWords, note: `≤${role.maxWords} words` };
    }
    const word = assessDisplayWordFit(1, columnShare, role.floorPx);
    return {
      property: role.property,
      maxWords: role.maxWords,
      maxWordChars: word.maxWordChars,
      note: `≤${role.maxWords} words; longest word ≤${word.maxWordChars} characters holds headline scale at every viewport`,
    };
  });
}

/**
 * Budgets for every node of a document at its ACTUAL column share — the getDocument companion to the
 * catalog's share-1 budgets. Shares come from the compiler's resolveColumnShares walk; taking them as
 * an argument keeps this module physics-only and free of an import cycle.
 */
export function documentCopyBudgets(nodes: readonly PageNode[], shares: ReadonlyMap<string, number>): Record<string, V7CopyBudget[]> {
  const budgets: Record<string, V7CopyBudget[]> = {};
  const walk = (node: PageNode): void => {
    const nodeBudgets = copyBudgetsFor(node.component, shares.get(node.id) ?? 1);
    if (nodeBudgets.length > 0) budgets[node.id] = nodeBudgets;
    Object.values(node.slots ?? {}).forEach((children) => children.forEach(walk));
  };
  nodes.forEach(walk);
  return budgets;
}
