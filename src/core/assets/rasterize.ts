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

import { createCanvas } from "@napi-rs/canvas";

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
export const MONO_STACK = "Menlo, 'DejaVu Sans Mono', 'Courier New', monospace";

/**
 * Measure a monospace cell (cellW = the shared glyph advance, cellH = fontSize at line-height 1), THROWING
 * if the host resolved a PROPORTIONAL face. Monospace is fixed-advance by definition, so a real mono font
 * measures "M" == "i"; a proportional substitute (the named mono families all absent) differs, and no fixed
 * cell pitch can align it. Throwing lets the caller's fail-safe drop to the editable <pre> / <pre> cycler
 * rather than ship a silently-misaligned raster (the encoder itself never complains). Menlo@14 ≈ 8.43px.
 * Shared by the still rasterizer and the GIF frame renderer so both get the same guarantee.
 */
export function measureMonoCell(fontFamily: string, fontSize: number): { cellW: number; cellH: number } {
  const probe = createCanvas(8, 8).getContext("2d");
  probe.font = `${fontSize}px ${fontFamily}`;
  const cellW = probe.measureText("M").width;
  const narrow = probe.measureText("i").width;
  if (!cellW || Math.abs(cellW - narrow) > 0.5) {
    throw new Error(`rasterize: "${fontFamily}" did not resolve to a monospace font (M=${cellW.toFixed(2)}, i=${narrow.toFixed(2)}); no fixed cell pitch can align a proportional face`);
  }
  return { cellW, cellH: fontSize };
}

/**
 * Draw a glyph grid to a WebP/PNG buffer. Deterministic given the same cells + font.
 *
 * THROWS (via measureMonoCell) when the resolved font is not monospace, so the caller's fail-safe falls back
 * to the editable <pre> rather than shipping a misaligned image. Empty/ragged input is fine (≥1×1 image).
 * Out-of-range quality is clamped, not thrown.
 */
export function rasterizeGlyphGrid(cells: GlyphCell[][], opts: RasterizeGlyphOptions): RasterResult {
  const rows = cells.length;
  const cols = rows ? cells.reduce((m, r) => Math.max(m, r.length), 0) : 0;

  const fontSize = opts.fontSize ?? 14;
  const scale = Math.max(1, opts.scale ?? 1);
  const family = opts.fontFamily ?? MONO_STACK;
  const format = opts.format ?? "webp";
  // encodeSync THROWS on quality outside 0..100 (and NaN silently encodes at minimum) — clamp + round so an
  // in-range-sounding caller value can't crash the reusable core (esp. a future frame-encoder reuse).
  const quality = Math.max(0, Math.min(100, Math.round(Number.isFinite(opts.quality) ? (opts.quality as number) : 82)));

  const { cellW, cellH } = measureMonoCell(family, fontSize);
  const brickShift = opts.brick ? cellW * 0.5 : 0; // odd rows nudge right; widen the canvas so they don't clip

  const wCss = Math.max(1, Math.ceil(cols * cellW + brickShift));
  const hCss = Math.max(1, Math.ceil(rows * cellH));

  const canvas = createCanvas(Math.ceil(wCss * scale), Math.ceil(hCss * scale));
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  if (!opts.transparent) {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, wCss, hCss);
  }

  ctx.font = `${fontSize}px ${family}`;
  ctx.textBaseline = "top";
  for (let r = 0; r < rows; r++) {
    const row = cells[r]!;
    const y = r * cellH;
    const xOff = opts.brick && r % 2 ? brickShift : 0;
    for (let c = 0; c < row.length; c++) {
      const { glyph, color } = row[c]!;
      if (!glyph || glyph === " " || color === "transparent") continue;
      ctx.fillStyle = color;
      ctx.fillText(glyph, c * cellW + xOff, y);
    }
  }

  const buffer = format === "webp" ? canvas.encodeSync("webp", quality) : canvas.encodeSync("png");
  return { buffer, format, width: wCss, height: hCss };
}

/** A `data:` URI for direct <img src> embedding — self-contained, so a throwaway vibe page needs no sidecar. */
export function rasterDataUri(res: Pick<RasterResult, "buffer" | "format">): string {
  const mime = res.format === "webp" ? "image/webp" : "image/png";
  return `data:${mime};base64,${res.buffer.toString("base64")}`;
}

// ─── Geometric screen marks ──────────────────────────────────────────────────────────────────────

/** One mark of a geometric ascii SCREEN in unit-cell space — the shared IR the ascii engine emits its
 *  SVG from and this rasterizer paints from, so the two deliveries can never drift geometrically. */
export type ShapeMark =
  | { kind: "rect"; x: number; y: number; w: number; h: number; color: string }
  | { kind: "circle"; cx: number; cy: number; r: number; color: string }
  /** A 45°-rotated line-screen band centred on (cx, cy): `len` long, `weight` thick. */
  | { kind: "band"; cx: number; cy: number; len: number; weight: number; color: string };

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
export function rasterizeShapeMarks(marks: readonly ShapeMark[], opts: RasterizeShapeOptions): RasterResult {
  const cols = Math.max(1, opts.cols);
  const rows = Math.max(1, opts.rows);
  const cellPx = opts.cellPx ?? Math.max(4, Math.min(12, Math.round(1600 / cols)));
  const format = opts.format ?? "webp";
  const quality = Math.max(0, Math.min(100, Math.round(Number.isFinite(opts.quality) ? (opts.quality as number) : 82)));

  const width = Math.max(1, Math.ceil(cols * cellPx));
  const height = Math.max(1, Math.ceil(rows * cellPx));
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.scale(cellPx, cellPx);

  if (!opts.transparent) {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, cols, rows);
  }

  for (const m of marks) {
    ctx.fillStyle = m.color;
    if (m.kind === "rect") {
      ctx.fillRect(m.x, m.y, m.w, m.h);
    } else if (m.kind === "circle") {
      ctx.beginPath();
      ctx.arc(m.cx, m.cy, m.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.save();
      ctx.translate(m.cx, m.cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-m.len / 2, -m.weight / 2, m.len, m.weight);
      ctx.restore();
    }
  }

  const buffer = format === "webp" ? canvas.encodeSync("webp", quality) : canvas.encodeSync("png");
  return { buffer, format, width, height };
}
