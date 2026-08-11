import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { renderAsciiArt } from "./ascii-art.js";
import { RASTER_NODE_THRESHOLD } from "../assets/asset-format.js";
/** A bright disc on a dark field — a clean contour probe (edges are unambiguous). */
function discPng(W = 240, H = 180) {
    const c = createCanvas(W, H);
    const x = c.getContext("2d");
    x.fillStyle = "#0a0a0a";
    x.fillRect(0, 0, W, H);
    x.fillStyle = "#eaeaea";
    x.beginPath();
    x.arc(W / 2, H / 2, Math.min(W, H) * 0.36, 0, 7);
    x.fill();
    return Buffer.from(c.toBuffer("image/png"));
}
/** A solid single-colour field — every row run-lengths to ONE span/rect (the lean-fragment probe). */
function solidPng(W = 240, H = 180) {
    const c = createCanvas(W, H);
    const x = c.getContext("2d");
    x.fillStyle = "#eaeaea";
    x.fillRect(0, 0, W, H);
    return Buffer.from(c.toBuffer("image/png"));
}
/** A saturated MAGENTA disc on dark teal — a colour probe for the hue-driven engine modes (neon/pointillism). */
function colorDiscPng(W = 200, H = 160) {
    const c = createCanvas(W, H);
    const x = c.getContext("2d");
    x.fillStyle = "#0a2222";
    x.fillRect(0, 0, W, H);
    x.fillStyle = "#e030c0";
    x.beginPath();
    x.arc(W / 2, H / 2, Math.min(W, H) * 0.36, 0, 7);
    x.fill();
    return Buffer.from(c.toBuffer("image/png"));
}
const PALETTE = ["#00f0ff", "#f5f5f7", "#7a7a88", "#1a1a22"];
const base = { cols: 60, palette: PALETTE, background: "#0a0a0a" };
test("renders a decodable image into a scoped, aspect-correct ASCII <pre>", async () => {
    const r = await renderAsciiArt(discPng(), { id: "a1", ...base });
    assert.equal(r.cols, 60);
    assert.ok(r.rows > 8 && r.rows < 60, "rows derived from the image aspect (not squashed)");
    assert.ok(r.fragment.startsWith('<pre id="asa-ascii-art-a1"'), "scoped <pre> fragment");
    assert.ok(r.fragment.includes('role="img"') && r.fragment.includes("aria-label="), "accessible");
    assert.equal(r.text.split("\n").length, r.rows, "text grid matches row count");
});
test("luminance style gives a tonal ramp; the disc reads as a filled blob", async () => {
    const r = await renderAsciiArt(discPng(), { id: "l", selector: "luminance", ...base });
    assert.match(r.text, /[#%@*+]/, "dense ink appears in the bright interior");
    assert.ok(r.text.includes(" "), "dark field stays blank");
});
test("edge style traces the contour with oriented strokes (the 90° fix carried into ASA)", async () => {
    const r = await renderAsciiArt(discPng(), { id: "e", selector: "edge", edgeThreshold: 0.22, ...base });
    // A disc ring exercises all four orientations.
    for (const stroke of ["|", "-", "/", "\\"]) {
        assert.ok(r.text.includes(stroke), `ring shows the '${stroke}' stroke`);
    }
});
test("dog style is line-art: contour inked, interior + exterior blank", async () => {
    const r = await renderAsciiArt(discPng(), { id: "d", selector: "dog", ...base });
    assert.ok(r.text.includes("#") || r.text.includes("."), "the ring is inked");
    // The centre row's middle should be blank (hollow interior), unlike luminance's filled blob.
    const mid = r.text.split("\n")[Math.floor(r.rows / 2)] ?? "";
    assert.equal(mid[Math.floor(mid.length / 2)], " ", "interior is hollow");
});
test("glyphs are coloured from the design palette (run-length spans), never raw hex leak", async () => {
    const r = await renderAsciiArt(discPng(), { id: "c", ...base });
    assert.ok(r.fragment.includes('<span style="color:#00f0ff">') || PALETTE.some((h) => r.fragment.includes(h)), "spans colour glyphs from the token palette");
    assert.ok((r.fragment.match(/<span/g) ?? []).length < r.cols * r.rows, "run-length compressed (not one span per cell)");
});
test("source colour keeps the image's OWN colours (bypasses the identity palette)", async () => {
    // The magenta disc's hue is absent from the cyan/white/grey/dark PALETTE, so it is the clean probe:
    // quantize must snap it into the palette; source must keep the real magenta.
    const src = await renderAsciiArt(colorDiscPng(), { id: "src", selector: "luminance", color: "source", ...base });
    const quant = await renderAsciiArt(colorDiscPng(), { id: "qz", selector: "luminance", color: "quantize", ...base });
    const spanColors = (frag) => [...frag.matchAll(/color:(#[0-9a-fA-F]{6})/g)].map((m) => m[1].toLowerCase());
    const palSet = new Set(PALETTE.map((h) => h.toLowerCase()));
    // quantize: every glyph colour is a design token (the magenta is snapped away).
    const quantColors = spanColors(quant.fragment);
    assert.ok(quantColors.length > 0 && quantColors.every((c) => palSet.has(c)), "quantize stays inside the token palette");
    // source: the disc paints magenta-ish glyphs that are NOT in the token palette.
    const offPalette = spanColors(src.fragment).filter((c) => !palSet.has(c));
    assert.ok(offPalette.length > 0, "source emits colours outside the identity palette");
    const magentaish = offPalette.some((c) => {
        const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
        return r > 120 && b > 100 && g < r && g < b; // high red + blue, low green = magenta
    });
    assert.ok(magentaish, "source preserves the source image's magenta hue");
});
test("source saturation lift makes a muted scene more vivid (default > untouched)", async () => {
    // Same magenta disc; sourceSaturation:1 = faithful, the default (1.35) pushes further from grey.
    const faithful = await renderAsciiArt(colorDiscPng(), { id: "sf", selector: "luminance", color: "source", sourceSaturation: 1, ...base });
    const vivid = await renderAsciiArt(colorDiscPng(), { id: "sv", selector: "luminance", color: "source", ...base }); // default 1.35
    const chroma = (frag) => {
        const cs = [...frag.matchAll(/color:(#[0-9a-fA-F]{6})/g)].map((m) => m[1]);
        let max = 0;
        for (const c of cs) {
            const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
            max = Math.max(max, Math.max(r, g, b) - Math.min(r, g, b)); // saturation proxy
        }
        return max;
    };
    assert.ok(chroma(vivid.fragment) > chroma(faithful.fragment), "the default lift is more saturated than sourceSaturation:1");
});
test("HTML-special glyphs from the extended ramp are escaped", async () => {
    const r = await renderAsciiArt(discPng(), { id: "x", ramp: "extended", ...base });
    // The extended ramp contains < and > ; they must never appear raw inside span text.
    const spanText = r.fragment.replace(/<span style="color:[^"]*">/g, "").replace(/<\/span>/g, "").replace(/<pre[^>]*>/, "").replace(/<\/pre>/, "");
    assert.ok(!/[<>]/.test(spanText.replace(/&lt;|&gt;|&amp;/g, "")), "no unescaped < or > in glyph runs");
});
test("deterministic — same bytes + opts → identical fragment", async () => {
    const png = discPng();
    const a = await renderAsciiArt(png, { id: "z", selector: "edge", ...base });
    const b = await renderAsciiArt(png, { id: "z", selector: "edge", ...base });
    assert.equal(a.fragment, b.fragment);
});
test("adaptive thresholds: dog/edge find structure on a SOFT-shaded image (never a blank asset)", async () => {
    // A smoothly-shaded radial gradient has tiny Sobel magnitudes that never clear the FIXED dog defaults
    // (0.25/0.5) → the old path shipped a blank <pre>. Adaptive thresholds (from the image's own magnitude
    // distribution) must find the real contours. This is the exact bug the browser gate caught.
    const W = 200, H = 160, c = createCanvas(W, H), x = c.getContext("2d");
    x.fillStyle = "#0a0a12";
    x.fillRect(0, 0, W, H);
    const g = x.createRadialGradient(W * 0.4, H * 0.38, 8, W / 2, H / 2, Math.min(W, H) * 0.42);
    g.addColorStop(0, "#eafbff");
    g.addColorStop(0.5, "#39c8e6");
    g.addColorStop(1, "#0a1a2f");
    x.fillStyle = g;
    x.beginPath();
    x.arc(W / 2, H / 2, Math.min(W, H) * 0.4, 0, 7);
    x.fill();
    const soft = Buffer.from(c.toBuffer("image/png"));
    const dog = await renderAsciiArt(soft, { id: "soft-dog", selector: "dog", ...base });
    const inked = (dog.text.match(/[#.]/g) ?? []).length;
    assert.ok(inked > 30, `dog inks the soft sphere's contours (got ${inked} inked cells, not a blank asset)`);
    const edge = await renderAsciiArt(soft, { id: "soft-edge", selector: "edge", ...base });
    assert.ok(/[|\-/\\]/.test(edge.text), "edge finds oriented strokes on the soft image too");
});
test("aspect center-crops the source so the ASCII grid takes that shape (no stretch)", async () => {
    // A 240×180 (4:3) disc cropped to 1:1 → grid rows/cols should be ~square (rows ≈ cols × cellAspect).
    const png = discPng(240, 180);
    const wide = await renderAsciiArt(png, { id: "w", aspect: "16:9", cols: 80, ...{ palette: PALETTE, background: "#0a0a0a" } });
    const square = await renderAsciiArt(png, { id: "s", aspect: "1:1", cols: 80, ...{ palette: PALETTE, background: "#0a0a0a" } });
    // 16:9 is wider than 1:1 → fewer rows for the same cols.
    assert.ok(wide.rows < square.rows, `16:9 (${wide.rows} rows) should be shorter than 1:1 (${square.rows} rows)`);
    assert.ok(square.rows > 0 && wide.rows > 0);
});
test("dither + halftone are ordered screens — a distinct rendering from the luminance ramp (stipple)", async () => {
    const png = discPng();
    const lum = await renderAsciiArt(png, { id: "lum", selector: "luminance", ...base });
    const dit = await renderAsciiArt(png, { id: "dit", selector: "dither", ...base });
    const half = await renderAsciiArt(png, { id: "half", selector: "halftone", ...base });
    assert.notEqual(dit.text, lum.text, "dither re-renders the image (not the plain ramp)");
    assert.notEqual(half.text, dit.text, "clustered halftone differs from dispersed dither");
    for (const r of [dit, half]) {
        assert.ok(r.text.includes(" "), "dark field stays open");
        assert.ok(/\S/.test(r.text), "the disc is inked");
    }
});
test("contour draws iso-luminance lines — the ring is stroked, the flat interior stays blank", async () => {
    const r = await renderAsciiArt(discPng(), { id: "ct", selector: "contour", ...base });
    assert.ok(/[|\-+]/.test(r.text), "the disc edge produces contour strokes");
    const mid = r.text.split("\n")[Math.floor(r.rows / 2)] ?? "";
    assert.equal(mid[Math.floor(mid.length / 2)], " ", "a flat interior draws no contour line");
});
test("crosshatch shades with pen-engraving strokes (/, \\, X, #) and keeps the dark field blank", async () => {
    const r = await renderAsciiArt(discPng(), { id: "xh", selector: "crosshatch", ...base });
    assert.ok(/[/\\X#]/.test(r.text), "hatch strokes appear over the toned disc");
    assert.ok(r.text.includes(" "), "dark field stays blank");
});
test("gradient colour mode lerps smoothly across the tokens (rgb() spans); quantize snaps to token hexes", async () => {
    const png = discPng();
    const quant = await renderAsciiArt(png, { id: "cq", color: "quantize", ...base });
    const grad = await renderAsciiArt(png, { id: "cg", color: "gradient", ...base });
    assert.ok(grad.fragment.includes("color:rgb("), "gradient emits interpolated rgb() colours");
    assert.ok(!quant.fragment.includes("color:rgb("), "quantize snaps to token hexes, never rgb()");
    assert.notEqual(grad.fragment, quant.fragment);
});
test("pointillism colours glyphs as pure-hue hsl() dabs (engine mode — the agent opted out of the tokens)", async () => {
    const r = await renderAsciiArt(colorDiscPng(), { id: "pt", color: "pointillism", ...base });
    assert.ok(r.fragment.includes("color:hsl("), "the saturated disc renders as hsl() pigment dabs");
});
test("neon snaps glyphs to the vivid CMY/G wheel (pure-channel rgb)", async () => {
    const r = await renderAsciiArt(colorDiscPng(), { id: "nn", color: "neon", ...base });
    assert.ok(/color:rgb\((?:0|255),(?:0|255),(?:0|255)\)/.test(r.fragment), "colours snap to pure neon channels");
});
test("palette mode bands the image through a named retro ramp (gameboy is all-green, b=15)", async () => {
    const r = await renderAsciiArt(colorDiscPng(), { id: "gb", color: "palette", retroPalette: "gameboy", ...base });
    assert.ok(/color:rgb\(\d+,\d+,15\)/.test(r.fragment), "glyphs banded into the gameboy ramp (blue channel pinned to 15)");
});
test("brick offset renders staggered per-row blocks; default stays the plain newline <pre>", async () => {
    const r = await renderAsciiArt(discPng(), { id: "bk", brick: true, ...base });
    assert.ok(r.fragment.includes("display:block"), "rows become block elements so they can stagger");
    assert.ok(r.fragment.includes("margin-left:.5ch"), "odd rows shift a half-cell");
    assert.ok(r.fragment.includes("padding-right:.5ch"), "the shifted column is padded so it doesn't clip");
    const plain = await renderAsciiArt(discPng(), { id: "bk0", ...base });
    assert.ok(!plain.fragment.includes("display:block"), "no brick → no per-row blocks (unchanged path)");
});
test("transparent → the <pre> has no solid background (glyphs composite over the page)", async () => {
    const png = discPng();
    const opaque = await renderAsciiArt(png, { id: "op", ...base });
    const clear = await renderAsciiArt(png, { id: "tp", transparent: true, ...base });
    assert.ok(opaque.fragment.includes("background:#0a0a0a"), "default fills the bg token");
    assert.ok(clear.fragment.includes("background:transparent") && !clear.fragment.includes("background:#0a0a0a"), "transparent → no solid bg");
});
// ─── Geometric SVG screens (cellShape) ─────────────────────────────────────────────────────────
test("cellShape 'circle' renders a halftone DOT screen as an editable <svg>, not a glyph <pre>", async () => {
    const r = await renderAsciiArt(discPng(), { id: "hd", cellShape: "circle", ...base });
    assert.ok(r.fragment.startsWith('<svg id="asa-ascii-art-hd"'), "scoped <svg> (not <pre>)");
    assert.match(r.fragment, /viewBox="0 0 \d+ \d+"/, "unit-per-cell viewBox scales to any width");
    assert.match(r.fragment, /<circle cx="[\d.]+" cy="[\d.]+" r="[\d.]+" fill="#/, "dots filled from the palette");
    assert.ok(!r.fragment.includes("<pre"), "no glyph text path");
    // Palette-token colours only — no off-palette hue leaks into the vector art.
    for (const hex of [...r.fragment.matchAll(/fill="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1].toLowerCase())) {
        assert.ok(PALETTE.map((p) => p.toLowerCase()).includes(hex), `${hex} is a design token`);
    }
});
test("cellShape 'square' is a run-length colour mosaic; 'line' is a rotated line-screen", async () => {
    const mosaic = await renderAsciiArt(discPng(), { id: "mo", cellShape: "square", ...base });
    assert.match(mosaic.fragment, /<rect x="\d+" y="\d+" width="[\d.]+" height="1\.02" fill="#/, "mosaic cells are <rect> runs");
    assert.ok(!mosaic.fragment.includes("transform="), "mosaic squares aren't rotated");
    const line = await renderAsciiArt(discPng(), { id: "ln", cellShape: "line", ...base });
    assert.match(line.fragment, /<rect [^>]*transform="rotate\(45 [\d.]+ [\d.]+\)"/, "line-screen bands are rotated 45°");
});
test("format:'raster' compiles the glyph <pre> to a single WebP <img> (delivery), far lighter than the <pre>", async () => {
    const editable = await renderAsciiArt(discPng(), { id: "ed", selector: "luminance", ...base });
    const raster = await renderAsciiArt(discPng(), { id: "rs", selector: "luminance", format: "raster", ...base });
    // Editable stays the coloured <pre> IR; raster is ONE <img> element, not thousands of spans.
    assert.ok(editable.fragment.startsWith("<pre"), "editable path is unchanged (the <pre> IR)");
    assert.ok(raster.fragment.startsWith('<img id="asa-ascii-art-rs"'), "raster path is a single scoped <img>");
    assert.ok(raster.fragment.includes("src=\"data:image/webp;base64,"), "self-contained WebP data URI (no sidecar needed)");
    assert.ok(!raster.fragment.includes("<span"), "raster fragment carries no glyph spans");
    assert.equal(raster.raster?.format, "webp", "the compiled image bytes are returned for optional sidecar write");
    assert.ok((raster.raster?.buffer.length ?? 0) > 0, "non-empty image payload");
    // text/cols/rows are still returned (the ascii is still 'known'), so raster loses no metadata.
    assert.equal(raster.text.split("\n").length, raster.rows, "raster still reports the grid");
});
test("format:'raster' + cover keeps full-bleed backdrop semantics (object-fit:cover, absolute inset)", async () => {
    const r = await renderAsciiArt(discPng(), { id: "cov", format: "raster", cover: true, ...base });
    assert.ok(r.fragment.startsWith("<img"), "cover raster is an <img>");
    assert.match(r.fragment, /object-fit:cover/, "fills the viewport like the <pre> cover mode");
    assert.match(r.fragment, /position:absolute;inset:0/, "pinned as a backdrop");
});
test("format:'raster' respects transparent (glyphs composite over the page)", async () => {
    const r = await renderAsciiArt(colorDiscPng(), { id: "tr", format: "raster", transparent: true, ...base });
    assert.ok(r.fragment.startsWith("<img") && (r.raster?.buffer.length ?? 0) > 0, "encodes a transparent WebP <img>");
});
test("format:'raster' compiles a DENSE geometric cellShape to a WebP <img> (over the node threshold)", async () => {
    const editable = await renderAsciiArt(discPng(), { id: "she", cellShape: "circle", ...base });
    const r = await renderAsciiArt(discPng(), { id: "sh", format: "raster", cellShape: "circle", ...base });
    assert.ok(editable.fragment.startsWith("<svg"), "editable screens still ship as SVG");
    assert.ok((editable.fragment.match(/<circle /g)?.length ?? 0) > RASTER_NODE_THRESHOLD, "probe really is dense");
    assert.ok(r.fragment.startsWith('<img id="asa-ascii-art-sh"'), "dense screen under raster is one <img>");
    assert.ok(r.fragment.includes('src="data:image/webp;base64,'), "self-contained WebP data URI");
    assert.equal(r.raster?.format, "webp", "compiled bytes returned for optional sidecar write");
});
test("format:'raster' keeps LEAN fragments live — at or under the node threshold nothing compiles", async () => {
    // A solid field: the mosaic run-lengths to ONE rect per row and the glyph <pre> to one span per row.
    const lean = { cols: 24, palette: PALETTE, background: "#0a0a0a" };
    const mosaic = await renderAsciiArt(solidPng(), { id: "lm", format: "raster", cellShape: "square", ...lean });
    assert.ok(mosaic.fragment.startsWith("<svg"), "a lean mosaic stays editable SVG even under raster");
    assert.ok((mosaic.fragment.match(/<rect /g)?.length ?? 0) <= RASTER_NODE_THRESHOLD, "probe really is lean");
    assert.equal(mosaic.raster, undefined, "no compiled bitmap for a lean screen");
    const pre = await renderAsciiArt(solidPng(), { id: "lp", format: "raster", ...lean });
    assert.ok(pre.fragment.startsWith("<pre"), "a lean glyph field stays the editable <pre> even under raster");
    assert.ok((pre.fragment.match(/<span /g)?.length ?? 0) <= RASTER_NODE_THRESHOLD, "probe really is lean");
});
test("source/gradient colours are snapped so smooth fields run-length merge (span count stays bounded)", async () => {
    // A full-frame smooth diagonal gradient — the worst case for exact-equality run merging: without
    // snapping, nearly every cell gets its own colour and the <pre> explodes into one span per glyph
    // (measured 6.7K spans / 237KB on a real generated backdrop).
    const W = 300, H = 150;
    const c = createCanvas(W, H);
    const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#20304a");
    g.addColorStop(1, "#e8c8a0");
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    const png = Buffer.from(c.toBuffer("image/png"));
    for (const color of ["source", "gradient"]) {
        const r = await renderAsciiArt(png, { id: `rl-${color}`, color, cols: 150, ...{ palette: PALETTE, background: "#0a0a0a" } });
        const spans = (r.fragment.match(/<span/g) ?? []).length;
        const cells = r.cols * r.rows;
        assert.ok(spans < cells * 0.5, `${color}: ${spans} spans for ${cells} cells — snapping must merge smooth runs`);
    }
});
//# sourceMappingURL=ascii-art.test.js.map