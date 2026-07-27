/**
 * Deterministic layout remix — advance a design's identity to the NEXT curated skeleton variant of
 * its stance and re-render through the template / UI engine. No LLM, no re-classify, ~instant ($0).
 *
 * How it works: the template + UI-template renderers are pure functions of the resolved DesignSystem,
 * and they now read `ds.layout` (navModel → shell, paneTopology → region, density → template pick). So
 * bumping the layout variant and re-rendering yields a genuinely different skeleton on the SAME
 * identity. This applies to any identity, but note it produces a TEMPLATE/UI surface — it does not
 * re-flow bespoke agent-authored HTML (that still needs the LLM remix).
 */

import type { DesignSystem } from "../design-system/types.js";
import type { LayoutStance } from "../archetypes/types.js";
import { LAYOUT_BY_STANCE, resolveLayoutStructure } from "../design-system/tables.js";
import { renderTemplatePage } from "../templates/render.js";
import { renderUIPage } from "../templates/ui/index.js";
import { finalizeDesignHtml } from "./css-compat.js";
import { detectUiIntent } from "./ui-mode.js";
import { ARCHETYPES } from "../archetypes/index.js";
import { harvestTemplate } from "../harvest/extract.js";
import { emitHarvested } from "../harvest/emit.js";
import type { HarvestedSection } from "../harvest/types.js";

export interface RemixLayoutResult {
  /** Finalized, standalone HTML for the remixed surface. */
  html: string;
  /** The identity with its `layout` advanced to the new variant (persist this as the new `.ds`). */
  ds: DesignSystem;
  stance: LayoutStance;
  /** The variant this remix landed on, and where it came from (for a human-readable note). */
  variantId: string;
  fromVariantId?: string;
  /** Which engine rendered it — "ui" for operable surfaces, "page" for narrative templates. */
  surface: "ui" | "page";
  /** True when the remix produced a surface that actually differs from the current variant's render.
   *  False only when every remaining variant renders identically (a stance whose variants differ only
   *  on an axis this engine doesn't express) — the caller may surface "no further layout variant". */
  distinct: boolean;
}

/** The stance to remix within: the resolved layout's, else the archetype's, else a safe default. */
function layoutStanceOf(ds: DesignSystem): LayoutStance {
  if (ds.layout?.stance) return ds.layout.stance;
  const arch = ARCHETYPES.find((a) => a.id === ds.meta.archetypeId);
  return arch?.layoutStance ?? "swiss-grid";
}

export interface HarvestRemixResult {
  html: string;
  ds: DesignSystem;
  /** The new section index order. */
  order: number[];
  sectionCount: number;
  distinct: boolean;
}

/** Rotate the non-anchor sections by one (keep nav first, footer last) → a structure-preserving
 *  re-arrangement of the page's OWN sections. */
function rotatedSectionOrder(sections: HarvestedSection[]): number[] {
  const isAnchorTop = (s: HarvestedSection): boolean => s.role === "nav";
  const isAnchorBottom = (s: HarvestedSection): boolean => s.role === "footer";
  const head = sections.filter(isAnchorTop);
  const foot = sections.filter(isAnchorBottom);
  const mid = sections.filter((s) => !isAnchorTop(s) && !isAnchorBottom(s));
  const rot = mid.length >= 2 ? [...mid.slice(1), mid[0]!] : mid;
  return [...head, ...rot, ...foot].map((s) => s.index);
}

/**
 * Deterministic layout remix that PRESERVES an agent design's own content: harvest its structure and
 * re-arrange its sections — vs remixLayoutHtml, which renders a fresh generic template of the identity.
 * Returns null when there's nothing to rearrange (<2 reorderable sections) so the caller can fall back.
 */
export function remixLayoutViaHarvest(
  html: string,
  ds: DesignSystem,
  opts: { sourceDesignId?: string } = {},
): HarvestRemixResult | null {
  const t = harvestTemplate(html, ds, {
    id: "remix",
    ...(opts.sourceDesignId ? { sourceDesignId: opts.sourceDesignId } : {}),
  });
  const order = rotatedSectionOrder(t.sections);
  const source = t.sections.map((s) => s.index);
  const distinct = order.length === source.length && order.some((v, i) => v !== source[i]);
  if (!distinct) return null;
  return {
    html: emitHarvested(t, ds, { sectionOrder: order }),
    ds,
    order,
    sectionCount: t.sections.length,
    distinct,
  };
}

/**
 * Deterministically remix `ds`'s layout: advance from its current variant to the next one whose
 * RENDERED surface actually differs (skipping variants the engine renders identically — e.g. the UI
 * engine ignores a density-only delta), so a remix always visibly moves when the family allows it.
 * Pure — the caller persists the returned html + ds.
 */
export function remixLayoutHtml(
  ds: DesignSystem,
  prompt: string,
  opts: { productType?: string } = {},
): RemixLayoutResult {
  const stance = layoutStanceOf(ds);
  const variants = LAYOUT_BY_STANCE[stance].variants;
  const found = variants.findIndex((v) => v.id === ds.layout?.variantId);
  const currentIdx = found < 0 ? 0 : found;
  const isUi = detectUiIntent(prompt, opts.productType);

  const renderAt = (index: number): { structure: ReturnType<typeof resolveLayoutStructure>; nextDs: DesignSystem; html: string } => {
    const structure = resolveLayoutStructure(stance, index);
    const nextDs: DesignSystem = { ...ds, layout: structure };
    const raw = isUi
      ? renderUIPage(nextDs, { prompt, structure, shellVariant: index }).html
      : renderTemplatePage(nextDs, stance, { prompt, templateVariant: index }).html;
    return { structure, nextDs, html: finalizeDesignHtml(raw, nextDs) };
  };

  const baseline = renderAt(currentIdx).html;
  let chosen = renderAt(currentIdx + 1);
  let distinct = chosen.html !== baseline;
  for (let k = 2; k <= variants.length && !distinct; k++) {
    const cand = renderAt(currentIdx + k);
    if (cand.html !== baseline) {
      chosen = cand;
      distinct = true;
    }
  }

  return {
    html: chosen.html,
    ds: chosen.nextDs,
    stance,
    variantId: chosen.structure.variantId!,
    ...(ds.layout?.variantId ? { fromVariantId: ds.layout.variantId } : {}),
    surface: isUi ? "ui" : "page",
    distinct,
  };
}
