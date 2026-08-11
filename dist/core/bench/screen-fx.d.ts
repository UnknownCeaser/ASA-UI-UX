/**
 * Screen FX (ASA V5) — the ascii-video PostFX pass-stack, as an ASA design-agent tool.
 *
 * The bench's Tier-B finish (bloom / chromatic aberration / vignette / CRT scanlines / film grain /
 * gradient grade) is a declarative, JSON-serializable `PostChain` of typed passes (ascii-engine/postfx).
 * Those passes composite onto a Canvas-2D, so — exactly like generate_cinemagraph / add_mirror_hero — a
 * screen-fx becomes a self-contained <canvas> fragment: it loads a hero image, draws it, and runs the
 * chain in the browser via an EMBEDDED runtime that mirrors postfx.ts's apply logic pass-for-pass.
 *
 * The SPEC is the editable artifact (the chain is emitted as JSON in the fragment); the raster is just its
 * render target — the same thesis postfx.ts holds. Robustness ladder: canvas 2D present → the chain runs
 * (grain animates via rAF); prefers-reduced-motion → ONE static pass; image/context failure → the plain
 * <img> shows through (the hero always reads).
 *
 * NOTE: barrel/CRT-curvature warp is intentionally absent — it needs a per-pixel mesh remap (WebGL) and
 * was never built in the bench. "CRT" here is scanlines + chroma + vignette (+ bloom), not screen curvature.
 */
import { type PostChain } from "./ascii-engine/postfx.js";
export type ScreenFxPreset = "crt" | "bloom" | "film" | "vhs" | "dreamy" | "grade";
/** Well-tuned pass-stacks per preset (each a real PostChain; the agent picks by name). */
export declare const SCREEN_FX_PRESETS: Record<ScreenFxPreset, PostChain>;
export declare const SCREEN_FX_PRESET_NAMES: ScreenFxPreset[];
/** Scale a chain's strength-ish params by `k` (an intensity dial), leaving geometry (radius/offset/period)
 *  alone, then re-clamp to the declared ranges. k=1 is the preset as authored. */
export declare function scaleChain(chain: PostChain, k: number): PostChain;
export interface ScreenFxOptions {
    /** Unique id (drives the element id + IIFE scoping + the observability key). */
    id: string;
    /** Browser-loadable image URL (http(s) or data:) the effect post-processes. */
    imageUrl: string;
    /** The pass-stack to apply (already scaled/normalized). */
    chain: PostChain;
    /** Display height in CSS px (width fills the container). Default 460. Ignored when aspectCss is set. */
    height?: number;
    /** CSS aspect-ratio value (e.g. "16 / 9"); width:100% with height from the aspect. Omit → fixed height. */
    aspectCss?: string;
    /** Background token shown behind the canvas (and while the image loads). Default #0a0a0a. */
    bg?: string;
    /** Accessible label. */
    label?: string;
}
/**
 * Build an EMBEDDABLE screen-fx fragment. Pure: same inputs → same HTML. The chain is emitted as JSON
 * (the editable spec); an inline runtime draws the image cover-fit and applies the passes each frame.
 */
export declare function buildScreenFxFragment(opts: ScreenFxOptions): string;
//# sourceMappingURL=screen-fx.d.ts.map