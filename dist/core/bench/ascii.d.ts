/**
 * ASCII motion (ASA V5, Phase 7) — terminal / glitch text animation, baked into a self-contained,
 * embeddable widget.
 *
 * The ascii-video project is a browser-only Vite app (no CLI / headless render), so unlike svg-agent
 * and scopper it can't be a subprocess transport. ASCII motion is just TEXT, though — fully generable
 * deterministically (no key, no GPU) and the most trivially embeddable asset of all: inline the text
 * frames + a tiny <pre> cycler. No images, no base64 bloat.
 */
export type AsciiEffect = "typewriter" | "glitch";
export interface AsciiMotionOptions {
    effect: AsciiEffect;
    /** Total frames in the loop. Default 48. */
    frames?: number;
    /** Deterministic seed (so the same text+effect always yields the same animation). Default 1. */
    seed?: number;
}
/** Generate ASCII motion frames for a line of text. Each frame is a string (one line here). */
export declare function generateAsciiMotion(text: string, opts: AsciiMotionOptions): string[];
export interface AsciiWidgetOptions {
    fps?: number;
    /** Text colour (e.g. the design system's accent or fg). */
    fg?: string;
    /** Background. */
    bg?: string;
    /** Monospace font stack. */
    fontFamily?: string;
    label?: string;
}
/** Build a standalone HTML document that plays the ASCII frames in a <pre>. Pure. */
export declare function buildAsciiMotionHtml(frames: string[], opts?: AsciiWidgetOptions): string;
export interface AsciiFragmentOptions {
    fps?: number;
    fg?: string;
    fontFamily?: string;
    /** Unique id (drives the element id + scoping) so multiple fragments coexist on one page. */
    id: string;
    /** Max font size (px) for the responsive clamp — the scale knob. Default 40. */
    fontMax?: number;
}
/**
 * An EMBEDDABLE ascii-motion fragment (not a standalone doc): a <pre> + an IIFE-scoped cycler keyed to
 * a unique id, for inlining ascii motion directly into a composed vibe. Inherits the page background.
 */
export declare function buildAsciiMotionFragment(frames: string[], opts: AsciiFragmentOptions): string;
//# sourceMappingURL=ascii.d.ts.map