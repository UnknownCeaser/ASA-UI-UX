import { test } from "node:test";
import assert from "node:assert/strict";
import { finalizeDesignHtml, evaluateColorMix, parseColor, formatColor, resolveColorMixInValue, addSafariCssFallbacks, dedupeInlineImages, rasterSize, neutralizeRootSvgFilters, } from "./css-compat.js";
const idColor = (raw) => (parseColor(raw) ? raw : null);
// Expected values VERIFIED against the browser's own color-mix (canvas getImageData, sRGB) — exact.
test("evaluateColorMix matches the browser's OKLab mix, exactly, for the real palette blends", () => {
    const cases = [
        ["color-mix(in oklab, #cfc7b8 75%, #131211)", "#9a9489"],
        ["color-mix(in oklab, #131211 88%, black)", "#0e0d0c"],
        ["color-mix(in oklab, #f4f1e8 88%, black)", "#cecbc4"],
        ["color-mix(in oklab, #b8863b 55%, black)", "#503815"],
        ["color-mix(in oklab, #ffffff, #000000)", "#636363"], // default 50/50
        ["color-mix(in oklab, white 50%, #b8863b)", "#dcc29f"],
        ["color-mix(in oklab, #6ec6ff 30%, #0d2b57)", "#275686"],
    ];
    for (const [expr, hex] of cases) {
        assert.equal(evaluateColorMix(expr, idColor), hex, expr);
    }
});
test("mixing a colour with `transparent` keeps the colour and scales alpha (the X-at-N% idiom)", () => {
    // color-mix(in oklab, C 50%, transparent) == C at 50% opacity → 8-digit hex.
    assert.equal(evaluateColorMix("color-mix(in oklab, #131211 50%, transparent)", idColor), "#13121180");
    assert.equal(evaluateColorMix("color-mix(in oklab, #ffffff 40%, transparent)", idColor), "#ffffff66");
});
test("percentage normalisation: single %, missing %, and sub-100 alpha scaling", () => {
    // only second % given → first is the complement
    assert.equal(evaluateColorMix("color-mix(in oklab, #000000, #ffffff 75%)", idColor), evaluateColorMix("color-mix(in oklab, #000000 25%, #ffffff)", idColor));
    // both %s < 100 → result alpha scales by their sum
    const c = parseColor(evaluateColorMix("color-mix(in oklab, #ff0000 25%, #0000ff 25%)", idColor));
    assert.ok(Math.abs(c.a - 0.5) < 0.01, "sum 50% → alpha 0.5");
});
test("parse/format round-trips hex, rgb(), rgba(), shorthand, and named colours", () => {
    assert.deepEqual(parseColor("#abc"), { r: 170, g: 187, b: 204, a: 1 });
    assert.deepEqual(parseColor("black"), { r: 0, g: 0, b: 0, a: 1 });
    assert.equal(parseColor("transparent").a, 0);
    assert.deepEqual(parseColor("rgb(18, 17, 17)"), { r: 18, g: 17, b: 17, a: 1 });
    assert.equal(parseColor("rgba(255,255,255,0.5)").a, 0.5);
    assert.equal(parseColor("not-a-color"), null);
    assert.equal(formatColor({ r: 19, g: 18, b: 17, a: 1 }), "#131211");
    assert.equal(formatColor({ r: 19, g: 18, b: 17, a: 0.5 }), "#13121180");
});
test("resolveColorMixInValue rewrites color-mix inside a gradient, and reports partial resolution", () => {
    const grad = "linear-gradient(color-mix(in oklab, #ffffff 80%, #000000), #b8863b)";
    const r = resolveColorMixInValue(grad, idColor);
    assert.ok(r.fullyResolved && r.changed);
    assert.match(r.value, /^linear-gradient\(#[0-9a-f]{6}, #b8863b\)$/);
    // an unresolvable var() inside → not fully resolved (so no fallback is emitted for it)
    const un = resolveColorMixInValue("color-mix(in oklab, var(--unknown) 50%, black)", idColor);
    assert.equal(un.fullyResolved, false);
});
// ─── The document-level pass ─────────────────────────────────────────────────────
const ROOT_VARS = `:root{--asa-color-bg:#131211;--asa-color-fg:#cfc7b8;--asa-color-accent:#b8863b;}`;
test("addSafariCssFallbacks injects a resolved fallback BEFORE the live color-mix in a <style> block", () => {
    const html = `<style>${ROOT_VARS} .x{color:color-mix(in oklab, var(--asa-color-fg) 75%, var(--asa-color-bg));}</style>`;
    const out = addSafariCssFallbacks(html);
    // both declarations present, fallback first, live second (so modern browsers + re-theme still win)
    assert.match(out, /color:#9a9489;color:color-mix\(in oklab, var\(--asa-color-fg\) 75%, var\(--asa-color-bg\)\)/);
});
test("the live color-mix is preserved verbatim (workbench var-based re-theme is untouched)", () => {
    const html = `<style>${ROOT_VARS} .x{border-color:color-mix(in oklab, var(--asa-color-accent) 55%, black);}</style>`;
    const out = addSafariCssFallbacks(html);
    assert.match(out, /border-color:color-mix\(in oklab, var\(--asa-color-accent\) 55%, black\)/, "live var() color-mix stays");
    assert.match(out, /border-color:#[0-9a-f]{6};border-color:color-mix/, "static fallback precedes it");
});
test("backdrop-filter gets a -webkit- twin", () => {
    const html = `<style>.g{backdrop-filter:blur(8px) saturate(1.2);}</style>`;
    const out = addSafariCssFallbacks(html);
    assert.match(out, /-webkit-backdrop-filter:blur\(8px\) saturate\(1\.2\);backdrop-filter:blur\(8px\)/);
});
test("inline style= attributes are patched too", () => {
    const html = `<div style="color:color-mix(in oklab, var(--asa-color-fg) 60%, var(--asa-color-bg))">hi</div>`;
    const out = addSafariCssFallbacks(html, { "--asa-color-fg": "#cfc7b8", "--asa-color-bg": "#131211" });
    assert.match(out, /style="color:#[0-9a-f]{6};color:color-mix/);
});
test("extraVars (the design palette) resolves vars even when :root isn't in the scanned block", () => {
    const html = `<style>.x{background:color-mix(in oklab, var(--asa-color-surface) 50%, transparent);}</style>`;
    const out = addSafariCssFallbacks(html, { "--asa-color-surface": "#23211c" });
    assert.match(out, /background:#23211c80;background:color-mix/);
});
test("no-op when there's nothing to patch (byte-identical, cheap early-out)", () => {
    const html = `<style>.x{color:#fff;background:#000}</style><p style="margin:0">hi</p>`;
    assert.equal(addSafariCssFallbacks(html), html);
});
test("an unresolvable color-mix is left exactly as-is (no fallback, no corruption)", () => {
    const html = `<style>.x{color:color-mix(in oklab, currentColor 50%, var(--mystery))}</style>`;
    const out = addSafariCssFallbacks(html);
    assert.equal(out, html, "can't resolve → untouched");
});
test("finalizeDesignHtml is IDEMPOTENT — running it twice changes nothing (it runs on every refine turn)", () => {
    const html = `<!DOCTYPE html><html><head><style>
:root{--asa-color-bg:#0b0e14;--asa-color-accent:#ff9f43}
.card{background:color-mix(in oklab, var(--asa-color-accent) 30%, transparent);backdrop-filter:blur(8px)}
</style></head><body><section><h1>x</h1></section></body></html>`;
    const once = finalizeDesignHtml(html);
    const twice = finalizeDesignHtml(once);
    assert.equal(twice, once);
});
// ─── inlined-raster dedup (the "2.2MB coffee page blanked the preview" fix) ──────────────────────────
// A 2×2 red PNG and a 1×1 transparent GIF — real headers, so rasterSize can read their dimensions.
const RED_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP8z8Dwn4EIwDiqEAAtQQMBv1I9wwAAAABJRU5ErkJggg==";
const PX_GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
test("rasterSize reads intrinsic dimensions from PNG/GIF headers (dependency-free)", () => {
    assert.deepEqual(rasterSize(RED_PNG), { w: 2, h: 2 }, "PNG IHDR");
    assert.deepEqual(rasterSize(PX_GIF), { w: 1, h: 1 }, "GIF screen descriptor");
    assert.equal(rasterSize("data:image/png;base64,zzz"), null, "garbage → null (caller falls back to CSS)");
});
test("dedupeInlineImages collapses a payload reused across two <img> into one :root var", () => {
    const body = `<img id="masthead" class="art" role="img" alt="mast" src="${RED_PNG}">` +
        `<figure><img id="masthead" class="art" role="img" alt="mast" src="${RED_PNG}"></figure>` +
        `<img class="solo" alt="unique" src="${PX_GIF}">`;
    const out = dedupeInlineImages(`<!doctype html><html><head></head><body>${body}</body></html>`);
    // The heavy payload lives exactly ONCE now — in the hoisted var, not in any <img src>.
    assert.equal(out.split(RED_PNG).length - 1, 1, "duplicated payload inlined a single time");
    assert.match(out, /<style id="asa-img-dedup">:root\{--asa-img-[a-z0-9]+:url\("data:image\/png/, "hoisted var def");
    // Both reused imgs are driven by the same background var and carry the transparent placeholder src.
    assert.equal(out.match(/background-image:var\(--asa-img-/g)?.length, 2, "both uses reference the var");
    assert.equal(out.match(/src="data:image\/gif;base64,R0lGOD/g)?.length, 3, "2 deduped px + 1 untouched solo");
    // Intrinsic size stamped so the box can't collapse onto the 1×1 pixel.
    assert.equal(out.match(/width="2" height="2"/g)?.length, 2, "intrinsic width/height hint added to both");
    // The duplicate DOM id is kept once, stripped on the repeat.
    assert.equal(out.match(/id="masthead"/g)?.length, 1, "duplicate id de-duplicated");
    // A payload used only once is left completely untouched (no var, no background).
    assert.match(out, new RegExp(`<img class="solo" alt="unique" src="${PX_GIF.replace(/[/+]/g, "\\$&")}">`), "unique image untouched");
});
test("dedupeInlineImages is a no-op when nothing repeats", () => {
    const body = `<img src="${RED_PNG}"><img src="${PX_GIF}">`;
    const doc = `<!doctype html><html><head></head><body>${body}</body></html>`;
    assert.equal(dedupeInlineImages(doc), doc, "distinct payloads → unchanged");
});
// ─── whole-page SVG filter neutralization (the "blank in Safari" fix) ────────────────────────────────
test("neutralizeRootSvgFilters strips a body-class SVG filter (the grain that blanks WebKit)", () => {
    const html = `<!doctype html><html><head><style>.asa-fx-grain{filter:url(#asa-fx-grain)}</style></head>` +
        `<body class="asa-fx-grain"><h1>hi</h1></body></html>`;
    const out = neutralizeRootSvgFilters(html);
    assert.doesNotMatch(out, /filter:url\(#asa-fx-grain\)/, "the whole-page SVG filter is gone");
    assert.match(out, /\.asa-fx-grain\{filter:none\}/, "replaced with filter:none");
});
test("neutralizeRootSvgFilters handles an inline filter on <body> and keeps co-located functions", () => {
    const inline = neutralizeRootSvgFilters(`<body style="filter:url(#g)"><p>x</p></body>`);
    assert.match(inline, /<body style="filter:none">/, "inline root SVG filter → none");
    const mixed = neutralizeRootSvgFilters(`<body style="filter:blur(2px) url(#g)">x</body>`);
    assert.match(mixed, /filter:blur\(2px\)/, "a real blur() alongside the SVG ref survives");
    assert.doesNotMatch(mixed, /url\(#g\)/, "only the SVG ref is dropped");
});
test("neutralizeRootSvgFilters LEAVES a section-scoped SVG filter intact (only the page root is a hazard)", () => {
    const html = `<html><head><style>.hero-fx{filter:url(#glitch)}</style></head>` +
        `<body><section class="hero-fx">art</section></body></html>`;
    assert.equal(neutralizeRootSvgFilters(html), html, "a non-root filter is untouched");
});
test("neutralizeRootSvgFilters is a no-op when there is no root SVG filter (byte-identical)", () => {
    const html = `<html><head><style>body{filter:blur(1px)}</style></head><body>x</body></html>`;
    assert.equal(neutralizeRootSvgFilters(html), html, "a CSS-function filter on body is fine in WebKit");
});
test("finalizeDesignHtml removes the whole-page grain so the page can't blank in Safari", () => {
    const html = `<!doctype html><html><head><style>:root{--asa-color-bg:#111}.grain{filter:url(#asa-fx-grain)}</style></head>` +
        `<body class="grain"><section>content</section></body></html>`;
    const out = finalizeDesignHtml(html);
    assert.doesNotMatch(out, /\.grain\{filter:url\(#/, "grain filter neutralized in the full finalize chain");
});
//# sourceMappingURL=css-compat.test.js.map