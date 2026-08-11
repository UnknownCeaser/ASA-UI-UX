/**
 * Rasterize a glyph grid to a still image — the reusable core of "compile ASCII assets to media".
 *
 * A dense ASCII asset is thousands of coloured <span>s (a full-bleed backdrop is ~7k DOM nodes and hundreds
 * of KB of markup). For DELIVERY that is pure weight: the page paints every glyph on every frame. This
 * module bakes the same grid the engine already computed into one WebP/PNG — a single GPU-composited <img>
 * (the backdrop proof: 250KB / 7404 spans → 76KB WebP). The EDITABLE <pre> stays the workbench's IR; the
 * raster is the shipped artifact. It is deliberately format-agnostic (glyph grid in, image bytes out) so a
 * future frame encoder (Phase 2, motion → WebM/GIF) can reuse the same per-frame draw.
 */
export type RasterFormat = "webp" | "png";
/** One rasterizable cell: the glyph to paint and its CSS colour. "transparent"/" "/"" ⇒ nothing drawn. */
export interface GlyphCell {
    glyph: string;
    color: string;
}
export interface RasterizeGlyphOptions {
    /** Ground painted behind the glyphs (a CSS colour). Ignored when `transparent`. */
    background: string;
    /** Transparent ground — glyphs composite over whatever sits behind the <img> (WebP carries the alpha). */
    transparent?: boolean;
    /** Monospace pixel size. cellH = fontSize (line-height 1); cellW is MEASURED from the font. Default 14. */
    fontSize?: number;
    /** Monospace family (a CSS font stack). Must resolve in @napi-rs/canvas; a missing font falls back. */
    fontFamily?: string;
    /** "webp" (default, alpha-capable, smallest) or "png". */
    format?: RasterFormat;
    /** WebP quality 0..100 (ignored for png). Default 82. */
    quality?: number;
    /** Supersample factor for crisper glyphs when the <img> is scaled up. Each step ≈ squares the byte size
     *  (a full-colour grid does not compress), so default 1; bump to 2 only for a crisp EXPORT still. */
    scale?: number;
    /** Masonry brick offset — stagger alternate rows a half-cell right (matches the <pre> `brick` option). */
    brick?: boolean;
}
export interface RasterResult {
    buffer: Buffer;
    format: RasterFormat;
    /** CSS pixel size (pre-supersample) — the <img>'s natural box. */
    width: number;
    height: number;
}
/** Monospace fallback chain; the first family @napi-rs/canvas can resolve wins. */
export declare const MONO_STACK = "Menlo, 'DejaVu Sans Mono', 'Courier New', monospace";
/**
 * Measure a monospace cell (cellW = the shared glyph advance, cellH = fontSize at line-height 1), THROWING
 * if the host resolved a PROPORTIONAL face. Monospace is fixed-advance by definition, so a real mono font
 * measures "M" == "i"; a proportional substitute (the named mono families all absent) differs, and no fixed
 * cell pitch can align it. Throwing lets the caller's fail-safe drop to the editable <pre> / <pre> cycler
 * rather than ship a silently-misaligned raster (the encoder itself never complains). Menlo@14 ≈ 8.43px.
 * Shared by the still rasterizer and the GIF frame renderer so both get the same guarantee.
 */
export declare function measureMonoCell(fontFamily: string, fontSize: number): {
    cellW: number;
    cellH: number;
};
/**
 * Draw a glyph grid to a WebP/PNG buffer. Deterministic given the same cells + font.
 *
 * THROWS (via measureMonoCell) when the resolved font is not monospace, so the caller's fail-safe falls back
 * to the editable <pre> rather than shipping a misaligned image. Empty/ragged input is fine (≥1×1 image).
 * Out-of-range quality is clamped, not thrown.
 */
export declare function rasterizeGlyphGrid(cells: GlyphCell[][], opts: RasterizeGlyphOptions): RasterResult;
/** A `data:` URI for direct <img src> embedding — self-contained, so a throwaway vibe page needs no sidecar. */
export declare function rasterDataUri(res: Pick<RasterResult, "buffer" | "format">): string;
/** One mark of a geometric ascii SCREEN in unit-cell space — the shared IR the ascii engine emits its
 *  SVG from and this rasterizer paints from, so the two deliveries can never drift geometrically. */
export type ShapeMark = {
    kind: "rect";
    x: number;
    y: number;
    w: number;
    h: number;
    color: string;
} | {
    kind: "circle";
    cx: number;
    cy: number;
    r: number;
    color: string;
}
/** A 45°-rotated line-screen band centred on (cx, cy): `len` long, `weight` thick. */
 | {
    kind: "band";
    cx: number;
    cy: number;
    len: number;
    weight: number;
    color: string;
};
export interface RasterizeShapeOptions {
    cols: number;
    rows: number;
    /** Ground painted behind the marks (a CSS colour). Ignored when `transparent`. */
    background: string;
    transparent?: boolean;
    /** Pixels per unit cell. Default: sized so the image lands near 1600px wide, clamped [4, 12]. */
    cellPx?: number;
    format?: RasterFormat;
    /** WebP quality 0..100 (ignored for png). Default 82. */
    quality?: number;
}
/** Paint geometric screen marks to a WebP/PNG buffer — the raster twin of the ascii engine's SVG screens.
 *  Deterministic given the same marks; never throws on empty input (≥1×1 image). */
export declare function rasterizeShapeMarks(marks: readonly ShapeMark[], opts: RasterizeShapeOptions): RasterResult;
//# sourceMappingURL=rasterize.d.ts.map