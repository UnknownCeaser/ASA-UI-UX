/**
 * Image → ASCII art (ASA V5) — bakes a subject photo into a palette-quantized ASCII-art <pre> using the
 * REAL upgraded ascii-video engine (vendored in ./ascii-engine). This is the ASCII engine's integration
 * into ASA: the composer sources a subject image, we decode it headlessly (@napi-rs/canvas), run the
 * engine (sample → optional Sobel edges → a pluggable GlyphSelector), and emit self-contained, EDITABLE
 * ASCII text — glyphs coloured by nearest design-token so the art reads in the identity's own palette.
 *
 * Static by design (a still image): the engine's temporal/tracking are video features and stay unused
 * here, as are its raster-canvas finishes (PostFX / brick-offset) — those warp/bloom PIXELS, but this
 * path emits editable <pre> TEXT, so they don't apply. Selectors exercised: the engine's full glyph set —
 * luminance (classic), edge (oriented strokes), dog (line-art), dither/halftone (ordered screens),
 * contour (iso-luminance lines), crosshatch (pen-engraving). Colour: 'source' keeps the image's OWN
 * per-cell colours (a full-colour illustration — the scene reads as itself); 'quantize' (nearest design
 * token) / 'gradient' (sweep across the tokens) instead lock the art into the identity palette.
 */
import { type CharsetName } from "./ascii-engine/charsets.js";
import { type GlyphSelectorName } from "./ascii-engine/glyph.js";
import { PALETTE_NAMES, type PaletteName } from "./ascii-engine/colors.js";
import { type Aspect } from "./artifact-size.js";
import { type RasterFormat } from "../assets/rasterize.js";
export { PALETTE_NAMES };
export type { PaletteName };
/** Every glyph strategy the upgraded engine exposes: classic luminance, oriented edge strokes, DoG
 *  line-art, ordered dither/halftone screens, topographic contours, and coarse-stripe crosshatch. */
export type AsciiArtSelector = GlyphSelectorName;
/** How glyphs are COLOURED (orthogonal to the glyph strategy). 'source' keeps the source image's OWN
 *  per-cell colours (a full-colour illustration — bypasses the identity palette so a colourful scene reads
 *  as itself); 'quantize'/'gradient' stay inside the identity palette; 'pointillism'/'neon'/'palette' are
 *  the engine's own colourings (the agent's call). */
export type AsciiArtColor = "source" | "quantize" | "gradient" | "pointillism" | "neon" | "palette";
/** Geometric cell painter — an alternative to the glyph <pre>. When set, the subject is rendered as a
 *  vector SCREEN (editable inline SVG) instead of coloured text, reusing the SAME sampling + palette
 *  colouring: 'circle' = a variable-radius halftone dot screen · 'line' = a rotated line-screen whose
 *  weight tracks tone · 'square' = a colour mosaic / pixelate. Absent = the classic ASCII-text <pre>. */
