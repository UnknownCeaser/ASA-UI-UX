/**
 * Encode animation frames to an animated GIF — Phase 2 of "compile ASCII assets to media" (motion → a
 * portable, no-JS .gif).
 *
 * GIF's win here is PORTABILITY, not always bytes: a short ASCII motion is often smaller as its inline <pre>
 * JS cycler, a long/dense one smaller as a GIF — so a caller treats GIF as a deliverable ARTIFACT (og:image,
 * email, any non-JS context), not a guaranteed weight cut (same honest framing as the still rasterizer; see
 * asset-format.ts). Two entry points: encodeTextFramesToGif (single-colour ASCII-motion text frames,
 * transparent by default so it composites over content like the <pre>) and the low-level
 * encodeRgbaFramesToGif (any RGBA frame source — e.g. decoded cinemagraph PNGs). Both quantize ONE shared
 * palette across the loop so the colour table is stable frame-to-frame.
 */
export interface RgbaFrame {
    data: Uint8Array | Uint8ClampedArray;
    width: number;
    height: number;
}
export interface GifEncodeOptions {
    /** Frames per second (loop speed). Default 12; clamped [1, 50]. */
    fps?: number;
    /** Max colours in the shared palette. Default 64; clamped [2, 256]. */
    maxColors?: number;
    /** Transparent GIF (alpha kept as a transparent index) — for motion that composites over content. */
    transparent?: boolean;
}
export interface GifResult {
    buffer: Buffer;
    width: number;
    height: number;
    frames: number;
}
/**
 * Encode RGBA frames (all the same dimensions) to an animated GIF with one shared palette. Throws on an
 * empty frame list; the caller is expected to fall back to its editable fragment.
 */
export declare function encodeRgbaFramesToGif(frames: RgbaFrame[], opts?: GifEncodeOptions): GifResult;
export interface TextGifOptions extends GifEncodeOptions {
    /** Glyph colour. */
    fg: string;
    /** Ground colour when NOT transparent (ignored for transparent GIFs). */
    background?: string;
    /** Monospace pixel size. Default 24. */
    fontSize?: number;
    /** Monospace family (must resolve — throws otherwise, so the caller falls back to the <pre> cycler). */
    fontFamily?: string;
}
/**
 * Render single-colour ASCII-motion text frames to an animated GIF (transparent by default, matching the
 * <pre> which composites over content). The canvas is fixed to the animation's MAX extent so frames don't
 * jump as the text grows/shrinks (e.g. a typewriter reveal). Throws (via measureMonoCell) if no monospace
 * font resolves, so the caller drops to the <pre> cycler rather than shipping a misaligned GIF.
 */
export declare function encodeTextFramesToGif(frames: string[], opts: TextGifOptions): GifResult;
/** A data: URI for direct <img src> embedding — self-contained, so a throwaway page needs no sidecar. */
export declare function gifDataUri(res: Pick<GifResult, "buffer">): string;
//# sourceMappingURL=encode-gif.d.ts.map