/**
 * Lens (ASA V5, Phase 7) — a cross-cutting optical post-effect expressed as deterministic SVG
 * filters. Two consumers share ONE set of filter builders:
 *
 *   1. ASSET SCOPE (the original) — `applyLens(svg, preset)` wraps ONE SVG document's content in a
 *      filtered <g>. No-key, no-GPU, embeds with the SVG. Used by the workbench asset-lens endpoint.
 *
 *   2. PAGE SCOPE (W0+W1) — `buildPageFilterRegistry()` emits a single hidden <defs> block of NAMED
 *      filters plus the CSS that maps `.asa-fx-<name>` classes to `filter: url(#id)`, so the composer
 *      agent can apply an effect to ANY container by adding a class. Effects TINT from the page's
 *      `--asa-*` design-token CSS vars (accent / bg), never hardcoded hex, so a Tier-1 re-theme flows
 *      through them for free.
 *
 * (Scopper's regl Lens is the live/interactive optics primitive; this is the bake-into-SVG/CSS
 * sibling for static pages + brand assets — the same magnify/refract/chroma family, expressed as
 * SVG filter ops.)
 */
export type LensPreset = "chroma" | "bloom" | "halo";
export declare const LENS_PRESETS: LensPreset[];
export declare function isLensPreset(s: unknown): s is LensPreset;
/**
 * Apply a lens to an SVG string: inject the filter into <defs> and wrap the asset's content in a
 * filtered group. Pure. Returns the SVG unchanged if it isn't a parseable <svg>…</svg> document.
 */
export declare function applyLens(svg: string, preset: LensPreset): string;
/** Every named page effect. Superset of the asset LensPresets plus the page-only texture effects. */
export type PageEffect = "grain" | "vignette" | "chroma" | "halo" | "glass";
export declare const PAGE_EFFECTS: PageEffect[];
/** Effects that are safe over body copy + whole sections (texture/darkening, letterforms intact). */
export declare const PAGE_SAFE_EFFECTS: PageEffect[];
/** Effects that distort letterforms/edges — media + large display type ONLY, never body copy. */
export declare const MEDIA_ONLY_EFFECTS: PageEffect[];
/** Effects that animate (and therefore MUST carry a prefers-reduced-motion static fallback). */
export declare const ANIMATED_EFFECTS: PageEffect[];
export declare function isPageEffect(s: unknown): s is PageEffect;
/** The stable filter id for a page effect (referenced by CSS `filter: url(#id)`). */
export declare function pageFilterId(effect: PageEffect): string;
/** The class the agent adds to a container to apply a page effect. */
export declare function pageFilterClass(effect: PageEffect): string;
export interface PageFilterRegistry {
    /** The named effects included in this registry (in request order, de-duplicated). */
    effects: PageEffect[];
    /** A hidden inline <svg> containing a <defs> of every requested filter. Inject into <head>/<body>. */
    defs: string;
    /** The CSS that binds each `.asa-fx-<name>` class to `filter: url(#id)`, incl. reduced-motion. */
    css: string;
}
/**
 * Build a page-scope filter registry from a set of requested effects. Returns the hidden <defs>
 * block + the class-binding CSS (with reduced-motion fallbacks for animated effects). Pure and
 * deterministic. Requesting NO effects returns empty strings so an effect-free page is byte-lean.
 *
 * @param effects  the page effects to include (unknown strings are ignored; order preserved, deduped)
 */
export declare function buildPageFilterRegistry(effects: readonly PageEffect[]): PageFilterRegistry;
//# sourceMappingURL=lens.d.ts.map