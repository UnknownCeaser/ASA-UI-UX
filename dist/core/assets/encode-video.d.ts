/**
 * Encode animation frames to a real MP4 / WebM via the bundled ffmpeg — Phase 5 of "compile ASCII assets to
 * media" (motion → a portable video). This is the general answer the frame-by-frame GIF path (encode-gif.ts)
 * and the still WebP path can't reach: it handles LIVE-JS motion once it's been captured to frames
 * (capture-html.ts drives headless Chrome; Scopper cinemagraphs already produce PNG frames).
 *
 * The primary input is PNG buffers (what both sources emit); an RGBA overload wraps them via @napi-rs/canvas.
 * Fail-safe: throws if ffmpeg is missing or errors, so the caller falls back to the live fragment.
 */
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
/** Encode PNG frame buffers (all the same size) to MP4/WebM. Frame dimensions are read from the first PNG. */
export declare function encodePngFramesToVideo(frames: Buffer[], opts?: VideoEncodeOptions): Promise<VideoResult>;
/** Encode RGBA frames — converts each to PNG (canvas) then delegates to the PNG path. */
export declare function encodeRgbaFramesToVideo(frames: RgbaFrame[], opts?: VideoEncodeOptions): Promise<VideoResult>;
/** A data: URI for direct <video>/download embedding. */
export declare function videoDataUri(res: Pick<VideoResult, "buffer" | "format">): string;
//# sourceMappingURL=encode-video.d.ts.map