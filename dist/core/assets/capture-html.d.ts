/**
 * Capture live HTML in headless Chromium — the general path for LIVE-JS motion (screen-fx canvas, Pixi rigs,
 * CSS/GSAP animation) that has no static frame source. Renders the actual page and grabs a PNG sequence
 * (→ encode-video for MP4/WebM) or a print PDF. This is Open Design's HyperFrames pattern: render the real
 * HTML, don't approximate it. Playwright + its Chromium must be installed (npx playwright install chromium);
 * every entry throws on a missing browser so callers fall back to the live fragment / editable delivery.
 */
import { type Page } from "playwright";
import { type VideoEncodeOptions, type VideoResult } from "./encode-video.js";
/**
 * SSRF guard: the rendered (semi-trusted) page must not fetch internal destinations or dangerous local
 * protocols. Subresource requests to loopback/private/link-local hosts, and file:/chrome:/etc, are aborted.
 */
export declare function installNetworkGuard(page: Page): Promise<void>;
export interface CaptureOptions {
    /** Viewport width. Default 1280. */
    width?: number;
    /** Viewport height. Default 720. */
    height?: number;
    /** Frames per second. Default 24. */
    fps?: number;
    /** Total capture duration. Default 2000ms (one short loop). */
    durationMs?: number;
    /** Settle delay before the first frame (let fonts / the first paint land). Default 300ms. */
    settleMs?: number;
}
export interface CaptureResult {
    frames: Buffer[];
    width: number;
    height: number;
    fps: number;
}
/** Render HTML in headless Chromium and capture a PNG frame sequence. */
export declare function captureHtmlFrames(html: string, opts?: CaptureOptions): Promise<CaptureResult>;
/** Capture an asset FRAGMENT (a live snippet) to video by wrapping it in a minimal doc, then encoding. */
export declare function captureFragmentToVideo(fragment: string, opts?: CaptureOptions & VideoEncodeOptions & {
    background?: string;
}): Promise<VideoResult>;
/** Capture a full HTML page to video (the whole design, live). */
export declare function captureHtmlToVideo(html: string, opts?: CaptureOptions & VideoEncodeOptions): Promise<VideoResult>;
/** Print an HTML page to PDF via headless Chromium (deck-aware; the export-breadth path). */
export declare function captureHtmlToPdf(html: string, opts?: {
    width?: number;
    landscape?: boolean;
}): Promise<Buffer>;
//# sourceMappingURL=capture-html.d.ts.map