/**
 * The LumenShaders picture service — deterministic abstract material plates for V7 pages.
 *
 * Round 8's board failed exactly two pages, both on the same defect: a register spine suggested
 * Gallery/MediaSection, the context registered zero assets, the authors (correctly) refused to
 * invent asset ids, and the sections shipped as hatch-placeholder filler. Generation tools cannot
 * close that gap under plan-then-replay, because a generated asset's id exists only at runtime and
 * a blind plan cannot reference it.
 *
 * LumenShaders (vendor/lumenshaders, MIT) inverts that: every design is fully described by a compact
 * LMN1 share code, so the CODE is the asset — mintable at dump time, listable in the authoring
 * context, bindable by a blind plan, and rendered to pixels only when evidence is built. The engine
 * is dependency-free WebGL2 with an explicitly deterministic renderAt(phase), so the same code and
 * phase produce the same plate on every run.
 *
 * Palettes are derived from the page's own design-system tokens, not canned: the plates carry the
 * identity's ink, which is what keeps generated art from reading as stock.
 */
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, type Browser, type Page } from "playwright";

/** Mirrors vendor/lumenshaders js/main.js MODES order; the key is the shader family. */
export const LUMEN_MODES = [
  "chrome", "silk", "bloom", "aura", "rays", "halftone", "glyphs", "reeded", "mosaic",
] as const;
export type LumenMode = (typeof LUMEN_MODES)[number];

export interface LumenDesign {
  mode: LumenMode;
  /** 0..9999 — the only entropy; everything else is explicit. */
  seed: number;
  /** Five-hex palette: four inks plus background, "#rrggbb". */
  colors: [string, string, string, string, string];
  /** Sparse overrides of the shader's tuning parameters; unset keys keep upstream defaults. */
  tuning?: Partial<Record<(typeof LUMEN_SHARE_NUMS)[number], number>>;
}

