import type { CellData, Grid, RenderConfig } from './types.js';
/** Everything a selector may need beyond the cell itself. */
export interface GlyphContext {
    ramp: string;
    invert: boolean;
    config: RenderConfig;
    grid: Grid;
    row: number;
    col: number;
}
/** A strategy that maps one cell (+ its context) to a single glyph. */
export interface GlyphSelector {
    readonly name: string;
    select(cell: CellData, ctx: GlyphContext): string;
}
/**
 * DEFAULT selector. Delegates to the untouched mapper.ts fn, so it is provably
 * identical to the pre-refactor line-52 call. AsciiEngine uses this when no
 * glyphSelector option is passed.
 */
export declare const luminanceSelector: GlyphSelector;
/**
 * Oriented-stroke selector. High-edge cells become one of '-/|\\' chosen by the
 * cell's precomputed direction quadrant; flat regions fall through to the normal
 * brightness ramp. Reads the fixed quadrant contract from perception.computeEdges.
 */
export declare const edgeDirectionalSelector: GlyphSelector;
/**
 * DoG-style line-art selector. Reuses edgeMagnitude as the edge signal and
 * applies a double band: strong edges ink '#', faint edges ink '.', interiors
 * are blank — the classic "edges inked, interiors empty" look.
 */
export declare const dogEdgeSelector: GlyphSelector;
/** Dispersed ordered-dither (Bayer) — a fine stipple over the active ramp. */
export declare const ditherSelector: GlyphSelector;
/** Clustered-dot ordered-dither — a halftone print screen over the active ramp. */
export declare const halftoneSelector: GlyphSelector;
export declare const contourSelector: GlyphSelector;
export declare const crosshatchSelector: GlyphSelector;
/** Stable string names, usable as an AsciiEngineOptions value. */
export type GlyphSelectorName = 'luminance' | 'edge' | 'dog' | 'dither' | 'halftone' | 'contour' | 'crosshatch';
/** Name -> singleton, so options can round-trip a selector by name. */
export declare const GLYPH_SELECTORS: Record<GlyphSelectorName, GlyphSelector>;
//# sourceMappingURL=glyph.d.ts.map