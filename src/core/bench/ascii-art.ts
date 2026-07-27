/**
 * Image → ASCII art (ASA V5) — bakes a subject photo into a palette-quantized ASCII-art <pre> using the
 * REAL upgraded ascii-video engine (vendored in ./ascii-engine). This is the ASCII engine's integration
 * into ASA: the composer sources a subject image, we decode it headlessly (@napi-rs/canvas), run the
 * engine (sample → optional Sobel edges → a pluggable GlyphSelector), and emit self-contained, EDITABLE
 * ASCII text — glyphs coloured by nearest design-token so the art reads in the identity's own palette.
 *
 * Static by design (a still image): the engine's temporal/tracking are video features and stay unused
 * here, as are its raster-canvas finishes (PostFX / brick-offset) — those warp/bloom PIXELS, but this
 * path emits editable <pre> TEXT, so they don't apply. Selectors exercised: the engine's full glyph set —
 * luminance (classic), edge (oriented strokes), dog (line-art), dither/halftone (ordered screens),
 * contour (iso-luminance lines), crosshatch (pen-engraving). Colour: 'source' keeps the image's OWN
 * per-cell colours (a full-colour illustration — the scene reads as itself); 'quantize' (nearest design
 * token) / 'gradient' (sweep across the tokens) instead lock the art into the identity palette.
 */

import { createCanvas, loadImage } from "@napi-rs/canvas";
import { sampleFrame, deriveRows } from "./ascii-engine/sampler.js";
import { computeEdges } from "./ascii-engine/perception.js";
import { CHARSETS, type CharsetName } from "./ascii-engine/charsets.js";
import { GLYPH_SELECTORS, type GlyphSelectorName } from "./ascii-engine/glyph.js";
import { cellColor, PALETTE_NAMES, type PaletteName } from "./ascii-engine/colors.js";
import type { CellData, RenderConfig } from "./ascii-engine/types.js";
import { aspectRatioValue, type Aspect } from "./artifact-size.js";
import { rasterizeGlyphGrid, rasterizeShapeMarks, rasterDataUri, type GlyphCell, type RasterFormat, type ShapeMark } from "../assets/rasterize.js";
import { RASTER_NODE_THRESHOLD } from "../assets/asset-format.js";

export { PALETTE_NAMES };
export type { PaletteName };

/** Every glyph strategy the upgraded engine exposes: classic luminance, oriented edge strokes, DoG
 *  line-art, ordered dither/halftone screens, topographic contours, and coarse-stripe crosshatch. */
export type AsciiArtSelector = GlyphSelectorName;

/** How glyphs are COLOURED (orthogonal to the glyph strategy). 'source' keeps the source image's OWN
 *  per-cell colours (a full-colour illustration — bypasses the identity palette so a colourful scene reads
 *  as itself); 'quantize'/'gradient' stay inside the identity palette; 'pointillism'/'neon'/'palette' are
 *  the engine's own colourings (the agent's call). */
export type AsciiArtColor = "source" | "quantize" | "gradient" | "pointillism" | "neon" | "palette";

/** Geometric cell painter — an alternative to the glyph <pre>. When set, the subject is rendered as a
 *  vector SCREEN (editable inline SVG) instead of coloured text, reusing the SAME sampling + palette
 *  colouring: 'circle' = a variable-radius halftone dot screen · 'line' = a rotated line-screen whose
 *  weight tracks tone · 'square' = a colour mosaic / pixelate. Absent = the classic ASCII-text <pre>. */
export type AsciiCellShape = "circle" | "line" | "square";

