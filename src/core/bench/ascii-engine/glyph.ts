// VENDORED from ascii-video/src/engine @ 5f322ab (the upgraded ASCII engine).
// Pure/DOM-free subset for headless image→ASCII in ASA. Do not edit here — sync from source.
// @ts-nocheck — vendored, type-checked upstream in ascii-video; ASA's stricter flags don't re-lint it.
// Pluggable glyph selection. The renderer no longer hard-codes luminanceToChar;
// it delegates to a GlyphSelector so the SAME per-cell paint loop can produce
// classic brightness ASCII, oriented edge strokes, DoG line-art, ordered dither/
// halftone, topographic contours, or coarse-stripe crosshatch.
//
// Every selector is a pure, stateless singleton. The DEFAULT (luminanceSelector)
// delegates verbatim to mapper.ts, so it is provably byte-identical to today's
// output — this is the backward-compat anchor the whole upgrade rests on.

import { luminanceToChar } from './mapper.js'
import { CHARSETS } from './charsets.js'
import type { CellData, Grid, RenderConfig } from './types.js'

/** Everything a selector may need beyond the cell itself. */
export interface GlyphContext {
  ramp: string
  invert: boolean
  config: RenderConfig
  grid: Grid
  row: number
  col: number
}

/** A strategy that maps one cell (+ its context) to a single glyph. */
export interface GlyphSelector {
  readonly name: string
  select(cell: CellData, ctx: GlyphContext): string
}

// Defaults for the optional RenderConfig knobs. Kept here (not in the config)
// so absence of the field means "today's behavior" everywhere.
const DEFAULT_EDGE_THRESHOLD = 0.35
const DEFAULT_DOG_HI = 0.5
const DEFAULT_DOG_LO = 0.25

/**
 * DEFAULT selector. Delegates to the untouched mapper.ts fn, so it is provably
 * identical to the pre-refactor line-52 call. AsciiEngine uses this when no
 * glyphSelector option is passed.
 */
export const luminanceSelector: GlyphSelector = {
  name: 'luminance',
  select(cell, { ramp, invert }) {
    return luminanceToChar(cell.luminance, ramp, invert)
  },
}

/**
 * Oriented-stroke selector. High-edge cells become one of '-/|\\' chosen by the
 * cell's precomputed direction quadrant; flat regions fall through to the normal
 * brightness ramp. Reads the fixed quadrant contract from perception.computeEdges.
 */
export const edgeDirectionalSelector: GlyphSelector = {
  name: 'edge',
  select(cell, ctx) {
    const threshold = ctx.config.edgeThreshold ?? DEFAULT_EDGE_THRESHOLD
    if (cell.edgeMagnitude >= threshold) {
      return CHARSETS.directional[cell.edgeDirQuadrant]
    }
    return luminanceSelector.select(cell, ctx)
  },
}

/**
 * DoG-style line-art selector. Reuses edgeMagnitude as the edge signal and
 * applies a double band: strong edges ink '#', faint edges ink '.', interiors
 * are blank — the classic "edges inked, interiors empty" look.
 */
export const dogEdgeSelector: GlyphSelector = {
  name: 'dog',
  select(cell, ctx) {
    const hi = ctx.config.dogHi ?? DEFAULT_DOG_HI
    const lo = ctx.config.dogLo ?? DEFAULT_DOG_LO
    if (cell.edgeMagnitude >= hi) return '#'
    if (cell.edgeMagnitude >= lo) return '.'
    return ' '
  },
}

// ── Ordered-dithering selectors (dither / halftone) ────────────────────────────────────────────
// Both quantize luminance to the ACTIVE ramp using an ordered threshold matrix indexed by the cell's
// grid position — a pure function of (luminance, row, col, ramp, invert), so they stay thesis-pure
// (structured, deterministic, serializable) and need NO new engine fields. The ONLY difference between
// them is the matrix: `dither` uses a DISPERSED Bayer matrix (fine stipple), `halftone` uses a
// CLUSTERED-dot matrix (dots nucleate at each tile's center and grow — the newspaper-screen look).
// The number of tonal levels = ramp.length, so the user tunes dither depth by picking a charset:
// `binary` ' █' gives a crisp 1-bit stipple, `blocks' ' ░▒▓█' gives 5 dithered shades.

/** Canonical dispersed 4×4 Bayer matrix (recursive van der Corput), values 0..15. */
const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
]

/** Clustered-dot 4×4 halftone screen, values 0..15: the center 2×2 {0,1,2,3} crosses threshold first,
 *  so the inked dot grows outward from each tile's center as luminance rises. */
const CLUSTERED_4 = [
  [12, 5, 6, 13],
  [4, 0, 1, 7],
  [11, 3, 2, 8],
  [15, 10, 9, 14],
]

/**
 * Ordered-dither a luminance to a ramp glyph. `scaled` places the value between two adjacent ramp
 * levels; the tile-local Bayer/clustered threshold `t` (uniform in (0,1)) decides whether this cell
 * rounds up — so over a tile the proportion painted with the denser glyph equals the sub-level
 * fraction, which is exactly what dithering trades spatial resolution for. Matches luminanceToChar at
 * the ramp endpoints, so a flat black/white field is unchanged.
 */