/** Upstream P defaults and share-array order (main.js), pinned here; decodeDesign validates v3. */
export const LUMEN_SHARE_NUMS = [
  "hue", "sat", "exposure", "contrast",
  "scale", "complex", "warp", "flow", "stretch",
  "light", "gloss", "lightAngle", "irid", "glow",
  "grain", "cell", "lines", "ca", "vig", "soft",
  "travel", "loop",
] as const;
export const LUMEN_TUNING_DEFAULTS: Record<(typeof LUMEN_SHARE_NUMS)[number], number> = {
  hue: 0, sat: 1.1, exposure: 1.02, contrast: 1.05,
  scale: 1.4, complex: 4.5, warp: 1.0, flow: 0.4, stretch: 0.2,
  light: 1.3, gloss: 52, lightAngle: 235, irid: 0.35, glow: 0.3,
  grain: 0.05, cell: 90, lines: 60, ca: 0.08, vig: 0.2, soft: 1.0,
  travel: 0.6, loop: 6,
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/**
 * Builds the v3 share code decodeDesign() accepts. Kept byte-compatible with the upstream encoder:
 * [3, mode, seed, c1..c4, bg (hex sans #), aspect, ...SHARE_NUMS, synthOn, modeB, mixOp, blend,
 * genomeOn, ...12 genes]. A test drives a code through the real vendored decoder to pin this.
 */
export function encodeLumenDesign(design: LumenDesign): string {
  const mode = LUMEN_MODES.indexOf(design.mode);
  if (mode < 0) throw new Error(`Unknown LumenShaders mode "${design.mode}".`);
  if (!Number.isInteger(design.seed) || design.seed < 0 || design.seed > 9999) {
    throw new Error(`Lumen seed must be an integer in 0..9999; received ${design.seed}.`);
  }
  for (const color of design.colors) {
    if (!HEX_COLOR.test(color)) throw new Error(`Lumen colors must be #rrggbb; received "${color}".`);
  }
  const values = { ...LUMEN_TUNING_DEFAULTS, ...(design.tuning ?? {}) };
  const payload: unknown[] = [3, mode, design.seed, ...design.colors.map((color) => color.slice(1).toLowerCase()), "16:9"];
  for (const key of LUMEN_SHARE_NUMS) payload.push(Math.round(values[key] * 1000) / 1000);
  payload.push(0, 2, 0, 0.6, 0, ...[0, 0, 0.5, 3, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0]);
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `LMN1.${b64}`;
}

export interface LumenRenderRequest {
  code: string;
  width: number;
  height: number;
  /** Loop phase 0..1 of the deterministic still. */
  phase?: number;
  /**
   * webp by default: the renderer's data-URI budget is 1.4 MB per asset and 8 MB per page, and a
   * grain-bearing shader plate as PNG blows the per-asset cap at gallery sizes while the same plate
   * as WebP is a tenth of it. PNG remains for callers that need lossless.
   */
  format?: "webp" | "png";
  /** Lossy quality for webp; ignored for png. */
  quality?: number;
}

export interface LumenPictureServiceOptions {
  /** Directory containing the vendored app; defaults to vendor/lumenshaders next to the repo root. */
  vendorRoot?: string;
}

const DEFAULT_VENDOR_ROOT = fileURLToPath(new URL("../../../vendor/lumenshaders/", import.meta.url));

/**
 * Renders LMN1 codes to PNG buffers in one headless Chromium. Sequential by design: the vendored
 * engine owns one canvas, and determinism matters more than throughput at asset-catalog sizes.
 */
export class LumenPictureService {
  #vendorRoot: string;
  #browser: Browser | undefined;
  #page: Page | undefined;

  constructor(options: LumenPictureServiceOptions = {}) {
    this.#vendorRoot = options.vendorRoot ?? DEFAULT_VENDOR_ROOT;
  }

  async #ready(): Promise<Page> {
    if (this.#page) return this.#page;
    this.#browser = await chromium.launch();
    const page = await this.#browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(pathToFileURL(`${this.#vendorRoot}index.html`).href, { waitUntil: "load" });
    await page.waitForSelector("body.ready", { timeout: 20_000 });
    this.#page = page;
    return page;
  }

  async render(request: LumenRenderRequest): Promise<Buffer> {
    if (!request.code.startsWith("LMN1.")) throw new Error("Lumen render requires an LMN1 share code.");
    const page = await this.#ready();
    const format = request.format ?? "webp";
    const dataUrl = await page.evaluate(({ code, width, height, phase, mime, quality }) => {
      const scope = globalThis as unknown as {
        decodeDesign(code: string): boolean;
        Engine: { setSize(w: number, h: number): void; renderAt(phase: number): void; canvas(): HTMLCanvasElement };
      };
      if (!scope.decodeDesign(code)) return { error: "decodeDesign rejected the code" };
      scope.Engine.setSize(width, height);
      scope.Engine.renderAt(phase);
      return { image: scope.Engine.canvas().toDataURL(mime, quality) };
    }, {
      code: request.code, width: request.width, height: request.height,
      phase: request.phase ?? 0.25, mime: `image/${format}`, quality: request.quality ?? 0.9,
    });
    if ("error" in dataUrl) throw new Error(`LumenShaders refused "${request.code.slice(0, 24)}…": ${dataUrl.error}`);
    const prefix = `data:image/${format};base64,`;
    if (!dataUrl.image.startsWith(prefix)) throw new Error(`LumenShaders did not return ${format} image data.`);
    const base64 = dataUrl.image.slice(prefix.length);
    if (!base64) throw new Error("LumenShaders returned an empty image payload.");
    return Buffer.from(base64, "base64");
  }

  /**
   * Mean relative luminance (0..1) of the rendered plate. Palette heuristics cannot predict this —
   * a strand mode shades most of its ink toward black regardless of the ink hexes — and blind
   * authors choose scrims from the manifest, so the manifest's brightness claim must be measured.
   * Same code, same phase, same pixels: the measure is as deterministic as the render.
   */
  async measureLuminance(request: { code: string; phase?: number }): Promise<number> {
    if (!request.code.startsWith("LMN1.")) throw new Error("Lumen measurement requires an LMN1 share code.");
    const page = await this.#ready();
    const result = await page.evaluate(({ code, phase }) => {
      const scope = globalThis as unknown as {
        decodeDesign(code: string): boolean;
        Engine: { setSize(w: number, h: number): void; renderAt(phase: number): void; canvas(): HTMLCanvasElement };
      };
      if (!scope.decodeDesign(code)) return { error: "decodeDesign rejected the code" };
      scope.Engine.setSize(160, 90);
      scope.Engine.renderAt(phase);
      const canvas = scope.Engine.canvas();
      const flat = document.createElement("canvas");
      flat.width = 160; flat.height = 90;
      const context = flat.getContext("2d")!;
      context.drawImage(canvas, 0, 0, 160, 90);
      const { data } = context.getImageData(0, 0, 160, 90);
      // A 90th-percentile luminance, not a mean. Legibility is decided by the BRIGHTEST region a line
      // of copy crosses, not by the average of the whole plate: an r10 plate measured "predominantly
      // dark", advised a medium scrim, and its masthead eyebrow then read at 2.1:1 against a bright
      // passage covering a fifth of its footprint. The author had followed the engine's own advice
      // exactly. A histogram costs nothing here and answers the question actually being asked.
      const histogram = new Array<number>(256).fill(0);
      let pixels = 0;
      for (let index = 0; index < data.length; index += 4) {
        const luma = 0.2126 * data[index]! + 0.7152 * data[index + 1]! + 0.0722 * data[index + 2]!;
        const slot = Math.min(255, Math.max(0, Math.round(luma)));
        histogram[slot] = (histogram[slot] ?? 0) + 1;
        pixels += 1;
      }
      const target = pixels * 0.9;
      let seen = 0;
      let bucket = 0;
      for (; bucket < 256; bucket += 1) {
        seen += histogram[bucket] ?? 0;
        if (seen >= target) break;
      }
      return { luminance: Math.min(255, bucket) / 255 };
    }, { code: request.code, phase: request.phase ?? 0.25 });
    if ("error" in result) throw new Error(`LumenShaders refused "${request.code.slice(0, 24)}…": ${result.error}`);
    return result.luminance;
  }

  /**
   * Raw RGBA pixels of the rendered plate, downsampled. Mean luminance answers "is this bright";
   * palette coherence needs the colours themselves, so it needs the pixels. Same code, same phase,
   * same bytes — as deterministic as the render, which is what lets a gate stand on it.
   */
  async samplePixels(request: { code: string; phase?: number; width?: number; height?: number }): Promise<number[]> {
    if (!request.code.startsWith("LMN1.")) throw new Error("Lumen sampling requires an LMN1 share code.");
    const page = await this.#ready();
    const result = await page.evaluate(({ code, phase, width, height }) => {
      const scope = globalThis as unknown as {
        decodeDesign(code: string): boolean;
        Engine: { setSize(w: number, h: number): void; renderAt(phase: number): void; canvas(): HTMLCanvasElement };
      };
      if (!scope.decodeDesign(code)) return { error: "decodeDesign rejected the code" };
      scope.Engine.setSize(width, height);
      scope.Engine.renderAt(phase);
      const flat = document.createElement("canvas");
      flat.width = width; flat.height = height;
      const context = flat.getContext("2d")!;
      context.drawImage(scope.Engine.canvas(), 0, 0, width, height);
      return { pixels: Array.from(context.getImageData(0, 0, width, height).data) };
    }, {
      code: request.code,
      phase: request.phase ?? 0.25,
      width: request.width ?? 64,
      height: request.height ?? 36,
    });
    if ("error" in result) throw new Error(`LumenShaders refused "${request.code.slice(0, 24)}…": ${result.error}`);
    return result.pixels!;
  }

  async dispose(): Promise<void> {
    await this.#browser?.close();
    this.#browser = undefined;
    this.#page = undefined;
  }
}