export interface AsciiArtOptions {
  /** Unique id (scopes the <pre>). */
  id: string;
  /** Character columns (rows derived from the image aspect). Default 100, clamped [24, 200]. Drives scale. */
  cols?: number;
  /** Target aspect. When set the source image is CENTER-CROPPED to it before sampling (no stretch), so
   *  the ASCII grid comes out at that shape. Omit → the source photo's own aspect. */
  aspect?: Aspect;
  /** Which glyph strategy. Default 'luminance'. */
  selector?: AsciiArtSelector;
  /** How glyphs are coloured. 'source' = the source image's OWN per-cell colours (full-colour illustration;
   *  bypasses the identity palette so a scene/subject keeps its true colours). Token-coherent: 'quantize'
   *  (nearest design token, default) · 'gradient' (smooth sweep across the tokens). Engine modes (not
   *  restricted to the identity — the agent's call): 'pointillism' (pure-hue dabs) · 'neon' (vivid RGB snap)
   *  · 'palette' (a named retro ramp, see palette). */
  color?: AsciiArtColor;
  /** Retro palette for color:'palette' (gameboy/amber/sepia/ice/heatmap/…). Ignored for other modes.
   *  Named to avoid colliding with `palette` above (which is the DESIGN-TOKEN hexes for quantize/gradient). */
  retroPalette?: PaletteName;
  /** Saturation multiplier for color:'source' only (luminance-preserving; 1 = untouched, >1 = more vivid,
   *  black/grey stay put). A full-colour scene photo often reads muted as an ASCII background, so source
   *  mode lifts saturation by default so the vista POPS. Ignored for every other colour mode. Default 1.35. */
  sourceSaturation?: number;
  /** Geometric cell painter (shapes.ts parity): render an editable SVG SCREEN — 'circle' halftone dots /
   *  'line' line-screen / 'square' mosaic — instead of the glyph <pre>. Overrides `selector` (glyph). */
  cellShape?: AsciiCellShape;
  /** Stagger alternate rows a half-cell right (masonry brick offset). Default false. */
  brick?: boolean;
  /** Contour selector: luminance bands to slice into (more = tighter iso-lines). Default 7. */
  contourBands?: number;
  /** Brightness ramp for luminance/edge fallback. Default 'standard'. */
  ramp?: CharsetName;
  /** Invert the ramp (light-on-dark sources). Default false. */
  invert?: boolean;
  /** Design-token hexes the art is quantized to (glyph colours). e.g. [accent, fg, muted, surface]. */
  palette: string[];
  /** Page background behind the <pre> (usually the bg token). */
  background: string;
  /** Render with a TRANSPARENT <pre> background so the glyphs composite over whatever's behind them on
   *  the page (a hero, a gradient) instead of sitting in a solid block. Default false (uses `background`). */
  transparent?: boolean;
  /** COVER mode — for a full-bleed BACKGROUND. The <pre> positions itself absolute/inset:0 and sizes its
   *  glyphs with max(vw,vh) so the scene FILLS the viewport in both axes (background-size:cover semantics),
   *  cropping the overflow — instead of the default width-driven size, which leaves a tall grid clipped to
   *  its top slice. Use when the ASCII is the page backdrop. Default false. */
  cover?: boolean;
  /** Accessible label. */
  label?: string;
  /** Selector knobs (else engine defaults 0.35 / 0.5 / 0.25). */
  edgeThreshold?: number;
  dogHi?: number;
  dogLo?: number;
  /** DELIVERY format. "editable" (default) → the live IR (coloured <pre>, inline SVG screen). "raster" →
   *  node-count-aware compilation: a fragment DENSER than RASTER_NODE_THRESHOLD (colour-run spans for the
   *  glyph path, marks for the geometric `cellShape` screens) compiles to a single WebP <img> (data: URI,
   *  self-contained); a lean fragment ships live anyway. Fail-safe: an encode failure falls back to the
   *  editable fragment. See assets/rasterize.ts + assets/asset-format.ts. */
  format?: "editable" | "raster";
  /** raster only: WebP quality 0..100 (default 82). */
  rasterQuality?: number;
  /** raster only: monospace pixel size the grid is baked at (default 14). Higher = sharper + heavier. */
  rasterFontSize?: number;
}

interface RGB {
  hex: string;
  r: number;
  g: number;
  b: number;
}

