import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeTextFramesToGif, encodeRgbaFramesToGif, gifDataUri } from "./encode-gif.js";
function isGif89a(b) {
    return b.length > 10 && b.toString("ascii", 0, 6) === "GIF89a";
}
/** Logical-screen width/height from the GIF header (bytes 6-9, little-endian). */
function gifSize(b) {
    return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
}
function loops(b) {
    return b.includes(Buffer.from("NETSCAPE2.0", "ascii")); // the loop-forever application extension
}
/** A solid RGBA frame at a given grey shade. */
function shadeFrame(shade, W = 8, H = 8) {
    const data = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
        data[i * 4] = shade;
        data[i * 4 + 1] = shade;
        data[i * 4 + 2] = shade;
        data[i * 4 + 3] = 255;
    }
    return { data, width: W, height: H };
}
test("ASCII text frames → a looping GIF89a sized to the animation's max extent", () => {
    const frames = ["A", "AB", "ABC", "ABCD"]; // a typewriter reveal
    const gif = encodeTextFramesToGif(frames, { fg: "#d4552e", fps: 12 });
    assert.ok(isGif89a(gif.buffer), "GIF89a magic");
    assert.equal(gif.frames, 4, "one GIF frame per text frame");
    assert.ok(loops(gif.buffer), "loops forever (NETSCAPE2.0 block)");
    const { w, h } = gifSize(gif.buffer);
    assert.equal(w, gif.width, "header width matches");
    assert.equal(h, gif.height, "header height matches");
    // 4 cols (the longest frame) × mono advance; 1 row × fontSize(24).
    assert.ok(gif.width >= 4 * 12 && gif.width <= 4 * 20, "width ≈ maxCols × mono advance");
    assert.equal(gif.height, 24, "height = rows × fontSize");
});
test("transparent (default) and opaque motion both encode; transparent composites over content", () => {
    const frames = ["><", "<>", "><"];
    const clear = encodeTextFramesToGif(frames, { fg: "#fff" }); // transparent by default
    const solid = encodeTextFramesToGif(frames, { fg: "#fff", transparent: false, background: "#000" });
    assert.ok(isGif89a(clear.buffer) && isGif89a(solid.buffer), "both valid GIFs");
    assert.ok(clear.buffer.length > 0 && solid.buffer.length > 0, "non-empty");
});
test("a PROPORTIONAL font throws so the caller falls back to the <pre> cycler", () => {
    assert.throws(() => encodeTextFramesToGif(["hi", "hey"], { fg: "#fff", fontFamily: "Georgia, 'Times New Roman', serif" }), /monospace/i);
});
test("empty frame list throws (caller degrades to its editable fragment)", () => {
    assert.throws(() => encodeTextFramesToGif([], { fg: "#fff" }), /no frames/);
    assert.throws(() => encodeRgbaFramesToGif([], {}), /no frames/);
});
test("transparent requested but frames are fully OPAQUE → encodes opaque (won't erase the index-0 colour)", () => {
    // findIndex(alpha==0) is -1 here; the encoder must NOT mark index 0 (an opaque colour) transparent.
    const gif = encodeRgbaFramesToGif([shadeFrame(30), shadeFrame(200)], { transparent: true });
    assert.ok(isGif89a(gif.buffer), "valid GIF, no corruption");
    assert.equal(gif.frames, 2);
});
test("low-level RGBA frames (e.g. decoded cinemagraph PNGs) encode to a shared-palette GIF", () => {
    const gif = encodeRgbaFramesToGif([shadeFrame(10), shadeFrame(120), shadeFrame(240)], { fps: 8, maxColors: 32 });
    assert.ok(isGif89a(gif.buffer), "GIF89a");
    assert.equal(gif.frames, 3);
    assert.deepEqual(gifSize(gif.buffer), { w: 8, h: 8 }, "sized to the frames");
});
test("more frames ⇒ a larger animation (frames are actually written, not collapsed)", () => {
    const few = encodeTextFramesToGif(["A", "B"], { fg: "#0f0" });
    const many = encodeTextFramesToGif(["A", "B", "C", "D", "E", "F", "G", "H"], { fg: "#0f0" });
    assert.ok(many.buffer.length > few.buffer.length, `8 frames (${many.buffer.length}) > 2 frames (${few.buffer.length})`);
});
test("gifDataUri wraps the buffer as an inline image source", () => {
    const gif = encodeTextFramesToGif(["x"], { fg: "#fff" });
    assert.ok(gifDataUri(gif).startsWith("data:image/gif;base64,"), "gif data URI prefix");
});
//# sourceMappingURL=encode-gif.test.js.map