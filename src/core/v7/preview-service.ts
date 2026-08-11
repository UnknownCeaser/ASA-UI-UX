import { createCanvas, loadImage } from "@napi-rs/canvas";
import { createHash } from "node:crypto";
import { chromium, type Browser } from "playwright";
import { installNetworkGuard } from "../assets/capture-html.js";
import { V7_VISUAL_VIEWPORTS, type V7VisualViewportId } from "./visual-evidence.js";

export interface V7PreviewDiagnostic {
  viewport: V7VisualViewportId;
  code: "overflow" | "clipping" | "contrast" | "alignment" | "glyph" | "responsive" | "capture";
  severity: "warning" | "error";
  message: string;
  nodeId?: string;
}

export interface V7PreviewResult {
  mimeType: "image/png";
  image: Buffer;
  bytes: number;
  digest: string;
  diagnostics: V7PreviewDiagnostic[];
  viewports: typeof V7_VISUAL_VIEWPORTS;
}

export interface V7NodeInspection {
  nodeId: string;
  viewport: V7VisualViewportId;
  mimeType: "image/png";
  image: Buffer;
  bytes: number;
  box: { x: number; y: number; width: number; height: number };
  computed: { position: string; overflow: string; zIndex: string; transform: string; clipPath: string; opacity: string };
  diagnostics: V7PreviewDiagnostic[];
}

export interface V7PreviewEngine {
  preview(html: string, signal?: AbortSignal): Promise<V7PreviewResult>;
  inspect(html: string, nodeId: string, viewportId: V7VisualViewportId, signal?: AbortSignal): Promise<V7NodeInspection>;
}

export class V7PreviewCancelledError extends Error {
  constructor() { super("Visual capture was cancelled."); this.name = "V7PreviewCancelledError"; }
}

function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new V7PreviewCancelledError();
}

type BrowserPreviewAudit = {
  visibleNodeIds: string[];
  replacementGlyph: boolean;
  contrastIssues: Array<{ nodeId?: string; ratio: number; threshold: number }>;
  alignmentIssues: Array<{ nodeId?: string; left: number; right: number }>;
};

// String source avoids build-tool helper references (for example esbuild's `__name`) leaking into
// Playwright's browser realm. Keep this self-contained: no server closures or ambient tenant data.
const PREVIEW_AUDIT_SCRIPT = String.raw`(() => {
  const parse = (value) => {
    const match = value.match(/rgba?\((\d+(?:\.\d+)?)[, ]+(\d+(?:\.\d+)?)[, ]+(\d+(?:\.\d+)?)(?:[, /]+(\d+(?:\.\d+)?))?\)/);
    return match ? [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])] : null;
  };
  const channel = (value) => { const normalized = value / 255; return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4; };
  const luminance = (value) => 0.2126 * channel(value[0]) + 0.7152 * channel(value[1]) + 0.0722 * channel(value[2]);
  const contrast = (a, b) => { const values = [luminance(a), luminance(b)].sort((left, right) => right - left); return (values[0] + 0.05) / (values[1] + 0.05); };
  const background = (element) => {
    let current = element;
    while (current) {
      const parsed = parse(getComputedStyle(current).backgroundColor);
      if (parsed && parsed[3] >= 0.98) return parsed;
      current = current.parentElement;
    }
    return [255, 255, 255, 1];
  };
  const contrastIssues = [];
  for (const element of Array.from(document.querySelectorAll("body *"))) {
    if (!Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent && node.textContent.trim())) continue;
    const style = getComputedStyle(element); const rect = element.getBoundingClientRect();
    if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0 || rect.width < 1 || rect.height < 1) continue;
    const foreground = parse(style.color); const backdrop = background(element);
    if (!foreground || !backdrop || foreground[3] < 0.98) continue;
    const size = Number.parseFloat(style.fontSize); const bold = Number.parseInt(style.fontWeight, 10) >= 700;
    const threshold = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5; const ratio = contrast(foreground, backdrop);
    if (ratio + 0.01 < threshold && contrastIssues.length < 20) {
      const nodeId = element.closest("[data-asa-node]")?.getAttribute("data-asa-node");
      contrastIssues.push(Object.assign({ ratio, threshold }, nodeId ? { nodeId } : {}));
    }
  }
  const alignmentIssues = Array.from(document.querySelectorAll("[data-asa-node]")).flatMap((element) => {
    const rect = element.getBoundingClientRect(); const nodeId = element.getAttribute("data-asa-node");
    return rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1)
      ? [Object.assign({ left: rect.left, right: rect.right }, nodeId ? { nodeId } : {})] : [];
  }).slice(0, 20);
  const visibleNodeIds = Array.from(document.querySelectorAll("[data-asa-node]")).filter((element) => {
    const rect = element.getBoundingClientRect(); const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
  }).map((element) => element.getAttribute("data-asa-node")).filter(Boolean);
  return { visibleNodeIds, replacementGlyph: document.body.innerText.includes("\uFFFD"), contrastIssues, alignmentIssues };
})()`;

