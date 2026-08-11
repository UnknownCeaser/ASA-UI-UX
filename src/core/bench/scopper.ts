/**
 * In-process Scopper client — spawns the scopper CLI (sibling repo) to render a cinemagraph loop.
 *
 * Like the svg-agent client, scopper is its own repo with its own deps (regl, a CPU backend), reached
 * via a child process. `scopper demo <scene>` / `scopper render <spec>` are DETERMINISTIC and NO-KEY
 * (CPU frame render), so the no-key hero path works with zero credentials — the same property the
 * Sanji recolor path relies on. We read the PNG frame sequence + spec.json (for fps) back.
 */

import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { MotionDocument, ScopperDemo } from "../design-system/projections/toScopperBrief.js";
import { runChild } from "./spawn.js";

// Per-command wall-clock budgets (ms). The scopper CLI had NO timeout — a wedged rig/decompose (fal 429
// storms, a hung child) pinned the vibe indefinitely. Budgets have >6x measured headroom (demo ~2.3s,
// subject ~27s, rig ~100s) and land on the caller's existing degrade path. A global override
// (ASA_SCOPPER_CLI_TIMEOUT_MS) wins when set.
const SCOPPER_CMD_TIMEOUT_MS: Record<string, number> = { render: 60_000, demo: 60_000, subject: 180_000, rig: 600_000 };
function scopperTimeout(command: string): number {
  const override = Number(process.env["ASA_SCOPPER_CLI_TIMEOUT_MS"]);
  if (Number.isFinite(override) && override > 0) return override;
  return SCOPPER_CMD_TIMEOUT_MS[command] ?? 60_000;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
// Default to the conventional sibling-checkout layout; SCOPPER_DIR overrides it.
const DEFAULT_SCOPPER_DIR = resolve(__dirname, "../../../../../scopper");

export interface ScopperClientOptions {
  scopperDir?: string;
}

export interface CinemagraphRender {
  /** PNG frame buffers of the seamless loop (subsampled to maxFrames). */
  frames: Buffer[];
  /** Effective fps after subsampling (loop duration preserved). */
  fps: number;
  /** The MotionSpec JSON text (the editable source). */
  spec: string;
}

export interface RenderCinemagraphOptions {
  demo: ScopperDemo;
  /**
   * An authored MotionDocument to render via `cli.ts render <spec.json>` INSTEAD of the demo scene.
   * When present the client persists it to a temp .json and renders it; on ANY error (invalid spec,
   * render failure, missing scopper) it FALLS BACK to the `demo <name>` path — the vibe never throws.
   */
  spec?: MotionDocument;
  /** Square render size in px (smaller = lighter inlined widget). Default 360. */
  size?: number;
  /** Cap on inlined frames (size/smoothness tradeoff); fps scales to preserve duration. Default 48. */
  maxFrames?: number;
  /** Asset-revision compilation must never substitute an unrelated demo when authored IR fails. */
  failClosed?: boolean;
}

/** W4(c): options for the per-part rigged-subject cinemagraph (decompose → ingest → rig → render). */
export interface RenderSubjectCinemagraphOptions {
  /** LOCAL path to the hero still (readable by the scopper CLI's readFileSync) — the subject to decompose. */
  heroPath: string;
  /** Square render size hint (informational; the subject render uses the hero's own dimensions). */
  size?: number;
  /** Cap on inlined frames; fps scales to preserve duration. Default 48. */
  maxFrames?: number;
}

/** Options for exporting a BROWSER rig bundle (decompose → exportRigBundle) for the interactive runtime. */
export interface ExportRigOptions {
  /** LOCAL path to the subject still (a fal-generated character) the scopper CLI decomposes. */
  heroPath: string;
  /** Decompose backend (fal|replicate|synthetic). Omit → the scopper CLI's env default. A real backend
   *  is needed to decompose an arbitrary photo; synthetic only handles flat colour-keyed creatures. */
  backend?: string;
  /** Bones per floppy part (the chain length → curl smoothness). Default 6 in the CLI. */
  bones?: number;
  /** Comma-separated part prompts (e.g. "wing,tail,head,body,leg,horn"). Omit → the CLI default set. */
  prompts?: string;
}

export interface ScopperClient {
  renderCinemagraph(opts: RenderCinemagraphOptions): Promise<CinemagraphRender>;
  /**
   * W4(c) OPT-IN: decompose a hero still into named parts and render a per-part-animated cinemagraph via
   * `cli.ts subject <hero> --out <dir>`. THROWS on any failure (no hero, decompose < 2 parts, render
   * error, missing scopper) so the caller degrades to the living-photo / synth path — never throws the
   * vibe. Optional so a caller can feature-detect it; only wired when the rig provider is opted in.
   */
  renderSubjectCinemagraph?(opts: RenderSubjectCinemagraphOptions): Promise<CinemagraphRender>;
  /**
   * Decompose a subject still into parts and export a BROWSER rig bundle (parsed JSON) for the interactive
   * Pixi runtime — the cursor-following character path. THROWS on any failure (no subject, decompose < 2
   * parts, missing scopper) so the caller degrades. Optional so callers can feature-detect it.
   */
  exportRig?(opts: ExportRigOptions): Promise<unknown>;
}

/** Shape of the /render response from the headless scopper service (base64 PNG frames + fps + spec text). */
interface HttpRenderResponse {
  frames: string[];
  fps: number;
  spec: string;
}

function isHttpRenderResponse(v: unknown): v is HttpRenderResponse {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return (
    Array.isArray(o.frames) &&
    o.frames.every((f) => typeof f === "string") &&
    typeof o.fps === "number" &&
    o.fps > 0 &&
    typeof o.spec === "string"
  );
}

/**
 * Render an authored MotionDocument via the warm headless scopper service (POST /render). Returns the
 * exact CinemagraphRender shape — base64 PNG strings are decoded back into Buffer[]. Throws on any
 * network/timeout/non-200/malformed-response failure so the caller falls back to the local spawn path.
 * This path pays NO per-call tsx cold-start (the service holds the engine warm).
 */
async function renderViaHttp(
  spec: MotionDocument,
  maxFrames: number,
  serviceUrl: string,
  timeoutMs = 30_000,
): Promise<CinemagraphRender> {
  const url = `${serviceUrl.replace(/\/+$/, "")}/render`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ spec, maxFrames }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`scopper service ${res.status} ${res.statusText}`);
    const body: unknown = await res.json();
    if (!isHttpRenderResponse(body)) throw new Error("scopper service returned a malformed render response");
    if (body.frames.length === 0) throw new Error("scopper service returned no frames");
    // base64 → Buffer[]; fps + spec preserved exactly. Return shape is bit-for-bit the spawn path's.
    return { frames: body.frames.map((f) => Buffer.from(f, "base64")), fps: body.fps, spec: body.spec };
  } finally {
    clearTimeout(timer);
  }
}

