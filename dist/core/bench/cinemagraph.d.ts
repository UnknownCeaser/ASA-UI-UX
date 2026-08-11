/**
 * Self-contained embeddable cinemagraph widget (ASA V5, Phase 6 — the engineering lift).
 *
 * Scopper renders a seamless loop to a frame sequence headlessly (CPU, no GPU, no key), but ships no
 * SELF-CONTAINED player — its runtime is a 36KB regl module. Inlining a WebGL runtime is fragile; the
 * robust embed is to BAKE the (already GPU-free) frames into one HTML file: each frame as a data URI,
 * plus a tiny vanilla-JS <canvas> loop. Zero external refs, works offline, drops into any page —
 * exactly the poster-now / render-later shape ASA's Remotion primitive uses, but for motion heroes.
 *
 * Reduced motion: holds the poster frame (no animation) under prefers-reduced-motion.
 */
export interface CinemagraphOptions {
    /** Frames per second of the loop (from the MotionSpec; default 30). */
    fps?: number;
    /** Render width/height in CSS px (the canvas backing store uses the frame's natural size). */
    width: number;
    height: number;
    /** Background behind the canvas (e.g. the design system's bg) — shown before the first frame loads. */
    background?: string;
    /**
     * Brand accent hex — overlaid (blend) at 22% on each frame. FALLBACK ONLY: this is the demo-scene
     * tint, used when the generic showcase motion must borrow the identity's colour post-render. When the
     * frames come from a palette-baked MotionDocument (toScopperSpec: colorGrade + lens read the palette
     * NATIVELY in-shader), omit `tint` — the identity is already in the pixels, no overlay needed.
     */
    tint?: string;
    /** Accessible label for the widget. */
    label?: string;
    /** Poster frame index (the still shown first / under reduced-motion). Defaults to the middle frame. */
    posterIndex?: number;
}
/**
 * Build a standalone HTML document that plays the frame sequence as a seamless looping cinemagraph.
 * Pure: same frames + opts → same HTML. `frames` are PNG byte buffers (Scopper's frame_*.png).
 */
export declare function buildCinemagraphHtml(frames: Uint8Array[], opts: CinemagraphOptions): string;
export interface CinemagraphFragmentOptions {
    fps?: number;
    width: number;
    height: number;
    /** Unique id (drives the canvas id + scoping) so multiple fragments can coexist on one page. */
    id: string;
    /** CSS `aspect-ratio` (e.g. "16 / 9"). When set the canvas is width:100% at that aspect with
     *  object-fit:cover (the square-rendered frames crop cleanly, no distortion). Omit → intrinsic size. */
    aspectCss?: string;
    /**
     * Brand accent hex — overlaid (blend) at 22% on each frame. FALLBACK ONLY: this is the demo-scene
     * tint, used when the generic showcase motion must borrow the identity's colour post-render. When the
     * frames come from a palette-baked MotionDocument (toScopperSpec: colorGrade + lens read the palette
     * NATIVELY in-shader), omit `tint` — the identity is already in the pixels, no overlay needed.
     */
    tint?: string;
}
/**
 * An EMBEDDABLE cinemagraph fragment (not a standalone doc): a <div> with a canvas + an IIFE-scoped
 * player keyed to a unique id. Multiple fragments coexist on one page with no global collisions — for
 * inlining a Scopper hero directly into a composed vibe.
 */
export declare function buildCinemagraphFragment(frames: Uint8Array[], opts: CinemagraphFragmentOptions): string;
export interface VideoCinemagraphFragmentOptions {
    /** Unique id (drives the element id + scoping) so multiple fragments can coexist on one page. */
    id: string;
    /** Optional poster/first-frame image URL — shown before playback + held under reduced-motion. */
    poster?: string;
    /** Accessible label for the widget. Defaults to "cinemagraph". */
    label?: string;
    /** Display height in CSS px (width fills its container). Defaults to a hero-height 480. Ignored when
     *  `aspectCss` is set. */
    height?: number;
    /** CSS `aspect-ratio` (e.g. "16 / 9"). When set the video is width:100% at that aspect with
     *  object-fit:cover — how the tool honours a requested aspect (Wan also generates at that aspect). */
    aspectCss?: string;
    /** Background behind the video (shown before the first frame paints). */
    background?: string;
}
/**
 * An EMBEDDABLE video cinemagraph fragment (the genmedia path): a self-contained
 * <video autoplay muted loop playsinline> hero keyed to a unique id, sourcing a REMOTE video URL (e.g.
 * a fal / Wan 2.2 image-to-video result). Unlike buildCinemagraphFragment (baked PNG frames + a canvas
 * player) this references the video by URL — the genmedia clip is too heavy to inline as base64.
 *
 * Reduced-motion: autoplay/loop are applied by a tiny IIFE ONLY when
 * matchMedia('(prefers-reduced-motion: reduce)') does NOT match; otherwise the poster/first frame is
 * shown and the video never autoplays. object-fit: cover so it fills the hero box cleanly.
 */
export declare function buildVideoCinemagraphFragment(videoUrl: string, opts: VideoCinemagraphFragmentOptions): string;
//# sourceMappingURL=cinemagraph.d.ts.map