import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLensFragment, tokenLensPatternDataUri } from "./lens-fragment.js";
const IMG = "https://images.example.com/hero.jpg?w=1600&h=900";
test("buildLensFragment emits a self-contained figure: base img + aria-hidden glass + scoped IIFE", () => {
    const out = buildLensFragment(IMG, { id: "x1", accent: "#00f0ff", label: "Product hero" });
    assert.ok(out.includes('id="asa-lens-x1"'), "root keyed by id");
    // The src attribute is HTML-escaped (& → &amp;), so it can't break out of the attribute.
    assert.ok(out.includes('class="asa-lens-base"'), "base image element present");
    assert.ok(out.includes('src="https://images.example.com/hero.jpg?w=1600&amp;h=900"'), "base src is the escaped image URL");
    assert.ok(out.includes('alt="Product hero"'), "base image carries alt text");
    assert.ok(out.includes('class="asa-lens-glass"') && out.includes('aria-hidden="true"'), "glass is decorative");
    assert.ok(out.includes("getElementById(\"asa-lens-x1\")"), "IIFE resolves its own root by id");
    assert.ok(out.trimStart().startsWith("<figure") && out.trimEnd().endsWith("</figure>"), "one figure envelope");
});
test("the loupe activates ONLY for fine hover pointers (never hijacks touch scrolling)", () => {
    const out = buildLensFragment(IMG, { id: "x2" });
    assert.ok(out.includes("(hover: hover) and (pointer: fine)"), "guards on a fine-pointer media query");
    assert.ok(out.includes("if(!fine)return"), "bails out on coarse/touch pointers");
});
test("the magnify math paints a zoomed copy centred on the cursor (cover-aware)", () => {
    const out = buildLensFragment(IMG, { id: "x3", zoom: 3, diameter: 200 });
    // backgroundSize scales the DISPLAYED (cover-fit) image by Z; backgroundPosition centres the cursor
    // point, accounting for the cover centre-crop offset. Reduces to the identity mapping at natural aspect.
    assert.ok(out.includes("var Z=3;") && out.includes("var D=200;"), "zoom + diameter baked in");
    assert.ok(out.includes("(dispW*Z)") && out.includes("(dispH*Z)"), "background-size = displayed size × zoom");
    assert.ok(out.includes("(x-offX)*Z-D/2") && out.includes("(y-offY)*Z-D/2"), "background-position centres the cursor point (cover-offset aware)");
    assert.ok(out.includes("getBoundingClientRect()"), "measures the rendered base for exact mapping");
});
test("zoom + diameter are clamped to sane ranges", () => {
    const wild = buildLensFragment(IMG, { id: "x4", zoom: 99, diameter: 5000 });
    assert.ok(wild.includes("var Z=4;"), "zoom clamped to 4");
    assert.ok(wild.includes("var D=340;"), "diameter clamped to 340");
    const tiny = buildLensFragment(IMG, { id: "x5", zoom: 0.1, diameter: 1 });
    assert.ok(tiny.includes("var Z=1.4;"), "zoom clamped up to 1.4");
    assert.ok(tiny.includes("var D=90;"), "diameter clamped up to 90");
});
test("the glass rim tints from the accent token, not a hardcoded colour", () => {
    const out = buildLensFragment(IMG, { id: "x6", accent: "var(--asa-color-accent)" });
    assert.ok(out.includes("color-mix(in oklab, var(--asa-color-accent)"), "rim uses the accent var");
});
test("reduced-motion drops the fade transition; the follow itself is instantaneous", () => {
    const out = buildLensFragment(IMG, { id: "x7" });
    assert.ok(out.includes("@media (prefers-reduced-motion: reduce)"), "carries a reduced-motion guard");
    assert.ok(out.includes(".asa-lens-glass{transition:none}"), "kills the fade under reduced motion");
});
test("the id scopes the style + IIFE so multiple lenses never collide", () => {
    const a = buildLensFragment(IMG, { id: "aa" });
    const b = buildLensFragment(IMG, { id: "bb" });
    assert.ok(a.includes("#asa-lens-aa") && !a.includes("#asa-lens-bb"), "a is scoped to aa");
    assert.ok(b.includes("#asa-lens-bb") && !b.includes("#asa-lens-aa"), "b is scoped to bb");
});
test("a </script>-bearing URL cannot break out of the inline script (jsonForScript escaping)", () => {
    const nasty = "https://x/y?a=</script><script>alert(1)</script>";
    const out = buildLensFragment(nasty, { id: "x8" });
    // The JS string literal must NOT contain a raw "<" (jsonForScript escapes it to <).
    const scriptStart = out.indexOf("var SRC=");
    const scriptSlice = out.slice(scriptStart, out.indexOf("var Z="));
    assert.ok(!scriptSlice.includes("</script>"), "no raw </script> smuggled into the SRC literal");
    assert.ok(scriptSlice.includes("\\u003c"), "the '<' is unicode-escaped");
});
test("empty imageUrl throws (a lens with nothing to magnify is a bug, not a silent no-op)", () => {
    assert.throws(() => buildLensFragment("", { id: "x9" }), /no imageUrl/);
});
// ─── Token pattern fallback ──────────────────────────────────────────────────────────────────
test("tokenLensPatternDataUri emits a decodable SVG data URI in the palette", () => {
    const uri = tokenLensPatternDataUri({ bg: "#101014", accent: "#ff5500", fg: "#f5f5f5" });
    assert.ok(uri.startsWith("data:image/svg+xml,"), "is an SVG data URI");
    const svg = decodeURIComponent(uri.slice("data:image/svg+xml,".length));
    assert.ok(svg.startsWith("<svg") && svg.trimEnd().endsWith("</svg>"), "decodes to a valid svg envelope");
    assert.ok(svg.includes('fill="#101014"') && svg.includes('fill="#ff5500"') && svg.includes('stroke="#f5f5f5"'), "uses the three token colours, none hardcoded");
});
test("the pattern carries high-frequency detail so the loupe reveals crisp edges (not a flat gradient)", () => {
    const uri = tokenLensPatternDataUri({ bg: "#000", accent: "#0af", fg: "#fff" });
    const svg = decodeURIComponent(uri.slice("data:image/svg+xml,".length));
    const dots = (svg.match(/<circle/g) ?? []).length;
    assert.ok(dots > 200, `expected a dense dot-grid, got ${dots} circles`);
});
test("the pattern is a valid magnifiable source for the fragment (round-trips through buildLensFragment)", () => {
    const uri = tokenLensPatternDataUri({ bg: "#0a0a0a", accent: "#8b5cf6", fg: "#fafafa" });
    const out = buildLensFragment(uri, { id: "p1", accent: "#8b5cf6" });
    assert.ok(out.includes('class="asa-lens-base"'), "pattern seats as the base image");
    assert.ok(out.includes("data:image/svg+xml,"), "the data URI is embedded");
});
test("aspectCss → cover-fit base + cover-aware loupe; diameter drives the loupe size", () => {
    const out = buildLensFragment("https://x/p.jpg", { id: "asp", aspectCss: "1 / 1", diameter: 260 });
    assert.ok(out.includes("aspect-ratio:1 / 1") && out.includes("object-fit:cover"), "figure is a cover-fit aspect box");
    assert.ok(out.includes("var D=260;"), "diameter honoured");
    // cover-aware loupe math: uses the natural size + cover scale + centre-crop offset.
    assert.ok(out.includes("naturalWidth") && out.includes("Math.max(r.width/natW,r.height/natH)") && out.includes("offX"), "loupe is cover-aware");
    // natural-aspect path (no aspectCss) stays height:auto and still uses the (identity-reducing) cover math.
    const nat = buildLensFragment("https://x/p.jpg", { id: "nat" });
    assert.ok(nat.includes("height:auto") && !nat.includes("aspect-ratio:"), "no aspect → natural height:auto");
});
//# sourceMappingURL=lens-fragment.test.js.map