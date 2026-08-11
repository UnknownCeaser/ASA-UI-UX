// VENDORED from ascii-video/src/engine @ 5f322ab (the upgraded ASCII engine).
// Pure/DOM-free subset for headless image→ASCII in ASA. Do not edit here — sync from source.
// @ts-nocheck — vendored, type-checked upstream in ascii-video; ASA's stricter flags don't re-lint it.
// Per-cell fill color for each color mode. Pure functions returning CSS color
// strings, kept out of the renderer so they're independently testable.
const NEON_PALETTE = [
    [0, 255, 255], // cyan
    [255, 0, 255], // magenta
    [255, 255, 0], // yellow
    [0, 255, 0], // green
];
// Named retro palettes for 'palette' mode, each authored DARK → LIGHT. Unlike `neon` (which snaps
// to the nearest hue in RGB space — good for vivid multi-hue sets), palette mode maps a cell's
// LUMINANCE across the ramp, so a monochrome/duotone set reproduces the image as banded shades
// (the Game-Boy / sepia look). The quantization to N discrete steps is what gives the retro banding.
export const PALETTES = {
    gameboy: [
        [15, 56, 15],
        [48, 98, 48],
        [139, 172, 15],
        [155, 188, 15],
    ],
    sepia: [
        [42, 26, 16],
        [120, 86, 58],
        [193, 154, 107],
        [244, 232, 200],
    ],
    amber: [
        [20, 8, 0],
        [120, 66, 0],
        [200, 128, 0],
        [255, 191, 0],
    ],
    ice: [
        [12, 20, 48],
        [44, 82, 140],
        [120, 170, 220],
        [224, 244, 255],
    ],
    duotone: [
        [24, 20, 52],
        [245, 238, 214],
    ],
    heatmap: [
        [8, 0, 60],
        [8, 120, 200],
        [0, 200, 90],
        [240, 220, 40],
        [210, 40, 30],
    ],
    sunset: [
        [20, 12, 60],
        [120, 34, 96],
        [220, 74, 90],
        [250, 150, 80],
        [255, 226, 158],
    ],
    viridis: [
        [68, 1, 84],
        [59, 82, 139],
        [33, 145, 140],
        [94, 201, 98],
        [253, 231, 37],
    ],
    cyberpunk: [
        [10, 4, 40],
        [120, 20, 120],
        [220, 40, 140],
        [40, 200, 220],
        [210, 250, 255],
    ],
    ember: [
        [8, 4, 4],
        [110, 20, 10],
        [220, 80, 10],
        [250, 180, 60],
        [255, 240, 210],
    ],
    mono: [
        [8, 10, 18],
        [70, 86, 110],
        [150, 166, 190],
        [230, 238, 248],
    ],
};
export const PALETTE_NAMES = Object.keys(PALETTES);
function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    const d = max - min;
    if (d !== 0) {
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r:
                h = (g - b) / d + (g < b ? 6 : 0);
                break;
            case g:
                h = (b - r) / d + 2;
                break;
            default:
                h = (r - g) / d + 4;
        }
        h /= 6;
    }
    return [h * 360, s, l];
}
/** Snap a cell to the nearest palette entry in RGB space (best for vivid, multi-hue sets like neon). */
function nearestInPalette(cell, palette) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < palette.length; i++) {
        const [r, g, b] = palette[i];
        const dr = r - cell.r;
        const dg = g - cell.g;
        const db = b - cell.b;
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
            bestDist = dist;
            best = i;
        }
    }
    const [r, g, b] = palette[best];
    return `rgb(${r},${g},${b})`;
}
/** Quantize a cell to a luminance ramp (palette ordered dark→light) — the retro banding look. */
function paletteRamp(cell, palette) {
    const n = palette.length;
    const idx = Math.min(n - 1, Math.max(0, Math.floor(cell.luminance * n)));
    const [r, g, b] = palette[idx];
    return `rgb(${r},${g},${b})`;
}
/** Map a cell's luminance SMOOTHLY across a multi-stop gradient (the gradient-map / heatmap look). */
function gradientRamp(cell, stops) {
    const n = stops.length;
    if (n === 1) {
        const [r, g, b] = stops[0];
        return `rgb(${r},${g},${b})`;
    }
    const l = cell.luminance < 0 ? 0 : cell.luminance > 1 ? 1 : cell.luminance;
    const pos = l * (n - 1);
    const i = Math.min(n - 2, Math.floor(pos));
    const f = pos - i;
    const [r0, g0, b0] = stops[i];
    const [r1, g1, b1] = stops[i + 1];
    const r = Math.round(r0 + (r1 - r0) * f);
    const g = Math.round(g0 + (g1 - g0) * f);
    const b = Math.round(b0 + (b1 - b0) * f);
    return `rgb(${r},${g},${b})`;
}
/** Number of evenly-spaced pure hues the pointillism mode snaps to (a 12-spoke color wheel). */
const POINTILLISM_HUES = 12;
/** Snap a cell to a dab of PURE pigment: quantize its hue to the nearest wheel spoke at high saturation,
 *  lightness tracking luminance so form stays legible. Near-grey cells (no real hue) render as neutral
 *  ground — the pure-color dabs read against it, as on a pointillist canvas. */
function pointillistColor(cell) {
    const [h, s] = rgbToHsl(cell.r, cell.g, cell.b);
    if (s < 0.15) {
        const g = Math.round(cell.luminance * 255);
        return `rgb(${g},${g},${g})`;
    }
    const step = 360 / POINTILLISM_HUES;
    const snapped = (Math.round(h / step) * step) % 360;
    const light = 35 + Math.round(cell.luminance * 35); // 35%..70%
    return `hsl(${snapped}, 85%, ${light}%)`;
}
/** The fill style for a cell under the active color mode. */
export function cellColor(cell, config) {
    switch (config.colorMode) {
        case 'grayscale': {
            const l = Math.round(cell.luminance * 255);
            return `rgb(${l},${l},${l})`;
        }
        case 'tint': {
            return `hsl(${config.tintHue}, 100%, ${Math.round(cell.luminance * 60)}%)`;
        }
        case 'saturated': {
            const [h, s, l] = rgbToHsl(cell.r, cell.g, cell.b);
            const boosted = Math.min(1, s * config.saturationBoost);
            return `hsl(${Math.round(h)}, ${Math.round(boosted * 100)}%, ${Math.round(l * 100)}%)`;
        }
        case 'neon':
            return nearestInPalette(cell, NEON_PALETTE);
        case 'palette':
            return paletteRamp(cell, PALETTES[config.palette] ?? PALETTES.gameboy);
        case 'gradient':
            return gradientRamp(cell, PALETTES[config.palette] ?? PALETTES.heatmap);
        case 'pointillism':
            return pointillistColor(cell);
        case 'full':
        default:
            return `rgb(${Math.round(cell.r)},${Math.round(cell.g)},${Math.round(cell.b)})`;
    }
}
//# sourceMappingURL=colors.js.map