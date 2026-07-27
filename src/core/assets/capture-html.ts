/**
 * Capture live HTML in headless Chromium — the general path for LIVE-JS motion (screen-fx canvas, Pixi rigs,
 * CSS/GSAP animation) that has no static frame source. Renders the actual page and grabs a PNG sequence
 * (→ encode-video for MP4/WebM) or a print PDF. This is Open Design's HyperFrames pattern: render the real
 * HTML, don't approximate it. Playwright + its Chromium must be installed (npx playwright install chromium);
 * every entry throws on a missing browser so callers fall back to the live fragment / editable delivery.
 */

import { lookup } from "node:dns/promises";
import net from "node:net";
import { chromium, type Page } from "playwright";
import { encodePngFramesToVideo, type VideoEncodeOptions, type VideoResult } from "./encode-video.js";

/** Is this a private / loopback / link-local / CGNAT address the exporter must not reach (SSRF)? Handles
 *  IPv4, IPv6, and IPv4-mapped IPv6 (::ffff:127.0.0.1 is normalised to its v4 form before the check). */
function isPrivateAddress(ip: string): boolean {
  let v = ip.toLowerCase();
  const mapped = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(v);
  if (mapped) v = mapped[1]!;
  if (net.isIPv4(v)) {
    const [a, b] = v.split(".").map(Number) as [number, number];
    return (
      a === 0 || a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) // CGNAT
    );
  }
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

/**
 * SSRF guard: the rendered (semi-trusted) page must not fetch internal destinations or dangerous local
 * protocols. Subresource requests to loopback/private/link-local hosts, and file:/chrome:/etc, are aborted.
 */
export async function installNetworkGuard(page: Page): Promise<void> {
  await page.route("**/*", async (route) => {
    const req = route.request();
    let url: URL;
    try {
      url = new URL(req.url());
    } catch {
      return route.abort();
    }
    const proto = url.protocol;
    if (proto === "data:" || proto === "about:" || proto === "blob:") return route.continue();
    if (proto !== "http:" && proto !== "https:") return route.abort(); // file:/chrome:/chrome-extension:/view-source: …
    // Reject if ANY resolved address is private (blocks split-answer DNS rebinding). NOTE a residual TOCTOU
    // remains — Chromium re-resolves at connect time — so a hardened / multi-tenant deployment should also run
    // this exporter in a network namespace with no route to RFC1918 / 169.254/16 / 100.64/10 / ::1 / fc00::/7.
    // Acceptable here: ASA is a single-user local tool rendering its OWN generated HTML.
    try {
      const addrs = await lookup(url.hostname, { all: true, verbatim: true });
      if (addrs.length === 0 || addrs.some((a) => isPrivateAddress(a.address))) return route.abort();
    } catch {
      return route.abort();
    }
    return route.continue();
  });
}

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

const clampFps = (n: number): number => Math.max(1, Math.min(60, n));

/** Render HTML in headless Chromium and capture a PNG frame sequence. */
export async function captureHtmlFrames(html: string, opts: CaptureOptions = {}): Promise<CaptureResult> {
  const width = opts.width ?? 1280;
  const height = opts.height ?? 720;
  const fps = clampFps(opts.fps ?? 24);
  const durationMs = opts.durationMs ?? 2000;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await installNetworkGuard(page);
    await page.setContent(html, { waitUntil: "load" });
    await page.waitForTimeout(opts.settleMs ?? 300);
    const frameCount = Math.max(1, Math.round((durationMs / 1000) * fps));
    const interval = 1000 / fps;
    const frames: Buffer[] = [];
    for (let i = 0; i < frameCount; i++) {
      frames.push(await page.screenshot({ type: "png", animations: "allow" }));
      if (i < frameCount - 1) await page.waitForTimeout(interval);
    }
    return { frames, width, height, fps };
  } finally {
    await browser.close();
  }
}

/** Capture an asset FRAGMENT (a live snippet) to video by wrapping it in a minimal doc, then encoding. */
export async function captureFragmentToVideo(
  fragment: string,
  opts: CaptureOptions & VideoEncodeOptions & { background?: string } = {},
): Promise<VideoResult> {
  const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:${opts.background ?? "#000"};overflow:hidden}</style></head><body>${fragment}</body></html>`;
  const cap = await captureHtmlFrames(doc, opts);
  return encodePngFramesToVideo(cap.frames, { fps: cap.fps, ...opts });
}

/** Capture a full HTML page to video (the whole design, live). */
export async function captureHtmlToVideo(
  html: string,
  opts: CaptureOptions & VideoEncodeOptions = {},
): Promise<VideoResult> {
  const cap = await captureHtmlFrames(html, opts);
  return encodePngFramesToVideo(cap.frames, { fps: cap.fps, ...opts });
}

/** Print an HTML page to PDF via headless Chromium (deck-aware; the export-breadth path). */
export async function captureHtmlToPdf(
  html: string,
  opts: { width?: number; landscape?: boolean } = {},
): Promise<Buffer> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: opts.width ?? 1280, height: 900 } });
    await installNetworkGuard(page);
    await page.setContent(html, { waitUntil: "load" });
    await page.waitForTimeout(300);
    return await page.pdf({ printBackground: true, format: "A4", landscape: opts.landscape ?? false });
  } finally {
    await browser.close();
  }
}
