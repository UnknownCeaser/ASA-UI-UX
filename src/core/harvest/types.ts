/**
 * ASA — template harvesting: turn an agent-authored design into a reusable, token-bound, role-tagged
 * structural IR (the meso/micro layers of the LAYOUT axis; see project_asa_layout_grammar).
 *
 * The thesis: color + typography are already RESOLVED, swappable token axes; layout is the deep one,
 * a hierarchy — macro skeleton (LayoutStructure), meso sections (this file), micro components. An agent
 * page is a one-off HTML blob; harvesting recovers its STRUCTURE as an editable, re-emittable source so
 * it can be re-themed, re-laid-out, and registered — all deterministically at reuse time. The (optional)
 * LLM cost lives at HARVEST time, ONCE; every reuse is $0.
 *
 * A harvested template is data, not a render function — that's what lets it be re-LAID-OUT (reordered /
 * re-placed), which a frozen render() could never do.
 */

import type { LayoutStance } from "../archetypes/types.js";

/** Closed vocabulary of SECTION roles (meso layout). Closed like LayoutStance so classification is a
 *  bounded, deterministic decision. */
export type SectionRole =
  | "nav"
  | "hero"
  | "feature-grid"
  | "gallery"
  | "content"
  | "cta"
  | "form"
  | "data"
  | "testimonial"
  | "footer";

export const SECTION_ROLES: readonly SectionRole[] = [
  "nav",
  "hero",
  "feature-grid",
  "gallery",
  "content",
  "cta",
  "form",
  "data",
  "testimonial",
  "footer",
];

/** Closed vocabulary of recognized COMPONENT types (micro layout — the leaves). */
export type ComponentType = "button" | "input" | "table" | "nav" | "media" | "badge" | "card";

export const COMPONENT_TYPES: readonly ComponentType[] = [
  "button",
  "input",
  "table",
  "nav",
  "media",
  "badge",
  "card",
];

/** One harvested section — a role-tagged, token-bound structural fragment plus the components in it. */
export interface HarvestedSection {
  /** The `data-asa-section` index it came from (stable within the source page). */
  index: number;
  /** The structural tag (section/header/footer/article/nav). */
  tag: string;
  role: SectionRole;
  /** The section's OUTER html, with source-palette literals rebound to `var(--asa-color-*)` so it
   *  re-themes under any identity. Styled by the harvested `css` (which travels with the template). */
  html: string;
  /** Component types recognized inside (micro layout — feeds a future component library). */
  components: ComponentType[];
}

/** A harvested COMPONENT instance (micro layout) — a token-bound subtree + the css scoped to it, so it
 *  re-themes and drops into any page. Deduplicated across harvests by `signature` (identical style →
 *  one library entry) — the accumulating design-system inventory ("the button styles ASA has produced"). */
export interface HarvestedComponent {
  id: string;
  type: ComponentType;
  /** Dedup key: `${type}-${hash(tag + classes + normalized scoped css)}`. Filename-safe. */
  signature: string;
  tag: string;
  classes: string[];
  /** The instance's token-bound outer html. */
  html: string;
  /** The css rules (token-bound) scoped from the source page that style this component. */
  css: string;
  sourceTemplateId?: string;
  sourceDesignId?: string;
}

export type HarvestPromotionState = "quarantined" | "candidate" | "trial" | "approved";

export interface HarvestPromotionEvidence {
  license: "asa-generated" | "verified-third-party" | "unknown";
  sourceAccepted: boolean;
  independentSourceDesignIds: string[];
  accessibility: "pass" | "fail" | "not-run";
  responsive: "pass" | "fail" | "not-run";
  visualDistinctivenessScore?: number;
  visualGatePassed?: boolean;
  reviewerApproval?: {
    reviewer: string;
    approvedAt: string;
  };
}

export interface HarvestPromotionRecord {
  version: 1;
  state: HarvestPromotionState;
  score: number;
  evaluatedAt: string;
  findings: string[];
  evidence: HarvestPromotionEvidence;
}

/** A harvested design — the reusable structural IR. Re-emit it with `emitHarvested`. */
export interface HarvestedTemplate {
  id: string;
  /** The design it was harvested from (provenance). */
  sourceDesignId?: string;
  /** The identity it was harvested from (the token-binding was computed against this). */
  archetypeId?: string;
  /** V7 family register provenance. Promotions stay within this register unless human-approved. */
  registerId?: string;
  /** The source page's <title>, captured so a re-emit's browser-tab matches its (retained) content —
   *  a re-theme keeps the harvested body, so the theme identity's name would mislabel it. */
  title?: string;
  /** The classified macro layout stance (so it can slot into the layout grammar / catalog). */
  stance?: LayoutStance;
  /** layoutFingerprint hash — dedup + novelty ("a layout we don't have yet"). */
  fingerprint: string;
  /** The page's stylesheet, token-bound — travels with the sections (agent CSS lives in <head>). */
  css: string;
  /** The role-tagged, token-bound sections in source order. */
  sections: HarvestedSection[];
  /** The source section order as roles — the default emit order. */
  roleOrder: SectionRole[];
  /** Automated lifecycle evidence. Only approved records may enter an agent-visible catalog. */
  promotion?: HarvestPromotionRecord;
}
