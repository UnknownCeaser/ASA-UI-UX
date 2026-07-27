// VENDORED from ascii-video/src/engine @ 5f322ab (the upgraded ASCII engine).
// Pure/DOM-free subset for headless image→ASCII in ASA. Do not edit here — sync from source.
// @ts-nocheck — vendored, type-checked upstream in ascii-video; ASA's stricter flags don't re-lint it.
// Pure engine types — no React / DOM coupling.
// The same shapes are used by the browser UI and (later) by an agent-facing
// `render(video, params) -> frames` tool surface.

/** One ASCII cell: the average color of its source region + its brightness. */
export interface CellData {
  r: number // 0-255  — paints the glyph
  g: number // 0-255
  b: number // 0-255
  luminance: number // 0-1 — selects the glyph
  // --- Perception (Group 1): always present, 0 by default so downstream code
  // never branches on undefined. Real values are filled by perception.computeEdges.
  edgeMagnitude: number // 0-1 — normalized Sobel gradient magnitude at this cell
  edgeDirection: number // radians (-PI, PI] — gradient orientation = atan2(Gy, Gx)
  edgeDirQuadrant: 0 | 1 | 2 | 3 // direction bucket: 0 '-', 1 '/', 2 '|', 3 '\'
  // --- Tracking (Group 3): OPTIONAL per-cell motion vector, present ONLY when
  // tracking is enabled (undefined otherwise so it costs nothing by default).
  flow?: { dx: number; dy: number; mag: number }
}

/** A frame of cells, row-major: grid[row][col]. */
export type Grid = CellData[][]

export type ColorMode =
  | 'full'
  | 'saturated'
  | 'grayscale'
  | 'tint'
  | 'neon'
  | 'palette'
  | 'gradient'
  | 'pointillism'

/** Sampling parameters — how the frame is divided into cells. */
export interface SampleConfig {
  /** Number of character columns. Rows are derived from video + font aspect. */
  cols: number
  /** Pixel stride when averaging within a cell (1 = every pixel, 2 = every other). */
  sampleStep: number
}

/** Rendering parameters — how cells become colored text on a canvas. */
export interface RenderConfig {
  /** CSS font string, e.g. '14px "JetBrains Mono", monospace'. */
  font: string
  fontSize: number // px
  lineHeight: number // px (vertical cell pitch)
  charWidth: number // px (horizontal cell pitch, measured from the font)
  ramp: string // dark -> light
  invert: boolean
  colorMode: ColorMode
  tintHue: number // 0-360, for 'tint' mode
  saturationBoost: number // >=1, for 'saturated' mode
  palette: string // named palette key (PALETTES), for 'palette' mode
  background: string // css color
  // --- Glyph-selector knobs (Group 2): all OPTIONAL, absence = today's output.
  // Read ONLY by the non-default edge/dog selectors and the tracking overlay;
  // the default luminance selector ignores them, so a default RenderConfig omits
  // them and stays byte-identical.
  /** Min normalized edge magnitude for the directional selector to ink a stroke. Default 0.35. */
  edgeThreshold?: number
  /** DoG-edge selector: at/above this magnitude, ink the strong-edge glyph. Default 0.5. */
  dogHi?: number
  /** DoG-edge selector: at/above this (but below dogHi), ink the faint-edge glyph. Default 0.25. */
  dogLo?: number
  /** When true, renderFrame runs a second guarded pass that over-inks cells with flow.mag > 0. Default false. */
  trackingOverlay?: boolean
  /** Contour selector: how many luminance bands to slice into (more = tighter iso-lines). Default 7. */
  contourBands?: number
  /** Bricks: offset every other row by half a cell (masonry stagger). Purely a render-time paint offset;
   *  the sampled grid is unchanged. Default false (byte-identical square grid). */
  brickOffset?: boolean
}
