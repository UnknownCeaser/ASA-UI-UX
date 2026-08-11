import { test } from "node:test";
import assert from "node:assert/strict";
import { applyLens, isLensPreset, LENS_PRESETS, buildPageFilterRegistry, isPageEffect, pageFilterClass, pageFilterId, PAGE_EFFECTS, PAGE_SAFE_EFFECTS, MEDIA_ONLY_EFFECTS, ANIMATED_EFFECTS, } from "./lens.js";
const SVG = '<svg viewBox="0 0 512 512"><circle cx="256" cy="256" r="100" fill="#f00"/></svg>';
test("applyLens injects the filter into defs and wraps the content in a filtered group", () => {
    const out = applyLens(SVG, "chroma");
    assert.ok(out.includes('<filter id="asa-lens-chroma"'), "filter def present");
    assert.ok(out.includes("feColorMatrix") && out.includes("feOffset"), "chromatic aberration ops");
    assert.ok(out.includes('filter="url(#asa-lens-chroma)"'), "content is filtered");
    assert.ok(out.includes('<circle cx="256"'), "original content preserved");
    assert.ok(out.startsWith("<svg") && out.trimEnd().endsWith("</svg>"), "still a valid SVG envelope");
});
test("every lens preset produces a filter + a filtered wrap", () => {
    for (const p of LENS_PRESETS) {
        const out = applyLens(SVG, p);
        assert.ok(out.includes(`<filter id="asa-lens-${p}"`), `${p} filter`);
        assert.ok(out.includes(`filter="url(#asa-lens-${p})"`), `${p} applied`);
    }
});
test("applyLens leaves a non-SVG string unchanged", () => {
    assert.equal(applyLens("not an svg", "bloom"), "not an svg");
});
test("isLensPreset guards the preset set", () => {
    assert.ok(isLensPreset("halo"));
    assert.ok(!isLensPreset("sepia"));
    assert.ok(!isLensPreset(42));
});
// ─── Page-scope filter registry (W0+W1) ────────────────────────────────────────
test("buildPageFilterRegistry with no effects is byte-lean (empty defs + css)", () => {
    const reg = buildPageFilterRegistry([]);
    assert.equal(reg.defs, "", "no defs for an effect-free page");
    assert.equal(reg.css, "", "no css for an effect-free page");
    assert.deepEqual(reg.effects, []);
});
test("the registry builds a valid hidden <svg><defs> with a <filter> per requested effect", () => {
    const reg = buildPageFilterRegistry(PAGE_EFFECTS);
    assert.ok(reg.defs.includes("<svg") && reg.defs.includes("</svg>"), "defs are wrapped in an svg envelope");
    assert.ok(reg.defs.includes("<defs>") && reg.defs.includes("</defs>"), "a <defs> block is present");
    assert.ok(reg.defs.includes('aria-hidden="true"') && reg.defs.includes("width:0"), "the svg container is hidden + off the a11y tree");
    // filter-based effects emit a <filter> def keyed by id + a class mapping to filter:url(#id). vignette
    // is CSS-only (a ::after radial overlay — the feImage gradient shipped invisible), so it has NO def.
    for (const e of PAGE_EFFECTS) {
        assert.ok(reg.css.includes(`.${pageFilterClass(e)}`), `${e} class binding present`);
        if (e === "vignette") {
            assert.ok(!reg.defs.includes(`<filter id="${pageFilterId(e)}"`), "vignette has NO filter def (CSS-only)");
            assert.ok(reg.css.includes("radial-gradient") && reg.css.includes("::after"), "vignette darkens via a ::after radial overlay");
        }
        else {
            assert.ok(reg.defs.includes(`<filter id="${pageFilterId(e)}"`), `${e} filter def present`);
            assert.ok(reg.css.includes(`url(#${pageFilterId(e)})`), `${e} class maps to filter:url(#id)`);
        }
    }
});
test("each named filter uses the SVG primitive it is built from", () => {
    const reg = buildPageFilterRegistry(PAGE_EFFECTS);
    assert.ok(reg.defs.includes("feTurbulence"), "grain/glass use feTurbulence");
    assert.ok(reg.defs.includes("feDisplacementMap"), "liquid-glass uses feDisplacementMap");
    assert.ok(reg.defs.includes("feComponentTransfer"), "grain dials strength via feComponentTransfer");
    assert.ok(reg.defs.includes("feBlend"), "grain soft-light-blends the noise so it reads on any bg");
    assert.ok(reg.defs.includes("feColorMatrix") && reg.defs.includes("feOffset"), "chroma splits the RGB channels");
    // chroma must ADD the channels (feComposite arithmetic), not feMerge-stack them — stacking opaque
    // channel layers flattens a full-colour photo to its top channel (the green-wash the smoke-test caught).
    assert.ok(reg.defs.includes('operator="arithmetic"'), "chroma recombines the channels additively");
});
test("effects tint from design tokens, never hardcoded hex", () => {
    const reg = buildPageFilterRegistry(["chroma", "halo", "glass", "vignette"]);
    assert.ok(reg.css.includes("var(--asa-color-accent)"), "chroma/halo/glass tint from the accent token");
    assert.ok(reg.css.includes("var(--asa-color-bg)"), "vignette leans on the bg token");
    // The class CSS must not smuggle in literal colours — tints come only from --asa-* vars.
    assert.doesNotMatch(reg.css, /#[0-9a-fA-F]{3,8}\b/, "no hardcoded hex in the class CSS tints");
});
test("animated effects ship a prefers-reduced-motion static fallback; static effects do not", () => {
    const animated = buildPageFilterRegistry(ANIMATED_EFFECTS);
    assert.ok(animated.css.includes("@media (prefers-reduced-motion: reduce)"), "grain/glass carry a reduced-motion guard");
    // a purely-static effect (vignette) needs no motion guard → keep the output minimal
    const staticOnly = buildPageFilterRegistry(["vignette"]);
    assert.ok(!staticOnly.css.includes("prefers-reduced-motion"), "a non-animated effect emits no motion guard");
});
test("body-copy-safe subset is disjoint from the media-only subset", () => {
    // The two tiers must partition the animated/distorting effects away from the page-safe texture ones.
    for (const e of PAGE_SAFE_EFFECTS) {
        assert.ok(!MEDIA_ONLY_EFFECTS.includes(e), `${e} is page-safe → must NOT be media-only`);
    }
    for (const e of MEDIA_ONLY_EFFECTS) {
        assert.ok(!PAGE_SAFE_EFFECTS.includes(e), `${e} is media-only → must NOT be page-safe`);
    }
    // together they cover the whole effect set (no effect is untiered)
    const union = new Set([...PAGE_SAFE_EFFECTS, ...MEDIA_ONLY_EFFECTS]);
    assert.equal(union.size, PAGE_EFFECTS.length, "every effect belongs to exactly one tier");
    // the distorting (letterform-warping) effects are the media-only ones
    assert.deepEqual([...MEDIA_ONLY_EFFECTS].sort(), ["chroma", "glass", "halo"]);
    assert.deepEqual([...PAGE_SAFE_EFFECTS].sort(), ["grain", "vignette"]);
});
test("registry dedupes + ignores unknown effects and preserves order", () => {
    const reg = buildPageFilterRegistry([
        "grain",
        "grain",
        "chroma",
        "not-an-effect",
    ]);
    assert.deepEqual(reg.effects, ["grain", "chroma"], "deduped, unknowns dropped, order kept");
});
test("isPageEffect guards the effect set", () => {
    assert.ok(isPageEffect("grain"));
    assert.ok(isPageEffect("glass"));
    assert.ok(!isPageEffect("bloom"), "asset-only preset is not a page effect");
    assert.ok(!isPageEffect(7));
});
test("registry defs satisfy vibe-composer detectPrimitives('svg-filter')", () => {
    // detectPrimitives records 'svg-filter' when the lowered HTML has '<filter' AND one of
    // fedisplacementmap / feturbulence / fecolormatrix. Any non-empty registry must trip that scan
    // so the primitive auto-registers with no change to the detector.
    const detects = (html) => {
        const lowered = html.toLowerCase();
        return (lowered.includes("<filter") &&
            (lowered.includes("fedisplacementmap") ||
                lowered.includes("feturbulence") ||
                lowered.includes("fecolormatrix")));
    };
    // vignette is CSS-only (no <filter> def) → it is intentionally NOT an svg-filter primitive; every
    // FILTER-based effect must trip the scan so the primitive auto-registers with no detector change.
    for (const e of PAGE_EFFECTS) {
        if (e === "vignette") {
            assert.equal(buildPageFilterRegistry([e]).defs, "", "vignette emits no filter def (CSS-only)");
            continue;
        }
        assert.ok(detects(buildPageFilterRegistry([e]).defs), `${e} defs are seen as svg-filter`);
    }
});
//# sourceMappingURL=lens.test.js.map