export function createInProcessScopperClient(opts: ScopperClientOptions = {}): ScopperClient {
  const scopperDir = opts.scopperDir ?? process.env.SCOPPER_DIR ?? DEFAULT_SCOPPER_DIR;
  // When set, the spec path POSTs to the warm service FIRST; on any failure it falls back to spawn.
  const serviceUrl = process.env.SCOPPER_SERVICE_URL;

  function runCli(args: string[]): Promise<string> {
    const command = args[0] ?? "?";
    // Inherit process.env (SCOPPER_DECOMPOSE_BACKEND + FAL_KEY flow through). runChild spawns detached +
    // group-kills on timeout so a hung decompose grandchild can't leak.
    return runChild("npx", ["tsx", join(scopperDir, "cli.ts"), ...args], {
      cwd: scopperDir,
      timeoutMs: scopperTimeout(command),
      label: `scopper ${command}`,
    });
  }

  // Collect the PNG frame sequence + spec.json from an output dir into the return shape. Subsamples
  // to maxFrames by stride and scales fps so the loop's wall-clock duration is preserved.
  async function collect(dir: string, maxFrames: number): Promise<CinemagraphRender> {
    const names = (await readdir(dir)).filter((n) => /^frame_\d+\.png$/.test(n)).sort();
    if (names.length === 0) throw new Error("scopper produced no frames");

    let specFps = 30;
    try {
      const spec = JSON.parse(await readFile(join(dir, "spec.json"), "utf8")) as { loop?: { fps?: number } };
      if (spec.loop?.fps && spec.loop.fps > 0) specFps = spec.loop.fps;
    } catch {
      /* default fps */
    }

    const stride = Math.max(1, Math.ceil(names.length / maxFrames));
    const kept = names.filter((_, i) => i % stride === 0);
    const frames = await Promise.all(kept.map((n) => readFile(join(dir, n))));
    const fps = Math.max(1, Math.round(specFps / stride));

    const specText = await readFile(join(dir, "spec.json"), "utf8").catch(() => "{}");
    return { frames, fps, spec: specText };
  }

  // Render an authored MotionDocument via `cli.ts render <spec.json>`. Persists the spec to a temp
  // .json in the out dir, renders it, and collects the frames. Throws on any failure (the caller
  // falls back to the demo path).
  async function renderSpec(spec: MotionDocument, maxFrames: number): Promise<CinemagraphRender> {
    const dir = await mkdtemp(join(tmpdir(), "asa-scopper-"));
    try {
      const specPath = join(dir, "input.json");
      await writeFile(specPath, JSON.stringify(spec, null, 2), "utf8");
      // `render` reads size from the spec's source width/height (not a --size flag), so we don't pass it.
      await runCli(["render", specPath, "--out", dir]);
      return await collect(dir, maxFrames);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  // Render a deterministic no-key demo scene (the fallback / no-spec path).
  async function renderDemo(demo: ScopperDemo, size: number, maxFrames: number): Promise<CinemagraphRender> {
    const dir = await mkdtemp(join(tmpdir(), "asa-scopper-"));
    try {
      await runCli(["demo", demo, "--out", dir, "--size", String(size)]);
      return await collect(dir, maxFrames);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  // W4(c): decompose a hero into named parts → per-part-animated cinemagraph via `cli.ts subject`. The
  // CLI exits non-zero when the hero doesn't decompose into ≥2 parts (a real photo under the synthetic
  // colour-keyed backend), which runCli rejects → the caller degrades. Deterministic + no-key (CPU).
  async function renderSubject(heroPath: string, maxFrames: number): Promise<CinemagraphRender> {
    const dir = await mkdtemp(join(tmpdir(), "asa-scopper-"));
    try {
      // --frames 45 (integer 9fps over the 5s loop): scopper renders 45 frames instead of 150, ASA keeps
      // ~38 anyway — a ~3x CPU cut with no shipped-quality change. 45 is divisible by the 5s duration so
      // fps stays integer (no round(9.6)→10 drift).
      await runCli(["subject", heroPath, "--out", dir, "--frames", "45"]);
      return await collect(dir, maxFrames);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  // Decompose a subject → export a browser rig bundle via `cli.ts rig <hero> --out <bundle.json>`. The
  // spawned CLI inherits process.env, so SCOPPER_DECOMPOSE_BACKEND + FAL_KEY flow through. Rejects on any
  // failure (< 2 parts, missing scopper) → the caller degrades. Returns the parsed bundle JSON.
  async function exportRig(o: ExportRigOptions): Promise<unknown> {
    const dir = await mkdtemp(join(tmpdir(), "asa-scopper-rig-"));
    try {
      // Normalize the subject to a PNG the scopper CLI can decode (fal stills are commonly JPEG/webp;
      // scopper's decoder is PNG-only → "unrecognised content at end of stream" otherwise).
      const img = await loadImage(o.heroPath);
      const cv = createCanvas(img.width, img.height);
      cv.getContext("2d").drawImage(img, 0, 0);
      const pngPath = join(dir, "subject.png");
      await writeFile(pngPath, cv.toBuffer("image/png"));

      const outPath = join(dir, "rig.bundle.json");
      const args = ["rig", pngPath, "--out", outPath];
      if (o.backend) args.push("--backend", o.backend);
      if (o.bones) args.push("--bones", String(o.bones));
      if (o.prompts) args.push("--prompts", o.prompts);
      await runCli(args);
      return JSON.parse(await readFile(outPath, "utf8"));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  return {
    async renderSubjectCinemagraph(o: RenderSubjectCinemagraphOptions): Promise<CinemagraphRender> {
      // No HTTP transport for the subject path yet (the warm service exposes /render, not /subject);
      // always spawn the deterministic CLI. Rejection here is intentional — the caller degrades.
      return renderSubject(o.heroPath, o.maxFrames ?? 48);
    },
    exportRig,
    async renderCinemagraph(o: RenderCinemagraphOptions): Promise<CinemagraphRender> {
      const size = o.size ?? 360;
      const maxFrames = o.maxFrames ?? 48;
      // Spec path when authored — render the full MotionDocument. Fallback chain:
      //   (1) HTTP renderViaHttp  — the warm service, when SCOPPER_SERVICE_URL is set (no tsx cold-start)
      //   (2) local renderSpec    — spawn the CLI (service unset OR any HTTP failure)
      //   (3) renderDemo          — a bad/unrenderable spec still yields a hero (degrade, never throw)
      if (o.spec) {
        if (serviceUrl) {
          try {
            return await renderViaHttp(o.spec, maxFrames, serviceUrl);
          } catch (err) {
            console.error("[asa] scopper HTTP render failed; falling back to local spawn:", err instanceof Error ? err.message : err);
          }
        }
        try {
          return await renderSpec(o.spec, maxFrames);
        } catch (err) {
          if (o.failClosed) throw err;
          console.error("[asa] scopper spec render failed; falling back to demo scene:", err instanceof Error ? err.message : err);
        }
      }
      return renderDemo(o.demo, size, maxFrames);
    },
  };
}