/** One warm browser per process; every operation gets a fresh isolated context and the network guard. */
export class V7PreviewService implements V7PreviewEngine {
  #browser: Promise<Browser> | null = null;
  private browser(): Promise<Browser> { return this.#browser ??= chromium.launch(); }

  async preview(html: string, signal?: AbortSignal): Promise<V7PreviewResult> {
    throwIfCancelled(signal);
    const browser = await this.browser();
    throwIfCancelled(signal);
    const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", locale: "en-CA", timezoneId: "UTC" });
    let closing: Promise<void> | null = null;
    const closeContext = (): Promise<void> => closing ??= context.close().catch(() => undefined);
    const cancel = () => { void closeContext(); };
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      throwIfCancelled(signal);
      const page = await context.newPage();
      await installNetworkGuard(page);
      const captures: Buffer[] = [];
      const diagnostics: V7PreviewDiagnostic[] = [];
      const visibleNodes = new Map<V7VisualViewportId, Set<string>>();
      for (const viewport of V7_VISUAL_VIEWPORTS) {
        throwIfCancelled(signal);
        await page.setViewportSize(viewport);
        await page.setContent(html, { waitUntil: "load" });
        await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
        await page.evaluate(async () => { await document.fonts?.ready; window.scrollTo(0, 0); });
        const overflow = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
        if (overflow.width > overflow.viewport + 1) diagnostics.push({ viewport: viewport.id, code: "overflow", severity: "error", message: `Document width ${overflow.width}px exceeds ${overflow.viewport}px viewport.` });
        const audit = await page.evaluate(PREVIEW_AUDIT_SCRIPT) as BrowserPreviewAudit;
        visibleNodes.set(viewport.id, new Set(audit.visibleNodeIds));
        if (audit.replacementGlyph) diagnostics.push({ viewport: viewport.id, code: "glyph", severity: "error", message: "Rendered text contains the Unicode replacement glyph." });
        for (const issue of audit.contrastIssues) diagnostics.push({ viewport: viewport.id, code: "contrast", severity: "warning",
          ...(issue.nodeId ? { nodeId: issue.nodeId } : {}), message: `Text contrast ${issue.ratio.toFixed(2)}:1 is below ${issue.threshold}:1.` });
        for (const issue of audit.alignmentIssues) diagnostics.push({ viewport: viewport.id, code: "alignment", severity: "error",
          ...(issue.nodeId ? { nodeId: issue.nodeId } : {}), message: `Node spans x=${issue.left.toFixed(1)}–${issue.right.toFixed(1)} outside the ${viewport.width}px viewport.` });
        captures.push(await page.screenshot({ type: "png", animations: "disabled", fullPage: false }));
      }
      const allNodeIds = new Set([...visibleNodes.values()].flatMap((ids) => [...ids]));
      for (const nodeId of allNodeIds) {
        const missing = V7_VISUAL_VIEWPORTS.filter((viewport) => !visibleNodes.get(viewport.id)?.has(nodeId));
        if (missing.length > 0 && missing.length < V7_VISUAL_VIEWPORTS.length) diagnostics.push({ viewport: missing[0]!.id,
          nodeId, code: "responsive", severity: "warning", message: `Node is absent at ${missing.map((viewport) => viewport.id).join(", ")} but visible in another certified viewport.` });
      }
      const gutter = 16;
      const targetHeight = 720;
      const widths = V7_VISUAL_VIEWPORTS.map((viewport) => Math.round(viewport.width * targetHeight / viewport.height));
      const canvas = createCanvas(widths.reduce((sum, width) => sum + width, 0) + gutter * 4, targetHeight + gutter * 2);
      const draw = canvas.getContext("2d");
      draw.fillStyle = "#e8e8e8"; draw.fillRect(0, 0, canvas.width, canvas.height);
      let x = gutter;
      for (let index = 0; index < captures.length; index++) {
        const image = await loadImage(captures[index]!);
        draw.drawImage(image, x, gutter, widths[index]!, targetHeight);
        x += widths[index]! + gutter;
      }
      const image = canvas.encodeSync("png");
      throwIfCancelled(signal);
      if (image.byteLength > 4_000_000) throw new Error("Preview contact sheet exceeds the 4 MB MCP limit.");
      return { mimeType: "image/png", image, bytes: image.byteLength,
        digest: `sha256:${createHash("sha256").update(image).digest("hex")}`, diagnostics, viewports: V7_VISUAL_VIEWPORTS };
    } catch (error) {
      if (signal?.aborted) throw new V7PreviewCancelledError();
      throw error;
    } finally {
      signal?.removeEventListener("abort", cancel);
      await closeContext();
    }
  }

