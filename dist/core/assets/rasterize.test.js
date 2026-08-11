import { test } from "node:test";
import assert from "node:assert/strict";
import { rasterizeGlyphGrid, rasterizeShapeMarks, rasterDataUri } from "./rasterize.js";
/** A small coloured glyph grid — the shape the ascii engine feeds the rasterizer. */
function grid(rows, cols) {
    const glyphs = "@#%*+=-. ";
    const colors = ["#e0523a", "#f5edde", "#8a8a8a", "transparent"];
    return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => ({
        glyph: glyphs[(r + c) % glyphs.length],
        color: colors[(r * c) % colors.length],
    })));
}
function isWebp(b) {
    return b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";
}
function isPng(b) {
    return b.length > 8 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG";
}
test("rasterizes a glyph grid to a valid WebP with metric-derived dimensions", () => {
    const res = rasterizeGlyphGrid(grid(20, 40), { background: "#0a0603" });
    assert.equal(res.format, "webp");
    assert.ok(isWebp(res.buffer), "RIFF/WEBP magic bytes");
    // cellH = fontSize (14, line-height 1); cellW is the measured mono advance (~8.4 for the fallback stack).
    assert.equal(res.height, 20 * 14, "height = rows * fontSize");
    assert.ok(res.width >= 40 * 6 && res.width <= 40 * 12, "width ≈ cols * mono advance");
});
test("png format emits PNG magic bytes", () => {
    const res = rasterizeGlyphGrid(grid(8, 8), { background: "#000", format: "png" });
    assert.equal(res.format, "png");
    assert.ok(isPng(res.buffer), "PNG signature");
});
test("transparent ground still encodes (WebP carries the alpha)", () => {
    const res = rasterizeGlyphGrid(grid(10, 10), { background: "#000", transparent: true });
    assert.ok(isWebp(res.buffer) && res.buffer.length > 0, "encodes with no opaque fill");
});
test("quality knob changes the byte size (lower quality ⇒ fewer bytes)", () => {
    const cells = grid(50, 80);
    const hi = rasterizeGlyphGrid(cells, { background: "#101418", quality: 95 });
    const lo = rasterizeGlyphGrid(cells, { background: "#101418", quality: 25 });
    assert.ok(lo.buffer.length < hi.buffer.length, `q25 (${lo.buffer.length}) < q95 (${hi.buffer.length})`);
});
test("empty / ragged grids never throw (degrade to a 1×1 image)", () => {
    assert.doesNotThrow(() => rasterizeGlyphGrid([], { background: "#000" }));
    const ragged = [[{ glyph: "@", color: "#fff" }], []];
    assert.doesNotThrow(() => rasterizeGlyphGrid(ragged, { background: "#000" }));
});
test("out-of-range / non-finite quality is CLAMPED, not thrown (encodeSync would throw on q>100)", () => {
    const cells = grid(6, 6);
    // Pre-fix these threw "Get webp data from surface failed"; now they clamp into 0..100.
    assert.doesNotThrow(() => rasterizeGlyphGrid(cells, { background: "#000", quality: 120 }));
    assert.doesNotThrow(() => rasterizeGlyphGrid(cells, { background: "#000", quality: -5 }));
    assert.doesNotThrow(() => rasterizeGlyphGrid(cells, { background: "#000", quality: NaN }));
    // NaN falls back to the default (82), not silent near-minimum.
    const nan = rasterizeGlyphGrid(cells, { background: "#000", quality: NaN });
    const def = rasterizeGlyphGrid(cells, { background: "#000" });
    assert.equal(nan.buffer.length, def.buffer.length, "NaN quality == default quality (82)");
});
test("a PROPORTIONAL font throws so the caller falls back to the <pre> (no silently-misaligned raster)", () => {
    // Monospace M and i share one advance; a proportional face (Georgia/serif) differs → unalignable → throw.
    assert.throws(() => rasterizeGlyphGrid(grid(4, 4), { background: "#000", fontFamily: "Georgia, 'Times New Roman', serif" }), /monospace/i, "refuses to ship a misaligned raster");
});
test("brick offset widens the canvas and staggers odd rows (parity with the <pre> masonry option)", () => {
    const cells = grid(12, 20);
    const plain = rasterizeGlyphGrid(cells, { background: "#000" });
    const brick = rasterizeGlyphGrid(cells, { background: "#000", brick: true });
    assert.ok(brick.width > plain.width, "brick reserves a half-cell so the shifted last column isn't clipped");
    assert.ok(isWebp(brick.buffer), "still a valid WebP");
});
test("rasterDataUri wraps the buffer as an inline image source", () => {
    const res = rasterizeGlyphGrid(grid(6, 6), { background: "#000" });
    const uri = rasterDataUri(res);
    assert.ok(uri.startsWith("data:image/webp;base64,"), "webp data URI prefix");
    assert.ok(uri.length > "data:image/webp;base64,".length + 10, "carries payload");
    assert.equal(rasterDataUri({ buffer: Buffer.from([1, 2, 3]), format: "png" }).slice(0, 22), "data:image/png;base64,");
});
test("rasterizeShapeMarks paints all three mark kinds to a sized WebP (the geometric screens' raster twin)", () => {
    const marks = [
        { kind: "rect", x: 0, y: 0, w: 4.02, h: 1.02, color: "#e0523a" },
        { kind: "circle", cx: 2.5, cy: 2.5, r: 0.45, color: "#f5edde" },
        { kind: "band", cx: 1.5, cy: 3.5, len: 1.5, weight: 0.6, color: "#8a8a8a" },
    ];
    const res = rasterizeShapeMarks(marks, { cols: 8, rows: 4, background: "#0a0a0a", cellPx: 10 });
    assert.equal(res.format, "webp");
    assert.equal(res.width, 80, "width = cols × cellPx");
    assert.equal(res.height, 40, "height = rows × cellPx");
    assert.ok(res.buffer.length > 0, "non-empty payload");
    // transparent ground still encodes (WebP carries the alpha), and empty marks never throw
    const tr = rasterizeShapeMarks([], { cols: 2, rows: 2, background: "#000", transparent: true });
    assert.ok(tr.buffer.length > 0);
});
//# sourceMappingURL=rasterize.test.js.map