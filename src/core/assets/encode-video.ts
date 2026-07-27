/**
 * Encode animation frames to a real MP4 / WebM via the bundled ffmpeg — Phase 5 of "compile ASCII assets to
 * media" (motion → a portable video). This is the general answer the frame-by-frame GIF path (encode-gif.ts)
 * and the still WebP path can't reach: it handles LIVE-JS motion once it's been captured to frames
 * (capture-html.ts drives headless Chrome; Scopper cinemagraphs already produce PNG frames).
 *
 * The primary input is PNG buffers (what both sources emit); an RGBA overload wraps them via @napi-rs/canvas.
 * Fail-safe: throws if ffmpeg is missing or errors, so the caller falls back to the live fragment.
 */

import { spawn } from "node:child_process";
import { mkdtemp, writeFile, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegStatic from "ffmpeg-static";
import { createCanvas, loadImage } from "@napi-rs/canvas";

// ffmpeg-static's default export IS the binary path (string), but its .d.ts types it as the module — coerce.
const ffmpegPath = ffmpegStatic as unknown as string | null;
import type { RgbaFrame } from "./encode-gif.js";

export type VideoFormat = "mp4" | "webm";

export interface VideoEncodeOptions {
  /** Frames per second. Default 24; clamped [1, 60]. */
  fps?: number;
  /** "mp4" (H.264, default, universal) or "webm" (VP9 + alpha). */
  format?: VideoFormat;
  /** Constant-rate factor (quality). Default 23 (mp4) / 30 (webm). Lower = higher quality + bigger. */
  crf?: number;
}

export interface VideoResult {
  buffer: Buffer;
  format: VideoFormat;
  width: number;
  height: number;
  frames: number;
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

function runFfmpeg(bin: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", (d) => (stderr += String(d)));
    proc.on("error", reject);
    proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-400)}`))));
  });
}

/** Encode PNG frame buffers (all the same size) to MP4/WebM. Frame dimensions are read from the first PNG. */
export async function encodePngFramesToVideo(frames: Buffer[], opts: VideoEncodeOptions = {}): Promise<VideoResult> {
  if (frames.length === 0) throw new Error("encodePngFramesToVideo: no frames");
  if (!ffmpegPath) throw new Error("encodePngFramesToVideo: ffmpeg-static binary not found");
  const fps = clamp(opts.fps ?? 24, 1, 60);
  const format = opts.format ?? "mp4";
  const first = await loadImage(frames[0]!);
  const width = first.width;
  const height = first.height;

  const dir = await mkdtemp(join(tmpdir(), "asa-vid-"));
  try {
    for (let i = 0; i < frames.length; i++) {
      await writeFile(join(dir, `f${String(i).padStart(5, "0")}.png`), frames[i]!);
    }
    const out = join(dir, `out.${format}`);
    // H.264 needs yuv420p + even dimensions (the pad filter guards odd sizes). VP9 keeps alpha (yuva420p).
    const evenPad = "pad=ceil(iw/2)*2:ceil(ih/2)*2";
    const args =
      format === "mp4"
        ? ["-y", "-framerate", String(fps), "-i", join(dir, "f%05d.png"), "-vf", evenPad, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", String(opts.crf ?? 23), "-movflags", "+faststart", out]
        : ["-y", "-framerate", String(fps), "-i", join(dir, "f%05d.png"), "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", String(opts.crf ?? 30), out];
    await runFfmpeg(ffmpegPath, args);
    const buffer = await readFile(out);
    return { buffer, format, width, height, frames: frames.length };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Encode RGBA frames — converts each to PNG (canvas) then delegates to the PNG path. */
export async function encodeRgbaFramesToVideo(frames: RgbaFrame[], opts: VideoEncodeOptions = {}): Promise<VideoResult> {
  if (frames.length === 0) throw new Error("encodeRgbaFramesToVideo: no frames");
  const pngs = frames.map((f) => {
    const canvas = createCanvas(f.width, f.height);
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(f.width, f.height);
    img.data.set(f.data);
    ctx.putImageData(img, 0, 0);
    return canvas.encodeSync("png");
  });
  return encodePngFramesToVideo(pngs, opts);
}

/** A data: URI for direct <video>/download embedding. */
export function videoDataUri(res: Pick<VideoResult, "buffer" | "format">): string {
  const mime = res.format === "mp4" ? "video/mp4" : "video/webm";
  return `data:${mime};base64,${res.buffer.toString("base64")}`;
}