export type AsciiCellShape = "circle" | "line" | "square";
export interface AsciiArtOptions {
    /** Unique id (scopes the <pre>). */
    id: string;
    /** Character columns (rows derived from the image aspect). Default 100, clamped [24, 200]. Drives scale. */
    cols?: number;
    /** Target aspect. When set the source image is CENTER-CROPPED to it before sampling (no stretch), so
     *  the ASCII grid comes out at that shape. Omit → the source photo's own aspect. */
    aspect?: Aspect;
    /** Which glyph strategy. Default 'luminance'. */
    selector?: AsciiArtSelector;
    /** How glyphs are coloured. 'source' = the source image's OWN per-cell colours (full-colour illustration;
     *  bypasses the identity palette so a scene/subject keeps its true colours). Token-coherent: 'quantize'
     *  (nearest design token, default) · 'gradient' (smooth sweep across the tokens). Engine modes (not
     *  restricted to the identity — the agent's call): 'pointillism' (pure-hue dabs) · 'neon' (vivid RGB snap)
     *  · 'palette' (a named retro ramp, see palette). */
    color?: AsciiArtColor;
    /** Retro palette for color:'palette' (gameboy/amber/sepia/ice/heatmap/…). Ignored for other modes.
     *  Named to avoid colliding with `palette` above (which is the DESIGN-TOKEN hexes for quantize/gradient). */
    retroPalette?: PaletteName;
    /** Saturation multiplier for color:'source' only (luminance-preserving; 1 = untouched, >1 = more vivid,
     *  black/grey stay put). A full-colour scene photo often reads muted as an ASCII background, so source
     *  mode lifts saturation by default so the vista POPS. Ignored for every other colour mode. Default 1.35. */
    sourceSaturation?: number;
    /** Geometric cell painter (shapes.ts parity): render an editable SVG SCREEN — 'circle' halftone dots /
     *  'line' line-screen / 'square' mosaic — instead of the glyph <pre>. Overrides `selector` (glyph). */
    cellShape?: AsciiCellShape;
    /** Stagger alternate rows a half-cell right (masonry brick offset). Default false. */
    brick?: boolean;
    /** Contour selector: luminance bands to slice into (more = tighter iso-lines). Default 7. */
    contourBands?: number;
    /** Brightness ramp for luminance/edge fallback. Default 'standard'. */
    ramp?: CharsetName;
    /** Invert the ramp (light-on-dark sources). Default false. */
    invert?: boolean;
    /** Design-token hexes the art is quantized to (glyph colours). e.g. [accent, fg, muted, surface]. */
    palette: string[];
    /** Page background behind the <pre> (usually the bg token). */
    background: string;
    /** Render with a TRANSPARENT <pre> background so the glyphs composite over whatever's behind them on
     *  the page (a hero, a gradient) instead of sitting in a solid block. Default false (uses `background`). */
    transparent?: boolean;
    /** COVER mode — for a full-bleed BACKGROUND. The <pre> positions itself absolute/inset:0 and sizes its
     *  glyphs with max(vw,vh) so the scene FILLS the viewport in both axes (background-size:cover semantics),
     *  cropping the overflow — instead of the default width-driven size, which leaves a tall grid clipped to
     *  its top slice. Use when the ASCII is the page backdrop. Default false. */
    cover?: boolean;
    /** Accessible label. */
    label?: string;
    /** Selector knobs (else engine defaults 0.35 / 0.5 / 0.25). */
    edgeThreshold?: number;
    dogHi?: number;
    dogLo?: number;
    /** DELIVERY format. "editable" (default) → the live IR (coloured <pre>, inline SVG screen). "raster" →
     *  node-count-aware compilation: a fragment DENSER than RASTER_NODE_THRESHOLD (colour-run spans for the
     *  glyph path, marks for the geometric `cellShape` screens) compiles to a single WebP <img> (data: URI,
     *  self-contained); a lean fragment ships live anyway. Fail-safe: an encode failure falls back to the
     *  editable fragment. See assets/rasterize.ts + assets/asset-format.ts. */
    format?: "editable" | "raster";
    /** raster only: WebP quality 0..100 (default 82). */
    rasterQuality?: number;
    /** raster only: monospace pixel size the grid is baked at (default 14). Higher = sharper + heavier. */
    rasterFontSize?: number;
}
export interface AsciiArtResult {
    /** The embeddable fragment — the coloured <pre> (editable), a WebP <img> (raster), or the SVG screen. */
    fragment: string;
    /** The plain ASCII grid (glyphs, newline-joined) — for tests / debugging. */
    text: string;
    cols: number;
    rows: number;
    /** Present only when the glyph path was delivered as "raster": the compiled image bytes + its format, so
     *  a caller that wants a SIDECAR file (not the inline data URI) can write it. Absent for editable / SVG. */
    raster?: {
        buffer: Buffer;
        format: RasterFormat;
    };
}
/**
 * Render subject-image bytes to a palette-quantized ASCII-art fragment. Pure given the same bytes+opts.
 * Throws only if the image can't be decoded — callers degrade the vibe (never throw the page).
 */
export declare function renderAsciiArt(bytes: Buffer, opts: AsciiArtOptions): Promise<AsciiArtResult>;
//# sourceMappingURL=ascii-art.d.ts.map