/**
 * ASA V5 — asset DELIVERY format.
 *
 * "editable" ships the bench asset as its live IR (the coloured ASCII <pre>, the inline SVG). "raster"
 * compiles the same asset to a single image (WebP <img>, see assets/rasterize.ts) — one GPU-composited node
 * instead of a glyph field. This is a DELIVERY concern, not authoring: the workbench always re-resolves an
 * asset from the design system's tokens, so the committed identity stays re-themeable either way.
 *
 * Default is "editable", and it should almost always stay there. MEASURED: the ascii engine already
 * run-length-compresses the <pre> (a 150×51 source-colour vista is ~19 KB / ~330 spans), whereas the same
 * grid as a full-colour WebP is ~1 MB — rasterizing a compressible glyph field is a large BYTE regression.
 * Raster only wins on DOM-NODE / paint count (hundreds of spans → 1 <img>), at a steep byte cost, so it is
 * an opt-in tradeoff — NOT a free "lighter pages" default. Where the rasterizer genuinely earns its keep:
 *   • MOTION assets (ascii-motion / cinemagraph / screen-fx) → WebM/GIF, which cannot be a static <pre> at
 *     all (Phase 2 — the stills path here is that encoder's per-frame foundation);
 *   • EXPORT / portability — an ascii asset as a real image file (og:image, email, a CDN sidecar).
 *
 * Set ASA_ASSET_FORMAT=raster to opt whole-page delivery into the node-count tradeoff. Read at call time so
 * a restart flips it without a rebuild. Rasterizing is fail-safe: any encode error falls back to the <pre>.
 *
 * Under raster the decision is node-count-AWARE, not unconditional: an editable fragment at or under
 * RASTER_NODE_THRESHOLD nodes ships live anyway (a tiny divider/badge is free to paint and stays agent-
 * editable), and only denser fields — including the geometric SVG screens (mosaic/dot/line) — compile.
 */

export type AssetFormat = "editable" | "raster";

/** Raster delivery's cutover: editable fragments with MORE nodes than this compile to WebP; at or under,
 *  the live fragment ships even when the deploy opts into raster. Nodes = colour-run <span>s for the glyph
 *  <pre>, marks (<rect>/<circle>/band) for the geometric screens. */
export const RASTER_NODE_THRESHOLD = 20;

/** Test/experiment override. When non-null it wins over the env var. */
let formatOverride: AssetFormat | null = null;

/** The active delivery format. Deploy-wide via `ASA_ASSET_FORMAT`; "editable" unless set to "raster". */
export function getAssetFormat(): AssetFormat {
  if (formatOverride) return formatOverride;
  return process.env["ASA_ASSET_FORMAT"]?.toLowerCase() === "raster" ? "raster" : "editable";
}

/** Force the format for a test or an in-process harness; pass null to restore env-driven behavior. */
export function setAssetFormatForTest(format: AssetFormat | null): void {
  formatOverride = format;
}
