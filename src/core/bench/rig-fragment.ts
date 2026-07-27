/**
 * Interactive rig fragment (ASA V5) — embed a Scopper rig bundle + the browser runtime as a self-
 * contained HTML block, mirroring the mirror-hero / cinemagraph fragment pattern. A <div> host + an
 * inline module that IS the rig-runtime (which imports PixiJS from a CDN) and mounts the bundle. The
 * bundle (PNG-textured, ~150–300KB) inlines directly; the runtime is the sibling scopper repo's
 * web/rig-runtime/rig-runtime.mjs, read once and cached.
 *
 * The result is the cursor-following, hover-flapping character the fal→decompose→Scopper-rig pipeline
 * produces — organic MESH deformation (reuses Scopper's LBS), with reduced-motion + no-WebGL fallbacks
 * handled inside the runtime.
 */

import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
// Default to the conventional sibling-checkout layout; SCOPPER_RIG_RUNTIME_PATH overrides it.
const RUNTIME_PATH =
  process.env.SCOPPER_RIG_RUNTIME_PATH ??
  resolve(__dirname, "../../../../../scopper/web/rig-runtime/rig-runtime.mjs");

let runtimeSrcCache: string | null = null;

/** Read the rig-runtime source once (it's inlined into every fragment). Overridable for tests. */
export async function loadRigRuntimeSource(path: string = RUNTIME_PATH): Promise<string> {
  if (runtimeSrcCache == null) runtimeSrcCache = await readFile(path, "utf8");
  return runtimeSrcCache;
}

/** Validate a hex for a double-quoted CSS/attr context (defensive; the bg is token-derived). */
function safeHex(hex: string, fallback = "#0b0e1a"): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(hex.trim()) ? hex.trim() : fallback;
}

export interface RigFragmentOptions {
  /** Unique id (drives the host id + scoping). */
  id: string;
  /** The parsed rig bundle JSON (from ScopperClient.exportRig). */
  bundle: unknown;
  /** Background hex (ignored when transparent). Default #0b0e1a. */
  bg?: string;
  /** Render over page content (Pixi alpha) instead of a solid block. Default false. */
  transparent?: boolean;
  /** CSS aspect-ratio value (e.g. "16 / 9"). Omit → a fixed `height`. */
  aspectCss?: string;
  /** Fixed height in px when `aspectCss` is absent. Default 460. */
  height?: number;
  /** Accessible label. */
  label?: string;
}

/**
 * Build an embeddable interactive-rig fragment. Pure w.r.t. its inputs (the runtime source is read from
 * disk once). The bundle JSON is `<`-escaped so no string field can break out of the inline module.
 */
export async function buildRigFragment(opts: RigFragmentOptions): Promise<string> {
  const runtimeSrc = await loadRigRuntimeSource();
  const cid = `asa-rig-${opts.id}`;
  const label = (opts.label ?? "interactive character").replace(/[<>&"]/g, "");
  const bg = safeHex(opts.bg ?? "#0b0e1a");
  const sizing = opts.aspectCss
    ? `width:100%;aspect-ratio:${opts.aspectCss}`
    : `width:100%;height:${opts.height && opts.height > 0 ? Math.round(opts.height) : 460}px;max-height:80vh`;
  const bgStyle = opts.transparent ? "" : `;background:${bg}`;
  const mountOpts = opts.transparent ? `{background:'transparent'}` : `{background:${JSON.stringify(bg)}}`;
  // base64 (PNG textures + mesh numbers) can't contain '<'; escape defensively for any string fields.
  const bundleJson = JSON.stringify(opts.bundle).replace(/</g, "\\u003c");

  return `<div class="asa-rig" id="${cid}" role="img" aria-label="${label}" style="position:relative;${sizing};overflow:hidden;line-height:0${bgStyle}">
<script type="module">
${runtimeSrc}
const __RIG=${bundleJson};
mountRig(document.getElementById(${JSON.stringify(cid)}),__RIG,${mountOpts}).catch(function(e){console.error('[asa] rig mount failed',e);});
</script>
</div>`;
}
