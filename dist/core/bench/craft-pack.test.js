import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCraftPack, isCraftFeature, craftClass, CRAFT_FEATURES, } from "./craft-pack.js";
test("no features → byte-lean (empty css + js)", () => {
    const pack = buildCraftPack([]);
    assert.equal(pack.css, "");
    assert.equal(pack.js, "");
    assert.deepEqual(pack.features, []);
});
test("every feature emits its class rules; animated ones carry a reduced-motion fallback", () => {
    const pack = buildCraftPack(CRAFT_FEATURES);
    for (const f of CRAFT_FEATURES) {
        // smooth-scroll is intentionally class-less (a page-wide `html {}` behaviour, no per-element opt-in).
        if (f === "smooth-scroll") {
            assert.ok(pack.css.includes("scroll-behavior:smooth"), "smooth-scroll css present (page-wide, no class)");
            continue;
        }
        assert.ok(pack.css.includes(`.${craftClass(f)}`), `${f} css present`);
    }
    // Each animated feature must ship a prefers-reduced-motion guard (smooth-scroll's is inverted —
    // it ENABLES only under no-preference).
    const reduceGuards = (pack.css.match(/@media \(prefers-reduced-motion/g) ?? []).length;
    assert.ok(reduceGuards >= 4, `expected reduced-motion guards on the animated features, got ${reduceGuards}`);
    assert.ok(pack.css.includes("@media (prefers-reduced-motion: no-preference){html{scroll-behavior:smooth}"), "smooth-scroll only enables under no-preference");
});
test("colour comes from --asa-* tokens, never hardcoded hex (only var fallbacks allowed)", () => {
    const pack = buildCraftPack(["magnetic-cursor"]);
    assert.ok(pack.css.includes("var(--asa-color-accent"), "cursor tints from the accent token");
    // The only hex permitted is inside a var() fallback (var(--asa-color-accent,#fff)); no bare hex tints.
    const bareHex = pack.css.match(/(^|[^,(])#[0-9a-fA-F]{3,8}\b/g) ?? [];
    assert.deepEqual(bareHex, [], `no bare hardcoded hex, found ${JSON.stringify(bareHex)}`);
});
test("the JS is ONE script tag, DOM-ready-guarded, and only includes requested sub-scripts", () => {
    const pack = buildCraftPack(["marquee"]);
    assert.equal((pack.js.match(/<script>/g) ?? []).length, 1, "exactly one <script>");
    assert.ok(pack.js.includes("DOMContentLoaded") && pack.js.includes("readyState"), "runs after DOM parse");
    assert.ok(pack.js.includes("asa-marquee-track"), "marquee sub-script present");
    assert.ok(!pack.js.includes("asa-cursor-dot"), "cursor sub-script absent (not requested)");
    assert.ok(!pack.js.includes("IntersectionObserver"), "IO helper absent (no reveal/kinetic requested)");
});
test("the IntersectionObserver helper is shared once across reveal + kinetic", () => {
    const pack = buildCraftPack(["scroll-reveal", "kinetic-type"]);
    assert.equal((pack.js.match(/new IntersectionObserver/g) ?? []).length, 1, "one shared observer");
    assert.ok(pack.js.includes("window.__asaIO"), "memoised on window so it is created once");
    assert.ok(pack.js.includes(".asa-scroll-reveal") && pack.js.includes(".asa-kinetic-type"), "both register targets");
});
test("smooth-scroll is CSS-only (no JS sub-script)", () => {
    const pack = buildCraftPack(["smooth-scroll"]);
    assert.ok(pack.css.includes("scroll-behavior:smooth"), "css present");
    assert.equal(pack.js, "", "smooth-scroll needs no JS → empty js");
});
test("marquee duplicates the track by CLONING nodes (no innerHTML re-parse / XSS surface)", () => {
    const pack = buildCraftPack(["marquee"]);
    assert.ok(pack.js.includes("cloneNode(true)"), "duplicates via cloneNode");
    assert.ok(!pack.js.includes(".innerHTML="), "never assigns innerHTML");
    assert.ok(pack.js.includes("dataset.asaDoubled"), "idempotent (won't double twice)");
});
test("kinetic-type + magnetic-cursor sub-scripts are idempotent (guard against re-running)", () => {
    const pack = buildCraftPack(["kinetic-type", "magnetic-cursor"]);
    assert.ok(pack.js.includes("dataset.asaSplit"), "kinetic won't re-split");
    assert.ok(pack.js.includes("querySelector('.asa-cursor-dot')"), "cursor won't add a second dot");
    assert.ok(pack.js.includes("(hover: hover) and (pointer: fine)"), "cursor is fine-pointer-only");
});
test("registry dedupes + ignores unknown features and preserves order", () => {
    const pack = buildCraftPack([
        "marquee",
        "marquee",
        "scroll-reveal",
        "not-a-feature",
    ]);
    assert.deepEqual(pack.features, ["marquee", "scroll-reveal"], "deduped, unknowns dropped, order kept");
});
test("isCraftFeature guards the set", () => {
    assert.ok(isCraftFeature("kinetic-type"));
    assert.ok(isCraftFeature("marquee"));
    assert.ok(!isCraftFeature("grain"), "a page effect is not a craft feature");
    assert.ok(!isCraftFeature(5));
});
//# sourceMappingURL=craft-pack.test.js.map