  async inspect(html: string, nodeId: string, viewportId: V7VisualViewportId, signal?: AbortSignal): Promise<V7NodeInspection> {
    throwIfCancelled(signal);
    const viewport = V7_VISUAL_VIEWPORTS.find((candidate) => candidate.id === viewportId);
    if (!viewport) throw new Error(`Unknown viewport ${viewportId}.`);
    const context = await (await this.browser()).newContext({ reducedMotion: "reduce", serviceWorkers: "block" });
    let closing: Promise<void> | null = null;
    const closeContext = (): Promise<void> => closing ??= context.close().catch(() => undefined);
    const cancel = () => { void closeContext(); };
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      throwIfCancelled(signal);
      const page = await context.newPage();
      await installNetworkGuard(page);
      await page.setViewportSize(viewport);
      await page.setContent(html, { waitUntil: "load" });
      const escapedNodeId = nodeId.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
      const locator = page.locator(`[data-asa-node="${escapedNodeId}"]`);
      if (await locator.count() !== 1) throw new Error(`Node ${nodeId} is not uniquely renderable.`);
      const box = await locator.boundingBox();
      if (!box) throw new Error(`Node ${nodeId} has no rendered box.`);
      const computed = await locator.evaluate((element) => {
        const style = getComputedStyle(element);
        return { position: style.position, overflow: style.overflow, zIndex: style.zIndex, transform: style.transform, clipPath: style.clipPath, opacity: style.opacity };
      });
      const image = await locator.screenshot({ type: "png", animations: "disabled" });
      throwIfCancelled(signal);
      if (image.byteLength > 2_000_000) throw new Error("Node crop exceeds the 2 MB MCP limit.");
      const diagnostics: V7PreviewDiagnostic[] = [];
      if (box.x < -1 || box.x + box.width > viewport.width + 1) diagnostics.push({ viewport: viewport.id, nodeId, code: "clipping", severity: "error", message: "Node crosses the horizontal viewport boundary." });
      return { nodeId, viewport: viewport.id, mimeType: "image/png", image, bytes: image.byteLength, box, computed, diagnostics };
    } catch (error) {
      if (signal?.aborted) throw new V7PreviewCancelledError();
      throw error;
    } finally {
      signal?.removeEventListener("abort", cancel);
      await closeContext();
    }
  }

  async close(): Promise<void> { if (this.#browser) await (await this.#browser).close(); this.#browser = null; }
}
