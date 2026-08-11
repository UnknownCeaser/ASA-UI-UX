/**
 * Interactive lens fragment (ASA V5, Lens Track B — the "bounded interactive lens").
 *
 * The page-filter registry (lens.ts, Track A) bakes STATIC optical post-FX into the page. This is the
 * INTERACTIVE sibling: a cursor-following circular loupe that magnifies the art beneath it — the
 * premium, tactile "thousand-dollar" interaction (think Awwwards product zoom / editorial hero loupe).
 *
 * Honest cross-browser bound (from the roadmap): a LIVE full-page fisheye of the real DOM is NOT
 * achievable cross-browser (Safari taints foreignObject; backdrop-filter can't geometrically displace
 * arbitrary DOM). So Track B is scoped to a BOUNDED IMAGE: a magnifier over a hero still. That is a
 * genuine optical zoom (a second, zoomed copy of the image painted inside the glass) — robust in every
 * browser, no GPU, no key, no canvas. The glass rim tints from the identity's accent token.
 *
 * The fragment mirrors the cinemagraph-fragment pattern: a self-contained <figure> + a tiny IIFE keyed
 * to a unique id, so multiple lenses coexist on one page with no global collisions.
 *
 * A11y + input safety:
 *   - The loupe activates ONLY for fine pointers with hover (matchMedia '(hover: hover) and
 *     (pointer: fine)') — on touch/coarse pointers it never shows, so it never hijacks scrolling; the
 *     base image simply displays normally.
 *   - The base <img> carries alt text; the glass is aria-hidden (pure decoration).
 *   - The follow is instantaneous (no autonomous motion); only the opacity fade-in is a transition, and
 *     it is dropped under prefers-reduced-motion.
 */
export interface LensFragmentOptions {
    /** Unique id (drives the element id + IIFE scoping) so multiple lenses coexist on one page. */
    id: string;
    /** Accent hex for the glass rim (from the identity's --asa-color-accent token). Default a neutral. */
    accent?: string;
    /** Magnification factor of the loupe. Default 2.4 (clamped to [1.4, 4]). */
    zoom?: number;
    /** Loupe diameter in CSS px. Default 190 (clamped to [90, 340]). */
    diameter?: number;
    /**
     * CSS `aspect-ratio` (e.g. "16 / 9"). When set the figure is width:100% at that aspect and the base
     * image is object-fit:cover; the loupe magnify math is cover-aware, so the zoom stays exact. Omit →
     * the image's natural aspect (width:100%, height:auto).
     */
    aspectCss?: string;
    /** Accessible alt text for the base image. Defaults to "interactive lens". */
    label?: string;
}
/**
 * Build an EMBEDDABLE interactive magnifier-lens fragment over `imageUrl` (a browser-loadable URL — a
 * provider https URL or a data URI). Pure: same inputs → same HTML. The loupe paints a zoomed copy of
 * the SAME image, positioned so the point under the cursor sits at the loupe's centre.
 */
export declare function buildLensFragment(imageUrl: string, opts: LensFragmentOptions): string;
export interface LensPatternColors {
    bg: string;
    accent: string;
    fg: string;
}
/**
 * A deterministic, magnifiable SVG pattern (dot-grid + rings) in the identity's palette, as a
 * `data:image/svg+xml,` URI. Pure. Colours are the token hexes (no hardcoded palette).
 */
export declare function tokenLensPatternDataUri(colors: LensPatternColors): string;
//# sourceMappingURL=lens-fragment.d.ts.map