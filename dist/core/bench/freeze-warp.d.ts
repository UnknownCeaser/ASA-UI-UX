/**
 * Freeze-warp transition (ASA V5, Lens Wave 3) — a one-shot cinematic warp-in reveal.
 *
 * The honest cross-browser bound (from the roadmap): a LIVE, interactive, selectable full-page fisheye
 * is NOT achievable cross-browser. The fisheye survives only as a ONE-SHOT transition — so this is it:
 * a container settles into place on load with a lens-warp reveal, then the warp is removed entirely (the
 * settled page pays zero filter cost and is fully interactive).
 *
 * Robustness ladder (why this ships where a feImage radial map would not — that shipped invisible in
 * Chromium, the vignette lesson):
 *   • ALWAYS (100% cross-browser): a CSS transform `scale()`-from-centre + opacity settle. This radial
 *     zoom IS the "lens" character and carries the effect everywhere on its own.
 *   • ENHANCEMENT (Chromium/Firefox): a feTurbulence→feDisplacementMap ripple (the SAME primitives as the
 *     verified liquid-glass effect) whose displacement `scale` is JS-ramped peak→0, adding an organic
 *     warp on top of the zoom. If the filter no-ops anywhere, the CSS settle still delivers the reveal.
 *   • prefers-reduced-motion → the target is shown instantly (no zoom, no ripple, no filter).
 *
 * The agent opts a container in by adding class="asa-warp-in" (typically the hero or <main>). Injected
 * into the skeleton like the filter registry / craft pack: { defs, css, js }, all opt-in + byte-lean.
 */
export interface FreezeWarp {
    /** Hidden inline <svg><defs> holding the ripple filter. Empty when disabled. */
    defs: string;
    /** The .asa-warp-in from/to state + settle transition + reduced-motion guard. Empty when disabled. */
    css: string;
    /** The one-shot warp-in IIFE (ramps the ripple, toggles the settle, then clears the filter). */
    js: string;
}
/**
 * Build the freeze-warp transition module. `enabled=false` (default) → all-empty (a page that doesn't
 * want it is byte-identical to baseline). Pure + deterministic.
 *
 * @param enabled  wire the transition into the page.
 */
export declare function buildFreezeWarp(enabled: boolean): FreezeWarp;
//# sourceMappingURL=freeze-warp.d.ts.map