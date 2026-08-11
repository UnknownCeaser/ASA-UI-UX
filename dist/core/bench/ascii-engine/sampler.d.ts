import type { Grid } from './types.js';
/**
 * Derive the row count so that each character cell maps to a source region with
 * the same aspect ratio as the displayed glyph (charWidth × lineHeight).
 * Without this, the ASCII image looks vertically squashed or stretched, because
 * monospace cells are ~2× taller than they are wide.
 */
export declare function deriveRows(videoWidth: number, videoHeight: number, cols: number, charWidth: number, lineHeight: number): number;
/**
 * Average the pixels in each cell of `cols × rows` to produce its color and
 * luminance. `sampleStep` skips pixels for speed (1 = exact, 2 = quarter cost).
 */
export declare function sampleFrame(imageData: ImageData, cols: number, rows: number, sampleStep?: number): Grid;
//# sourceMappingURL=sampler.d.ts.map