function orderedDither(
  luminance: number,
  invert: boolean,
  ramp: string,
  matrix: number[][],
  row: number,
  col: number,
): string {
  const l = invert ? 1 - luminance : luminance
  const clamped = l < 0 ? 0 : l > 1 ? 1 : l
  const n = matrix.length
  const t = (matrix[row % n][col % n] + 0.5) / (n * n) // normalized threshold in (0,1)
  const levels = ramp.length
  const scaled = clamped * (levels - 1)
  const low = Math.floor(scaled)
  const frac = scaled - low
  const idx = frac > t && low < levels - 1 ? low + 1 : low
  return ramp[idx]
}

/** Dispersed ordered-dither (Bayer) — a fine stipple over the active ramp. */
export const ditherSelector: GlyphSelector = {
  name: 'dither',
  select(cell, { ramp, invert, row, col }) {
    return orderedDither(cell.luminance, invert, ramp, BAYER_4, row, col)
  },
}

/** Clustered-dot ordered-dither — a halftone print screen over the active ramp. */
export const halftoneSelector: GlyphSelector = {
  name: 'halftone',
  select(cell, { ramp, invert, row, col }) {
    return orderedDither(cell.luminance, invert, ramp, CLUSTERED_4, row, col)
  },
}

// ── Topographic contour selector ───────────────────────────────────────────────────────────────
// The first selector to read the GRID (its neighbours), not just the cell — a distinct structural
// axis from the per-cell selectors above. It quantizes luminance into bands and inks a line only where
// a cell's band differs from the neighbour above/left — an iso-luminance boundary — so flat regions
// stay blank and the image is drawn as elevation-style contour lines. Pure fn of (luminance field,
// row, col, invert); reads luminance only, so it needs NO Sobel/perception pass.

/** How many luminance bands the contour selector slices the tonal range into (more = tighter lines). */
const DEFAULT_CONTOUR_BANDS = 7

/** Quantize an (invert-aware) luminance to one of `bands` discrete levels: 0..bands-1. */
function luminanceBand(luminance: number, invert: boolean, bands: number): number {
  const l = invert ? 1 - luminance : luminance
  const c = l < 0 ? 0 : l > 1 ? 1 : l
  return Math.min(bands - 1, Math.floor(c * bands))
}

export const contourSelector: GlyphSelector = {
  name: 'contour',
  select(cell, { invert, config, grid, row, col }) {
    const bands = config.contourBands ?? DEFAULT_CONTOUR_BANDS
    const b = luminanceBand(cell.luminance, invert, bands)
    // Missing neighbours (frame edge) reuse this band so the border is never a false contour.
    const up = row > 0 ? luminanceBand(grid[row - 1][col].luminance, invert, bands) : b
    const left = col > 0 ? luminanceBand(grid[row][col - 1].luminance, invert, bands) : b
    const vertical = b !== left // band steps horizontally ⇒ the contour runs vertically ⇒ '|'
    const horizontal = b !== up // band steps vertically   ⇒ the contour runs horizontally ⇒ '-'
    if (vertical && horizontal) return '+'
    if (vertical) return '|'
    if (horizontal) return '-'
    return ' '
  },
}

// ── Coarse-stripe crosshatch selector ──────────────────────────────────────────────────────────
// Pen-engraving shading: two diagonal stroke families ('/' and '\') laid on a coarse period so they
// read as spaced HATCH LINES, not per-cell noise (what separates it from dither). Tone drives how many
// families are inked and how dense they get: dark = blank, dim = single hatch, mid = crosshatch, bright
// = dense. Pure fn of (luminance, row, col, invert) — reads BOTH position and tone, so it can't be
// reproduced by a plain ramp. Period 3 (a line every 3 cells) keeps the hatch legibly open.
const HATCH_PERIOD = 3

export const crosshatchSelector: GlyphSelector = {
  name: 'crosshatch',
  select(cell, { invert, row, col }) {
    const l = invert ? 1 - cell.luminance : cell.luminance
    const c = l < 0 ? 0 : l > 1 ? 1 : l
    const band = Math.min(4, Math.round(c * 4)) // 0..4, bright = more ink
    if (band === 0) return ' '
    // Two independent diagonal families. +3000 (a multiple of the period) keeps row-col ≥ 0 without
    // shifting phase; (row+col)%3 and (row-col)%3 are independent, so the families genuinely cross.
    const a = (row + col) % HATCH_PERIOD === 0 // '/' lines
    const b = (row - col + 3000) % HATCH_PERIOD === 0 // '\' lines
    if (band === 1) return a ? '/' : ' ' // sparse single-direction hatch
    if (band <= 3) {
      // Mid tones cross the two families; band 3 also faintly fills the gaps.
      if (a && b) return 'X'
      if (a) return '/'
      if (b) return '\\'
      return band === 3 ? '.' : ' '
    }
    return '#' // brightest: dense fill
  },
}

/** Stable string names, usable as an AsciiEngineOptions value. */
export type GlyphSelectorName =
  | 'luminance'
  | 'edge'
  | 'dog'
  | 'dither'
  | 'halftone'
  | 'contour'
  | 'crosshatch'

/** Name -> singleton, so options can round-trip a selector by name. */
export const GLYPH_SELECTORS: Record<GlyphSelectorName, GlyphSelector> = {
  luminance: luminanceSelector,
  edge: edgeDirectionalSelector,
  dog: dogEdgeSelector,
  dither: ditherSelector,
  halftone: halftoneSelector,
  contour: contourSelector,
  crosshatch: crosshatchSelector,
}
