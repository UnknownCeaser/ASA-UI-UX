import { type VNode } from "preact";
import type { DesignSystem } from "../design-system/types.js";
import type { AssetKind, AssetMask, AssetPresentation, DavinciBenchCapability, CompiledNode, CompiledPage, Diagnostic, V7AnimationPlayback, V7MediaLifecycle, V7MediaSemantics, V7ResponsiveImage } from "./contracts.js";
export interface RenderableDesignSystem {
    meta: Pick<DesignSystem["meta"], "archetypeId">;
    tokens: DesignSystem["tokens"];
    layout?: DesignSystem["layout"];
}
export interface RenderableV7Asset {
    id: string;
    kind: AssetKind;
    src: string;
    mimeType?: string;
    width?: number;
    height?: number;
    /** Absent only on migrated artifacts, where it is interpreted as ready. */
    lifecycle?: V7MediaLifecycle;
    /** Required for animation assets and forbidden for every other asset kind. */
    animation?: V7AnimationPlayback;
    /** Present only on decoded, re-encoded raster images. */
    image?: V7ResponsiveImage;
    /** Semantic choreography metadata; absent only on artifacts created before the media contract. */
    semantics?: V7MediaSemantics;
    /** Revision-owned crop/focal defaults. A PageDocument binding may explicitly override them. */
    presentation?: AssetPresentation;
    mask?: AssetMask;
    provenance?: {
        origin: "v6-bench" | "v7-local-creative" | "davinci-bench" | "v7-raster-ingest" | "pexels" | "lumen";
        sourceDigest: string;
        /** Upstream URL for externally sourced media (stock photography), kept for licensing audit. */
        sourceUrl?: string;
        legacySlot?: string;
        tool?: "sanji" | "picasso" | "scopper" | "ascii";
        legacyRenderedPath?: string;
        capability?: DavinciBenchCapability | "illustration" | "ascii-art" | "motion-graphic";
    };
}
type AssetMap = ReadonlyMap<string, RenderableV7Asset>;
/**
 * Confines a governed fragment's stylesheet to the element that renders it, so an approved
 * capability can never restyle the rest of the page. Brace-depth aware, so selectors nested inside
 * `@media`/`@supports`/`@container`/`@layer` are scoped too rather than silently escaping.
 */
export declare function scopeFragmentCss(css: string, scope: string): string;
/**
 * `enumerated` is the register's own answer to "do my lists carry an index?" — see registerEnumerates.
 * It defaults to OFF: a positional number is decoration unless the register's information model makes
 * order meaningful, and defaulting it on is how every page in the corpus acquired 3-17 of them.
 */
export declare function renderCompiledNodeVNode(node: CompiledNode, assets?: AssetMap, enumerated?: boolean): VNode<any>;
export declare function validateRenderableAssets(page: CompiledPage, assets: readonly RenderableV7Asset[]): Diagnostic[];
export declare function createPageVNode(page: CompiledPage, assets?: readonly RenderableV7Asset[], layout?: DesignSystem["layout"]): VNode<any>;
/** Prefer the strongest identity role on accent; fall back to an absolute when neither clears 4.5:1. */
export declare function onAccentColor(accent: string, bg: string, fg: string): string;
/**
 * The CSS font-family value diagram labels render in — they inherit `--asa-font-body`.
 *
 * Exported so the compiler's label audit can bound label widths with the face the page will
 * actually draw, instead of the widest face any identity might use. One derivation, so the audit
 * and the stylesheet cannot disagree about what "the body family" means.
 */
export declare function v7BodyFontFamily(ds: RenderableDesignSystem): string;
export declare function renderV7Css(ds: RenderableDesignSystem): string;
export interface RenderedV7Page {
    html: string;
    body: string;
    css: string;
}
export declare function renderCompiledPage(page: CompiledPage, ds: RenderableDesignSystem, assets?: readonly RenderableV7Asset[]): RenderedV7Page;
export {};
//# sourceMappingURL=renderer-preact.d.ts.map