function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return { hex: `#${h}`, r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

/** Luminance-preserving saturation boost: move each channel away from the cell's grey level by `factor`.
 *  >1 = more vivid; a grey/black pixel (r≈g≈b≈luma) stays put, so shadows don't gain false colour. */
function saturate(r: number, g: number, b: number, factor: number): [number, number, number] {
  if (factor === 1) return [r, g, b];
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  const mix = (c: number): number => l + (c - l) * factor;
  return [mix(r), mix(g), mix(b)];
}

/** Snap a channel to 15 levels (step 17). The row emitters run-length on EXACT colour equality, and the
 *  continuous source/gradient colour fields defeat that: near-identical neighbours (#cfcab9 vs #d0cab9)
 *  each got their own <span>/<rect>. Measured on a real 150×51 backdrop: 6.7K spans / 237KB → 2.2K / 82KB
 *  at this step, with banding invisible under glyph texture. */
function snapChannel(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n / 17) * 17));
}

/** The cell's OWN colour — the source image's true averaged pixel, as `#rrggbb`, with an optional
 *  saturation lift. This is the full-colour 'source' mode: it ignores the identity palette entirely, so a
 *  colourful scene keeps its real colours (just more vivid) instead of collapsing into the vibe's 3–5 tokens. */
function srcColor(cell: { r: number; g: number; b: number }, saturation: number): string {
  const [r, g, b] = saturate(cell.r, cell.g, cell.b, saturation);
  const h = (n: number): string => snapChannel(n).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** Nearest palette colour to (r,g,b) by squared RGB distance. */
function nearest(pal: RGB[], r: number, g: number, b: number): string {
  let best = pal[0]!;
  let bestD = Infinity;
  for (const p of pal) {
    const d = (p.r - r) ** 2 + (p.g - g) ** 2 + (p.b - b) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best.hex;
}

/** Rec. 601 luma of a palette colour — used only to ORDER gradient stops dark→light. */
function lum601(p: RGB): number {
  return 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
}

/** Lerp a cell luminance across gradient stops (RGB[] pre-sorted dark→light) → an `rgb()` string. The
 *  identity-palette analogue of the engine's gradient-map colour mode: smooth, but only identity colours. */
function gradientAt(stops: RGB[], luminance: number): string {
  const n = stops.length;
  if (n === 1) return stops[0]!.hex;
  const l = luminance < 0 ? 0 : luminance > 1 ? 1 : luminance;
  const pos = l * (n - 1);
  const i = Math.min(n - 2, Math.floor(pos));
  const f = pos - i;
  const a = stops[i]!;
  const b = stops[i + 1]!;
  const r = snapChannel(a.r + (b.r - a.r) * f);
  const g = snapChannel(a.g + (b.g - a.g) * f);
  const bl = snapChannel(a.b + (b.b - a.b) * f);
  return `rgb(${r},${g},${bl})`;
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escAttr(s: string): string {
  return s.replace(/[<>&"]/g, "");
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

/** Decode image bytes to a plain pixel buffer via @napi-rs/canvas (handles PNG/JPEG/WebP). When
 *  `targetRatio` (w/h) is given, center-crop the source to it so the ASCII grid takes that aspect. */
async function decode(
  bytes: Buffer,
  targetRatio?: number,
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const img = await loadImage(bytes);
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (targetRatio && img.width > 0 && img.height > 0) {
    const cur = img.width / img.height;
    if (cur > targetRatio) {
      sw = Math.max(1, Math.round(img.height * targetRatio));
      sx = Math.round((img.width - sw) / 2);
    } else if (cur < targetRatio) {
      sh = Math.max(1, Math.round(img.width / targetRatio));
      sy = Math.round((img.height - sh) / 2);
    }
  }
  const c = createCanvas(sw, sh);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  const d = ctx.getImageData(0, 0, sw, sh);
  return { data: d.data as unknown as Uint8ClampedArray, width: d.width, height: d.height };
}

export interface AsciiArtResult {
  /** The embeddable fragment — the coloured <pre> (editable), a WebP <img> (raster), or the SVG screen. */
  fragment: string;
  /** The plain ASCII grid (glyphs, newline-joined) — for tests / debugging. */
  text: string;
  cols: number;
  rows: number;
  /** Present only when the glyph path was delivered as "raster": the compiled image bytes + its format, so
   *  a caller that wants a SIDECAR file (not the inline data URI) can write it. Absent for editable / SVG. */
  raster?: { buffer: Buffer; format: RasterFormat };
}

/**
 * Render subject-image bytes to a palette-quantized ASCII-art fragment. Pure given the same bytes+opts.
 * Throws only if the image can't be decoded — callers degrade the vibe (never throw the page).
 */
export async function renderAsciiArt(bytes: Buffer, opts: AsciiArtOptions): Promise<AsciiArtResult> {
  // Dot/line screens emit ONE svg element per cell (no run-length), so cap their density to keep the
  // inline SVG lean; the mosaic run-lengths per row and the glyph <pre> run-lengths per colour, so both
  // stay compact up to the full 200.
  const colMax = opts.cellShape === "circle" || opts.cellShape === "line" ? 120 : 200;
  const cols = clamp(opts.cols ?? 100, 24, colMax);
  const selector = GLYPH_SELECTORS[opts.selector ?? "luminance"];
  const rampName: CharsetName = opts.ramp ?? "standard";
  const ramp = CHARSETS[rampName];
  const invert = opts.invert ?? false;

  const pal = opts.palette.map(parseHex).filter((p): p is RGB => p !== null);
  if (pal.length === 0) pal.push({ hex: "#f5f5f5", r: 245, g: 245, b: 245 });
  const mode = opts.color ?? "quantize";
  // 'gradient' pre-sorts the tokens dark→light once (per-cell lerp is then a cheap lookup). The engine
  // modes (pointillism/neon/palette) come from the vendored cellColor via the RenderConfig below.
  const gradStops = mode === "gradient" ? [...pal].sort((a, b) => lum601(a) - lum601(b)) : null;
  // 'source' mode lifts saturation so a real scene photo reads vividly as a background (default 1.35).
  const sourceSat = Math.max(0, opts.sourceSaturation ?? 1.35);

  const img = await decode(bytes, opts.aspect ? aspectRatioValue(opts.aspect) : undefined);
  // Cell aspect: the glyph <pre> renders in monospace cells (advance ≈ 0.6em over a 1.0 line-height),
  // but the geometric screens paint SQUARE unit cells — deriving their rows with the glyph aspect
  // squashed every dot/line/mosaic render to 60% of the source's true height (a circle became an oval).
  const cellW = opts.cellShape ? 1.0 : 0.6;
  const rows = deriveRows(img.width, img.height, cols, cellW, 1.0);
  let grid = sampleFrame(img as unknown as ImageData, cols, rows, 1);
  const needsEdges = opts.selector === "edge" || opts.selector === "dog";

  // ADAPTIVE thresholds: the engine's Sobel magnitude is normalized against a FIXED theoretical max, so a
  // soft-shaded photo yields tiny magnitudes that never clear the fixed edge/dog defaults (→ a blank
  // asset). Instead, when the caller doesn't pin a threshold, derive it from THIS image's own nonzero-
  // magnitude distribution (percentiles), so edge/dog find real structure at any contrast. Driver-side —
  // the vendored engine is untouched.
  let autoEdge: number | undefined;
  let autoDogLo: number | undefined;
  let autoDogHi: number | undefined;
  if (needsEdges) {
    grid = computeEdges(grid);
    const mags: number[] = [];
    for (const row of grid) for (const c of row) if (c.edgeMagnitude > 0.001) mags.push(c.edgeMagnitude);
    mags.sort((a, b) => a - b);
    const pct = (p: number): number => (mags.length ? mags[Math.min(mags.length - 1, Math.floor(p * mags.length))]! : 0);
    // Small floors so a nearly-flat image can't drop the threshold to ~0 (which would ink everything).
    if (opts.selector === "edge" && opts.edgeThreshold === undefined) autoEdge = Math.max(0.06, pct(0.72));
    if (opts.selector === "dog") {
      if (opts.dogLo === undefined) autoDogLo = Math.max(0.05, pct(0.55));
      if (opts.dogHi === undefined) autoDogHi = Math.max(autoDogLo ?? 0.05, pct(0.85));
    }
  }

  // A RenderConfig carrying only what the selectors read; the rest satisfy the type.
  const config: RenderConfig = {
    font: "monospace",
    fontSize: 10,
    lineHeight: 10,
    charWidth: 6,
    ramp,
    invert,
    // Token modes + 'source' colour outside cellColor (via colorFor); only the engine modes
    // (pointillism/neon/palette) drive the vendored cellColor via colorMode + the named palette.
    colorMode: mode === "quantize" || mode === "gradient" || mode === "source" ? "full" : mode,
    tintHue: 0,
    saturationBoost: 1,
    palette: opts.retroPalette ?? "gameboy",
    background: opts.background,
    edgeThreshold: opts.edgeThreshold ?? autoEdge ?? 0.35,
    dogLo: opts.dogLo ?? autoDogLo ?? 0.25,
    dogHi: opts.dogHi ?? autoDogHi ?? 0.5,
    contourBands: opts.contourBands ?? 7,
  };

  // Per-cell fill for the active colour mode. 'source' keeps the image's true colours (full-colour
  // illustration); quantize/gradient are token-driven (identity-coherent); pointillism/neon/palette
  // delegate to the vendored cellColor (the agent opted out of identity here).
  const colorFor = (cell: CellData): string =>
    mode === "source"
      ? srcColor(cell, sourceSat)
      : mode === "quantize"
        ? nearest(pal, cell.r, cell.g, cell.b)
        : mode === "gradient"
          ? gradientAt(gradStops!, cell.luminance)
          : cellColor(cell, config);

  // Geometric SVG path: render the subject as an editable vector SCREEN (dots / line-screen / mosaic)
  // instead of the glyph <pre>, reusing the exact grid + palette colouring. Scalable, on-palette.
  if (opts.cellShape) {
    return buildShapeSvg(grid, cols, grid.length, opts.cellShape, invert, colorFor, opts);
  }

  const plainLines: string[] = [];
  const htmlLines: string[] = [];
  // The same (glyph, colour) per cell the <pre> is built from — fed to the rasterizer for "raster" delivery.
  const cellGrid: GlyphCell[][] = [];
  // Colour-run <span> count across the whole <pre> — the node measure raster delivery cuts over on.
  let spanCount = 0;
  for (let r = 0; r < grid.length; r++) {
    const cells = grid[r]!;
    let plain = "";
    // Run-length the row into <span> runs of one palette colour, so the output stays a few KB.
    let runColor = "";
    let runText = "";
    let html = "";
    const rowCells: GlyphCell[] = [];
    const flush = (): void => {
      if (!runText) return;
      html += `<span style="color:${runColor}">${escHtml(runText)}</span>`;
      spanCount++;
      runText = "";
    };
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c]!;
      const glyph = selector.select(cell, { ramp, invert, config, grid, row: r, col: c });
      plain += glyph;
      const color = glyph === " " ? "transparent" : colorFor(cell);
      rowCells.push({ glyph, color });
      if (color !== runColor) {
        flush();
        runColor = color;
      }
      runText += glyph;
    }
    flush();
    plainLines.push(plain);
    htmlLines.push(html);
    cellGrid.push(rowCells);
  }

  const text = plainLines.join("\n");
  const pid = `asa-ascii-art-${opts.id}`;
  const label = escAttr(opts.label ?? "ascii art");

  // RASTER delivery, node-count-aware: compile the glyph grid to a single WebP <img> (data URI) instead of
  // shipping thousands of coloured spans — but a <pre> at or under the threshold ships live anyway (a tiny
  // divider is free to paint and stays agent-editable). Fail-safe — any encode error falls through to the
  // editable <pre> below, so raster delivery can never break a page. Preserves cover + transparent semantics.
  if (opts.format === "raster" && spanCount > RASTER_NODE_THRESHOLD) {
    try {
      const res = rasterizeGlyphGrid(cellGrid, {
        background: opts.background,
        transparent: opts.transparent === true,
        format: "webp",
        ...(opts.brick ? { brick: true } : {}),
        ...(opts.rasterQuality !== undefined ? { quality: opts.rasterQuality } : {}),
        ...(opts.rasterFontSize !== undefined ? { fontSize: opts.rasterFontSize } : {}),
      });
      const imgStyle = opts.cover
        ? "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block"
        : "display:block;width:100%;height:auto;max-width:100%";
      const fragment = `<img id="${pid}" class="asa-ascii-art asa-ascii-raster" role="img" alt="${label}" src="${rasterDataUri(res)}" style="margin:0;${imgStyle}">`;
      return { fragment, text, cols, rows: grid.length, raster: { buffer: res.buffer, format: res.format } };
    } catch (e) {
      console.error(`[asa] ascii raster failed (fell back to editable <pre>):`, e instanceof Error ? e.message : e);
      // fall through to the editable <pre>
    }
  }
  // Transparent → the <pre> has no fill, so the glyphs composite over the page (space cells are already
  // painted with `transparent`, so only the container background changes).
  const bg = opts.transparent ? "transparent" : escAttr(opts.background);
  // Brick offset: render each row as its own block so odd rows can shift a half-cell right (masonry). The
  // default (no brick) keeps the byte-identical newline-joined <pre> body. A hair of right padding on the
  // brick path keeps the shifted last column from clipping under overflow:hidden.
  const body = opts.brick
    ? htmlLines.map((ln, i) => `<span style="display:block${i % 2 ? ";margin-left:.5ch" : ""}">${ln}</span>`).join("")
    : htmlLines.join("\n");
  const brickStyle = opts.brick ? ";padding-right:.5ch" : "";
  // Sizing. Default: width-driven (`cols` glyphs fit a line, capped 12px) — good for a figural/hero block.
  // Cover: the ASCII is a full-bleed BACKDROP, so fill the viewport in BOTH axes with max(vw,vh) (cover
  // semantics) and pin absolute/inset:0 in the composer's wrapper — otherwise a tall grid is clipped to its
  // top slice. ~0.6em glyph advance → 170/cols fills width; 102/rows fills height (line-height 1).
  const rowCount = htmlLines.length || 1;
  const sizeStyle = opts.cover
    ? `position:absolute;inset:0;width:100%;height:100%;font-size:max(${(170 / cols).toFixed(2)}vw,${(102 / rowCount).toFixed(2)}vh)`
    : `font-size:clamp(4px,${(90 / cols).toFixed(2)}vw,12px)`;
  const fragment = `<pre id="${pid}" class="asa-ascii-art" role="img" aria-label="${label}" style="margin:0;overflow:hidden;white-space:pre;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;${sizeStyle};line-height:1;letter-spacing:0;background:${bg}${brickStyle}">${body}</pre>`;

  return { fragment, text, cols, rows: grid.length };
}

/**
 * Geometric SVG screen — the vector counterpart to the glyph <pre>. Reuses the sampled grid + the same
 * per-cell palette colour; only the mark differs: a variable-radius halftone DOT (area ∝ ink), a rotated
 * LINE-screen band (weight ∝ ink; bands overrun their cell so neighbours join into continuous 45° lines),
 * or a mosaic SQUARE (every cell filled; adjacent same-colour cells run-length into one <rect>). Editable,
 * scalable, on-palette. viewBox is one unit per cell, so it scales to any container width.
 */
function buildShapeSvg(
  grid: CellData[][],
  cols: number,
  rows: number,
  shape: AsciiCellShape,
  invert: boolean,
  colorFor: (cell: CellData) => string,
  opts: AsciiArtOptions,
): AsciiArtResult {
  const coverage = (cell: CellData): number => {
    const l = invert ? 1 - cell.luminance : cell.luminance;
    return l < 0 ? 0 : l > 1 ? 1 : l;
  };
  // Marks are the shared IR: the SVG emitter and the raster twin both consume them, so the two
  // deliveries can never drift geometrically.
  const marks: ShapeMark[] = [];

  if (shape === "square") {
    for (let r = 0; r < rows; r++) {
      const cells = grid[r]!;
      let runColor = "";
      let runStart = 0;
      const flush = (endC: number): void => {
        if (!runColor || endC <= runStart) return;
        // +0.02 overdraw closes hairline seams between the run-length rects.
        marks.push({ kind: "rect", x: runStart, y: r, w: endC - runStart + 0.02, h: 1.02, color: runColor });
      };
      for (let c = 0; c < cells.length; c++) {
        const color = colorFor(cells[c]!);
        if (color !== runColor) {
          flush(c);
          runColor = color;
          runStart = c;
        }
      }
      flush(cells.length);
    }
  } else if (shape === "circle") {
    for (let r = 0; r < rows; r++) {
      const cells = grid[r]!;
      for (let c = 0; c < cells.length; c++) {
        const k = coverage(cells[c]!);
        if (k < 0.03) continue; // near-empty → leave the background
        marks.push({ kind: "circle", cx: c + 0.5, cy: r + 0.5, r: 0.5 * Math.sqrt(k), color: colorFor(cells[c]!) });
      }
    }
  } else {
    for (let r = 0; r < rows; r++) {
      const cells = grid[r]!;
      for (let c = 0; c < cells.length; c++) {
        const k = coverage(cells[c]!);
        if (k < 0.05) continue;
        marks.push({ kind: "band", cx: c + 0.5, cy: r + 0.5, len: 1.5, weight: k, color: colorFor(cells[c]!) });
      }
    }
  }

  const pid = `asa-ascii-art-${opts.id}`;
  const label = escAttr(opts.label ?? "ascii art");
  const text = `[${shape}-screen ${cols}×${rows}]`;

  // RASTER delivery, node-count-aware: a screen denser than the threshold compiles to one WebP <img>;
  // a lean one ships as live SVG even under raster. Fail-safe — any encode error falls through to SVG.
  if (opts.format === "raster" && marks.length > RASTER_NODE_THRESHOLD) {
    try {
      const res = rasterizeShapeMarks(marks, {
        cols,
        rows,
        background: opts.background,
        transparent: opts.transparent === true,
        format: "webp",
        ...(opts.rasterQuality !== undefined ? { quality: opts.rasterQuality } : {}),
      });
      const fragment = `<img id="${pid}" class="asa-ascii-art asa-ascii-raster" role="img" alt="${label}" src="${rasterDataUri(res)}" style="margin:0;display:block;width:100%;height:auto">`;
      return { fragment, text, cols, rows, raster: { buffer: res.buffer, format: res.format } };
    } catch (e) {
      console.error(`[asa] ${shape}-screen raster failed (fell back to editable <svg>):`, e instanceof Error ? e.message : e);
      // fall through to the editable SVG
    }
  }

  const svgFor = (m: ShapeMark): string =>
    m.kind === "rect"
      ? `<rect x="${m.x}" y="${m.y}" width="${m.w.toFixed(2)}" height="${m.h}" fill="${m.color}"/>`
      : m.kind === "circle"
        ? `<circle cx="${m.cx.toFixed(2)}" cy="${m.cy.toFixed(2)}" r="${m.r.toFixed(3)}" fill="${m.color}"/>`
        : `<rect x="${(m.cx - m.len / 2).toFixed(2)}" y="${(m.cy - m.weight / 2).toFixed(3)}" width="${m.len}" height="${m.weight.toFixed(3)}" fill="${m.color}" transform="rotate(45 ${m.cx} ${m.cy})"/>`;

  const bg = opts.transparent ? "transparent" : escAttr(opts.background);
  const fragment =
    `<svg id="${pid}" class="asa-ascii-art" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg" ` +
    `viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="xMidYMid meet" ` +
    `style="display:block;width:100%;height:auto;background:${bg}">${marks.map(svgFor).join("")}</svg>`;
  return { fragment, text, cols, rows };
}
