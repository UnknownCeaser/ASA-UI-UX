import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFreezeWarp } from "./freeze-warp.js";
test("disabled → all-empty (a page that doesn't want it pays nothing)", () => {
    const w = buildFreezeWarp(false);
    assert.equal(w.defs, "");
    assert.equal(w.css, "");
    assert.equal(w.js, "");
});
test("enabled → ripple filter def built on the PROVEN feTurbulence+feDisplacementMap primitives", () => {
    const w = buildFreezeWarp(true);
    // NOT a feImage radial map (that shipped invisible in Chromium — the vignette lesson); the ripple uses
    // the same primitives as the verified liquid-glass effect.
    assert.ok(w.defs.includes('<filter id="asa-freeze-warp"'), "filter def present");
    assert.ok(w.defs.includes("feTurbulence") && w.defs.includes("feDisplacementMap"), "ripple primitives");
    assert.ok(!w.defs.includes("feImage"), "no feImage (would ship invisible in Chromium)");
    assert.ok(w.defs.includes('scale="0"'), "displacement starts settled (scale 0); JS ramps peak→0");
});
test("the CSS carries the always-on radial zoom + fade settle (works with the filter no-op'd)", () => {
    const w = buildFreezeWarp(true);
    assert.ok(w.css.includes(".asa-warp-in{") && w.css.includes("transform:scale(1.14)"), "from-state = a radial zoom");
    assert.ok(w.css.includes(".asa-warp-in.asa-warp-done{") && w.css.includes("transform:none"), "settles to normal");
    assert.ok(w.css.includes("transition:opacity") && w.css.includes("cubic-bezier"), "eased settle");
});
test("reduced-motion shows the target instantly — no zoom, no ripple, no filter", () => {
    const w = buildFreezeWarp(true);
    assert.ok(w.css.includes("@media (prefers-reduced-motion: reduce)"), "css guard present");
    assert.ok(/reduce\)\{\.asa-warp-in\{opacity:1;transform:none;filter:none;transition:none\}/.test(w.css), "forces final state");
    assert.ok(w.js.includes("if(reduce){") && w.js.includes("asa-warp-done"), "js reveals instantly under reduce");
});
test("the JS ramps the shared displacement scale peak→0 then STRIPS the filter (zero settled cost)", () => {
    const w = buildFreezeWarp(true);
    assert.ok(w.js.includes("#asa-freeze-warp feDisplacementMap"), "targets the shared filter's displacement");
    assert.ok(w.js.includes("PEAK") && w.js.includes("setAttribute('scale'"), "ramps the scale attribute");
    assert.ok(w.js.includes("1-Math.pow(1-k,3)"), "easeOutCubic ramp");
    assert.ok(w.js.includes("el.style.filter=''"), "clears the filter when the ramp completes");
});
test("the JS is one DOM-ready-guarded script and no-ops when nothing opted in", () => {
    const w = buildFreezeWarp(true);
    assert.equal((w.js.match(/<script>/g) ?? []).length, 1, "exactly one script");
    assert.ok(w.js.includes("DOMContentLoaded") && w.js.includes("readyState"), "runs after DOM parse");
    assert.ok(w.js.includes("if(!targets.length)return"), "no .asa-warp-in → the script is inert");
});
//# sourceMappingURL=freeze-warp.test.js.map