import { createInProcessBenchClient } from "../bench/inprocess.js";
import { generateAsciiMotion } from "../bench/ascii.js";
import { createInProcessScopperClient, type ScopperClient } from "../bench/scopper.js";
import { encodeTextFramesToGif } from "../assets/encode-gif.js";
import { encodePngFramesToVideo } from "../assets/encode-video.js";
import { MONO_STACK } from "../assets/rasterize.js";
import type { BenchClient } from "../bench/client.js";
import type { MotionDocument, ScopperDemo } from "../design-system/projections/toScopperBrief.js";
import type { AsaAssetSourceRenderer } from "../commands/asa-command-service.js";

const HEX = /^#[a-fA-F0-9]{6}$/;
const SCOPPER_DEMOS = new Set<ScopperDemo>(["tree", "pond", "flame", "reactive", "kenburns", "trackpulse", "embers", "reaction", "fluids", "rig"]);

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be a JSON object.`);
  return value as Record<string, unknown>;
}

function finite(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

function paletteColor(source: Record<string, unknown>, names: string[], fallback: string): string {
  const palette = source.palette && typeof source.palette === "object" && !Array.isArray(source.palette)
    ? source.palette as Record<string, unknown> : {};
  for (const name of names) if (typeof palette[name] === "string" && HEX.test(palette[name])) return palette[name];
  return fallback;
}

function renderAscii(source: Record<string, unknown>): { bytes: Buffer; mimeType: "image/gif" } {
  if (source.kind !== undefined && source.kind !== "ascii") throw new Error("ASCII source kind must be ascii.");
  if (typeof source.text !== "string" || source.text.trim().length < 1 || source.text.length > 240) {
    throw new Error("Editable ASCII source requires 1–240 characters of text.");
  }
  const effect = source.effect === "glitch" ? "glitch" : source.effect === "typewriter" ? "typewriter" : null;
  if (!effect) throw new Error("Editable ASCII source effect must be typewriter or glitch.");
  const geometry = source.geometry === undefined ? {} : record(source.geometry, "ASCII geometry");
  const frameCount = Math.round(finite(geometry.frames ?? source.frames, 36, 8, 72));
  const fps = Math.round(finite(geometry.fps ?? source.fps, 12, 1, 24));
  const fontSize = Math.round(finite(geometry.fontSize ?? source.fontSize, 32, 12, 72));
  const seed = Math.round(finite(source.seed, 1, 0, 0xffff_ffff));
  const frames = generateAsciiMotion(source.text, { effect, frames: frameCount, seed });
  const rendered = encodeTextFramesToGif(frames, {
    fg: paletteColor(source, ["accent", "fg", "foreground"], "#33ff66"),
    background: paletteColor(source, ["bg", "background"], "#000000"),
    fontFamily: MONO_STACK,
    fontSize,
    fps,
    transparent: source.transparent !== false,
    maxColors: 64,
  });
  return { bytes: rendered.buffer, mimeType: "image/gif" };
}

function assertSafeMotionValue(value: unknown, depth = 0): void {
  if (depth > 16) throw new Error("Scopper source exceeds the maximum nesting depth.");
  if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Scopper source contains a non-finite number.");
  if (typeof value === "string" && (value.length > 4_000 || /(?:https?:\/\/|javascript:|<script\b)/i.test(value))) {
    throw new Error("Scopper source contains remote, executable, or oversized text.");
  }
  if (Array.isArray(value)) {
    if (value.length > 1_000) throw new Error("Scopper source contains an oversized array.");
    value.forEach((item) => assertSafeMotionValue(item, depth + 1));
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (/^(?:src|url|href|path|filesystemPath|script|html|javascript)$/i.test(key)) throw new Error(`Scopper source contains forbidden field ${key}.`);
      assertSafeMotionValue(item, depth + 1);
    }
  }
}

function parseMotionSource(source: Record<string, unknown>): { spec: MotionDocument; demo: ScopperDemo } {
  const raw = source.spec === undefined ? source : record(source.spec, "Scopper spec");
  assertSafeMotionValue(raw);
  const sourceNode = record(raw.source, "Scopper source");
  const synth = record(sourceNode.synth, "Scopper synth source");
  if (!new Set(["tree", "foliage", "ripplePond", "flame"]).has(String(synth.kind))) throw new Error("Scopper revisions require a certified synth source.");
  const width = sourceNode.width;
  const height = sourceNode.height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || Number(width) < 64 || Number(width) > 640 || Number(height) < 64 || Number(height) > 640) {
    throw new Error("Scopper source dimensions must be integer pixels in the 64–640 range.");
  }
  const loop = record(raw.loop, "Scopper loop");
  if (typeof loop.durationSec !== "number" || !Number.isFinite(loop.durationSec) || loop.durationSec < 0.25 || loop.durationSec > 10) throw new Error("Scopper loop duration must be 0.25–10 seconds.");
  if (loop.fps !== undefined && (!Number.isInteger(loop.fps) || Number(loop.fps) < 1 || Number(loop.fps) > 30)) throw new Error("Scopper loop fps must be an integer from 1–30.");
  if (!Array.isArray(raw.layers) || raw.layers.length < 1 || raw.layers.length > 32) throw new Error("Scopper source requires 1–32 governed layers.");
  const spec = structuredClone(raw) as unknown as MotionDocument;
  const bg = paletteColor(source, ["bg", "background"], "");
  if (bg) spec.background = { kind: "hex", value: bg };
  const requestedDemo = typeof source.demo === "string" ? source.demo as ScopperDemo : "tree";
  return { spec, demo: SCOPPER_DEMOS.has(requestedDemo) ? requestedDemo : "tree" };
}

async function renderScopper(source: Record<string, unknown>, scopper: ScopperClient): Promise<{ bytes: Buffer; mimeType: "video/mp4" }> {
  const { spec, demo } = parseMotionSource(source);
  const rendered = await scopper.renderCinemagraph({ spec, demo, maxFrames: 24, failClosed: true });
  const video = await encodePngFramesToVideo(rendered.frames, { fps: rendered.fps, format: "mp4", crf: 25 });
  return { bytes: video.buffer, mimeType: "video/mp4" };
}

/** Certified deterministic renderers for every editable Workbench asset family. Inputs remain local,
 * bounded, executable-free IR; motion compilation never invokes a model or follows a source URL. */
export function createWorkbenchAssetSourceRenderer(options: { bench?: BenchClient; scopper?: ScopperClient } = {}): AsaAssetSourceRenderer {
  const bench = options.bench ?? createInProcessBenchClient();
  const scopper = options.scopper ?? createInProcessScopperClient();
  return async ({ asset, source, operation }) => {
    if (operation.type === "regenerateRegions") {
      throw new Error("Selective region regeneration requires a client-authored replacement operation; deterministic compilation cannot invent region geometry.");
    }
    if (asset.tool === "sanji" || asset.tool === "picasso") {
      return { bytes: await bench.recolorFromIr(JSON.stringify(source)), mimeType: "image/svg+xml" };
    }
    if (asset.tool === "ascii") return renderAscii(source);
    if (asset.tool === "scopper") return renderScopper(source, scopper);
    throw new Error(`Editable asset tool ${String(asset.tool)} is not render-certified.`);
  };
}
