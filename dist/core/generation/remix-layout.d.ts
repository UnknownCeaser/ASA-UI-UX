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
export interface HarvestRemixResult {
    html: string;
    ds: DesignSystem;
    /** The new section index order. */
    order: number[];
    sectionCount: number;
    distinct: boolean;
}
/**
 * Deterministic layout remix that PRESERVES an agent design's own content: harvest its structure and
 * re-arrange its sections — vs remixLayoutHtml, which renders a fresh generic template of the identity.
 * Returns null when there's nothing to rearrange (<2 reorderable sections) so the caller can fall back.
 */
export declare function remixLayoutViaHarvest(html: string, ds: DesignSystem, opts?: {
    sourceDesignId?: string;
}): HarvestRemixResult | null;
/**
 * Deterministically remix `ds`'s layout: advance from its current variant to the next one whose
 * RENDERED surface actually differs (skipping variants the engine renders identically — e.g. the UI
 * engine ignores a density-only delta), so a remix always visibly moves when the family allows it.
 * Pure — the caller persists the returned html + ds.
 */
export declare function remixLayoutHtml(ds: DesignSystem, prompt: string, opts?: {
    productType?: string;
}): RemixLayoutResult;
//# sourceMappingURL=remix-layout.d.ts.map