/**
 * WebGL mirror hero (ASA V5, Lens Wave 3) — a kaleidoscopic, palette-native hero banner rendered by a
 * live fragment shader. The "wow" hero: a slowly-turning mirror-pattern in the identity's own colours.
 *
 * Self-contained fragment (mirrors the cinemagraph-fragment pattern): a <div> with a <canvas> + a tiny
 * IIFE keyed to a unique id, so multiple heroes coexist on one page. The palette (bg/accent/fg) is baked
 * into the shader as constants, so the hero IS the identity — no post-tint.
 *
 * Robustness ladder (the honest cross-browser contract):
 *   • WebGL present → the kaleidoscope shader animates (rAF, dpr-aware, resize-handled).
 *   • prefers-reduced-motion → the shader renders exactly ONE frame (no loop) — a still kaleidoscope.
 *   • No WebGL / context-loss / shader-compile failure → a CSS conic/radial palette gradient fallback
 *     layer shows through (the canvas stays transparent). The hero always reads as intentional.
 *
 * Exposes window.__asaMirror[id] = { webgl, frames, reduced } for testing/observability.
 */
export interface MirrorHeroOptions {
    /** Unique id (drives the canvas id + IIFE scoping). */
    id: string;
    /** Background hex (the base the kaleidoscope sits on + the vignette + the CSS fallback base). */
    bg?: string;
    /** Accent hex (the dominant kaleidoscope colour). */
    accent?: string;
    /** Foreground hex (the highlight glints). */
    fg?: string;
    /** Number of mirror segments in the kaleidoscope. Default 8 (clamped [4, 16]). */
    segments?: number;
    /** Display height in CSS px (width fills the container). Default 460. Ignored when `aspectCss` is set. */
    height?: number;
    /**
     * CSS `aspect-ratio` value (e.g. "16 / 9"). When set the band is width:100% with height derived from
     * the aspect (the shader canvas fills it via its ResizeObserver, so no distortion) — this is how the
     * tool honours a requested aspect. Omit → fixed `height`.
     */
    aspectCss?: string;
    /** Render with a TRANSPARENT background: the kaleidoscope's dark regions become see-through (alpha from
     *  the filament coverage) so it composites over page content, not a solid block. Default false. */
    transparent?: boolean;
    /** Accessible label. Defaults to "animated hero pattern". */
    label?: string;
}
/**
 * Build an EMBEDDABLE WebGL mirror-hero fragment. Pure: same inputs → same HTML. The kaleidoscope
 * shader bakes the palette; the CSS gradient fallback is also palette-native, so every path is on-brand.
 */
export declare function buildMirrorHeroFragment(opts: MirrorHeroOptions): string;
//# sourceMappingURL=mirror-hero.d.ts.map