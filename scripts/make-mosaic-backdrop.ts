/**
 * Compile an image into the app's backdrop via the bench mosaic tool.
 *
 *   npx tsx scripts/make-mosaic-backdrop.ts <source-image> [out.webp]
 *
 * Runs the square-mosaic screen (source colours, 200 cols) with raster delivery, so the result is the
 * same one-GPU-layer WebP pattern as the original ember vista (web/public/ascii-backdrop.webp). The
 * CSS layer (.asa-backdrop-ascii in globals.css) dims + vignettes whatever this emits.
 */
import { readFile, writeFile } from "node:fs/promises";
import { renderAsciiArt } from "../src/core/bench/ascii-art.js";

const src = process.argv[2];
if (!src) {
  console.error("usage: npx tsx scripts/make-mosaic-backdrop.ts <source-image> [out.webp]");
  process.exit(1);
}
const out = process.argv[3] ?? "web/public/mosaic-backdrop.webp";

const bytes = await readFile(src);
const r = await renderAsciiArt(bytes, {
  id: "app-backdrop",
  cellShape: "square",
  cols: 200,
  color: "source",
  // TRUE colour tone: no saturation lift — the backdrop shows the painting's own colours (the CSS
  // layer applies no dim/vignette either).
  sourceSaturation: 1,
  // source mode keeps the painting's own colours; the palette is the quantize-mode fallback only.
  palette: ["#d4552e", "#c9a24b", "#f5edde", "#0a0603"],
  background: "#0a0603",
  format: "raster",
  rasterQuality: 88,
});
if (!r.raster) throw new Error("expected raster delivery — the mosaic should be far denser than the node threshold");
await writeFile(out, r.raster.buffer);
console.log(`wrote ${out} — ${r.cols}×${r.rows} cells, ${(r.raster.buffer.length / 1024).toFixed(0)} KB WebP`);
