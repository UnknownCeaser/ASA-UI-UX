/**
 * Encode animation frames to an animated GIF — Phase 2 of "compile ASCII assets to media" (motion → a
 * portable, no-JS .gif).
 *
 * GIF's win here is PORTABILITY, not always bytes: a short ASCII motion is often smaller as its inline <pre>
 * JS cycler, a long/dense one smaller as a GIF — so a caller treats GIF as a deliverable ARTIFACT (og:image,
 * email, any non-JS context), not a guaranteed weight cut (same honest framing as the still rasterizer; see
 * asset-format.ts). Two entry points: encodeTextFramesToGif (single-colour ASCII-motion text frames,
 * transparent by default so it composites over content like the <pre>) and the low-level
 * encodeRgbaFramesToGif (any RGBA frame source — e.g. decoded cinemagraph PNGs). Both quantize ONE shared
 * palette across the loop so the colour table is stable frame-to-frame.
 */

import { createCanvas } from "@napi-rs/canvas";
import gifenc from "gifenc";
import { measureMonoCell, MONO_STACK } from "./rasterize.js";

// gifenc ships as CJS whose named exports Node's ESM lexer can't see — default-import the namespace.
const { GIFEncoder, quantize, applyPalette } = gifenc;

export interface RgbaFrame {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}

export interface GifEncodeOptions {
  /** Frames per second (loop speed). Default 12; clamped [1, 50]. */
  fps?: number;
  /** Max colours in the shared palette. Default 64; clamped [2, 256]. */
  maxColors?: number;
  /** Transparent GIF (alpha kept as a transparent index) — for motion that composites over content. */
  transparent?: boolean;
}

export interface GifResult {
  buffer: Buffer;
  width: number;
  height: number;
  frames: number;
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/** Concatenate a strided sample of pixels across all frames (bounded) for one shared quantize pass. */
function samplePixels(frames: RgbaFrame[], budget: number): Uint8Array {
  const total = frames.reduce((n, f) => n + f.width * f.height, 0);
  const stride = Math.max(1, Math.floor(total / budget));
  const out: number[] = [];
  for (const f of frames) {
    const px = f.width * f.height;
    for (let i = 0; i < px; i += stride) {
      const o = i * 4;
      out.push(f.data[o]!, f.data[o + 1]!, f.data[o + 2]!, f.data[o + 3]!);
    }
  }
  return new Uint8Array(out);
}

/**
 * Encode RGBA frames (all the same dimensions) to an animated GIF with one shared palette. Throws on an
 * empty frame list; the caller is expected to fall back to its editable fragment.
 */
export function encodeRgbaFramesToGif(frames: RgbaFrame[], opts: GifEncodeOptions = {}): GifResult {
  if (frames.length === 0) throw new Error("encodeRgbaFramesToGif: no frames");
  const { width, height } = frames[0]!;
  const fps = clamp(opts.fps ?? 12, 1, 50);
  const delay = Math.round(1000 / fps);
  const maxColors = clamp(opts.maxColors ?? 64, 2, 256);
  const fmt = opts.transparent ? "rgba4444" : "rgb565";

  const palette = quantize(samplePixels(frames, 300_000), maxColors, { format: fmt });
  // The transparent index is the palette entry with alpha 0. Only enable transparency when one actually
  // exists — if transparent was requested but every pixel is opaque, findIndex is -1 and marking index 0
  // (an OPAQUE colour) transparent would erase real pixels, so we encode opaque instead.
  const transparentIndex = opts.transparent ? palette.findIndex((c) => c.length >= 4 && c[3] === 0) : -1;
  const useTransparent = transparentIndex >= 0;

  const gif = GIFEncoder();
  frames.forEach((f, i) => {
    const index = applyPalette(f.data, palette, fmt);
    gif.writeFrame(index, f.width, f.height, {
      ...(i === 0 ? { palette } : {}), // global colour table on the first frame; reused thereafter
      delay,
      repeat: 0, // loop forever
      ...(useTransparent
        ? // Each ASCII-motion frame is a FULL redraw, so restore-to-background between frames (dispose 2)
          // keeps prior glyphs from showing through the transparent cells and trailing across the loop.
          { transparent: true, transparentIndex, dispose: 2 }
        : {}),
    });
  });
  gif.finish();
  return { buffer: Buffer.from(gif.bytes()), width, height, frames: frames.length };
}

export interface TextGifOptions extends GifEncodeOptions {
  /** Glyph colour. */
  fg: string;
  /** Ground colour when NOT transparent (ignored for transparent GIFs). */
  background?: string;
  /** Monospace pixel size. Default 24. */
  fontSize?: number;
  /** Monospace family (must resolve — throws otherwise, so the caller falls back to the <pre> cycler). */
  fontFamily?: string;
}

/**
 * Render single-colour ASCII-motion text frames to an animated GIF (transparent by default, matching the
 * <pre> which composites over content). The canvas is fixed to the animation's MAX extent so frames don't
 * jump as the text grows/shrinks (e.g. a typewriter reveal). Throws (via measureMonoCell) if no monospace
 * font resolves, so the caller drops to the <pre> cycler rather than shipping a misaligned GIF.
 */
export function encodeTextFramesToGif(frames: string[], opts: TextGifOptions): GifResult {
  if (frames.length === 0) throw new Error("encodeTextFramesToGif: no frames");
  const fontSize = opts.fontSize ?? 24;
  const family = opts.fontFamily ?? MONO_STACK;
  const transparent = opts.transparent ?? true;
  const { cellW, cellH } = measureMonoCell(family, fontSize);

  const perFrameLines = frames.map((f) => f.split("\n"));
  const cols = Math.max(1, ...perFrameLines.flatMap((ls) => ls.map((l) => l.length)));
  const rows = Math.max(1, ...perFrameLines.map((ls) => ls.length));
  const width = Math.max(1, Math.ceil(cols * cellW));
  const height = Math.max(1, Math.ceil(rows * cellH));

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "top";

  const rgbaFrames: RgbaFrame[] = perFrameLines.map((lines) => {
    if (transparent) ctx.clearRect(0, 0, width, height);
    else {
      ctx.fillStyle = opts.background ?? "#000";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.font = `${fontSize}px ${family}`;
    ctx.fillStyle = opts.fg;
    for (let r = 0; r < lines.length; r++) {
      const line = lines[r]!;
      const y = r * cellH;
      for (let c = 0; c < line.length; c++) {
        if (line[c] !== " ") ctx.fillText(line[c]!, c * cellW, y);
      }
    }
    // getImageData returns a fresh buffer each call, so frames don't alias.
    return { data: ctx.getImageData(0, 0, width, height).data, width, height };
  });

  return encodeRgbaFramesToGif(rgbaFrames, { ...opts, transparent });
}

/** A data: URI for direct <img src> embedding — self-contained, so a throwaway page needs no sidecar. */
export function gifDataUri(res: Pick<GifResult, "buffer">): string {
  return `data:image/gif;base64,${res.buffer.toString("base64")}`;
}
