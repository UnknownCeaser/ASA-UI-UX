/** One ASCII cell: the average color of its source region + its brightness. */
export interface CellData {
    r: number;
    g: number;
    b: number;
    luminance: number;
    edgeMagnitude: number;
    edgeDirection: number;
    edgeDirQuadrant: 0 | 1 | 2 | 3;
    flow?: {
        dx: number;
        dy: number;
        mag: number;
    };
}
/** A frame of cells, row-major: grid[row][col]. */
export type Grid = CellData[][];
export type ColorMode = 'full' | 'saturated' | 'grayscale' | 'tint' | 'neon' | 'palette' | 'gradient' | 'pointillism';
/** Sampling parameters — how the frame is divided into cells. */
export interface SampleConfig {
    /** Number of character columns. Rows are derived from video + font aspect. */
    cols: number;
    /** Pixel stride when averaging within a cell (1 = every pixel, 2 = every other). */
    sampleStep: number;
}
/** Rendering parameters — how cells become colored text on a canvas. */
export interface RenderConfig {
    /** CSS font string, e.g. '14px "JetBrains Mono", monospace'. */
    font: string;
    fontSize: number;
    lineHeight: number;
    charWidth: number;
    ramp: string;
    invert: boolean;
    colorMode: ColorMode;
    tintHue: number;
    saturationBoost: number;
    palette: string;
    background: string;
    /** Min normalized edge magnitude for the directional selector to ink a stroke. Default 0.35. */
    edgeThreshold?: number;
    /** DoG-edge selector: at/above this magnitude, ink the strong-edge glyph. Default 0.5. */
    dogHi?: number;
    /** DoG-edge selector: at/above this (but below dogHi), ink the faint-edge glyph. Default 0.25. */
    dogLo?: number;
    /** When true, renderFrame runs a second guarded pass that over-inks cells with flow.mag > 0. Default false. */
    trackingOverlay?: boolean;
    /** Contour selector: how many luminance bands to slice into (more = tighter iso-lines). Default 7. */
    contourBands?: number;
    /** Bricks: offset every other row by half a cell (masonry stagger). Purely a render-time paint offset;
     *  the sampled grid is unchanged. Default false (byte-identical square grid). */
    brickOffset?: boolean;
}
//# sourceMappingURL=types.d.ts.map