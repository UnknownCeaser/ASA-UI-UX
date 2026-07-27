// VENDORED from ascii-video/src/engine @ 3bb262e (the upgraded ASCII engine).
// Pure/DOM-free subset for headless image→ASCII in ASA. Do not edit here — sync from source.
// @ts-nocheck — vendored, type-checked upstream in ascii-video; ASA's stricter flags don't re-lint it.
// ASCII brightness ramps, ordered dark (most ink) -> light (least ink).
// Luminance picks the index; the glyph is then painted in the cell's real color.

export const CHARSETS = {
  standard: ' .:-=+*#%@',
  extended:
    ' .\'`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  blocks: ' ░▒▓█',
  minimal: ' .:░█',
  binary: ' █',
  dots: ' ⠁⠃⠇⡇⣇⣧⣷⣿',
  // Oriented strokes, index-aligned to CellData.edgeDirQuadrant (0..3). The quadrant
  // is bucketed from the GRADIENT angle, and the edge LINE is perpendicular to the
  // gradient — so the glyph depicts the edge, not the gradient:
  //   q0 (gradient ~0 rad, i.e. a VERTICAL edge)   -> '|'
  //   q1 (gradient ~PI/4)                          -> '/'
  //   q2 (gradient ~PI/2, i.e. a HORIZONTAL edge)  -> '-'
  //   q3 (gradient ~3PI/4)                         -> '\\'
  // (q0/q2 must NOT be '-'/'|': that strokes vertical contours horizontally.)
  // This is NOT a brightness ramp — it must not be pickable as a normal charset,
  // it is read only by the directional/edge glyph selector via the fixed quadrant
  // contract in perception.computeEdges.
  directional: '|/-\\',
} as const

export type CharsetName = keyof typeof CHARSETS

// The brightness ramps a user may pick — 'directional' is deliberately excluded
// so it can't be selected as a normal charset (it isn't dark->light ordered).
export const CHARSET_NAMES = (Object.keys(CHARSETS) as CharsetName[]).filter(
  (name) => name !== 'directional',
)
