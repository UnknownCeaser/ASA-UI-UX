import type { CellData, RenderConfig } from './types.js';
export declare const PALETTES: {
    gameboy: [number, number, number][];
    sepia: [number, number, number][];
    amber: [number, number, number][];
    ice: [number, number, number][];
    duotone: [number, number, number][];
    heatmap: [number, number, number][];
    sunset: [number, number, number][];
    viridis: [number, number, number][];
    cyberpunk: [number, number, number][];
    ember: [number, number, number][];
    mono: [number, number, number][];
};
export type PaletteName = keyof typeof PALETTES;
export declare const PALETTE_NAMES: PaletteName[];
/** The fill style for a cell under the active color mode. */
export declare function cellColor(cell: CellData, config: RenderConfig): string;
//# sourceMappingURL=colors.d.ts.map