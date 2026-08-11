import { test } from "node:test";
import assert from "node:assert/strict";
import { SCREEN_FX_PRESETS, SCREEN_FX_PRESET_NAMES, scaleChain, buildScreenFxFragment, } from "./screen-fx.js";
import { normalizeChain } from "./ascii-engine/postfx.js";
const KNOWN = new Set(["bloom", "chromatic", "vignette", "scanlines", "grain", "gradientOverlay"]);
test("every preset is a valid, non-empty PostChain of known passes", () => {
    assert.deepEqual(SCREEN_FX_PRESET_NAMES, ["crt", "bloom", "film", "vhs", "dreamy", "grade"]);
    for (const name of SCREEN_FX_PRESET_NAMES) {
        const chain = SCREEN_FX_PRESETS[name];
        assert.ok(chain.length > 0, `${name} has passes`);
        for (const p of chain)
            assert.ok(KNOWN.has(p.kind), `${name} uses only known passes (${p.kind})`);
        // Already-valid → normalize is a no-op on the kinds/lengths.
        assert.equal(normalizeChain(chain).length, chain.length, `${name} survives normalize`);
    }
});
test("scaleChain scales strength params and re-clamps to range; geometry is left alone", () => {
    // bloom strength maxes at 1.5 → ×3 clamps; radius (geometry) is untouched.
    const boosted = scaleChain([{ kind: "bloom", threshold: 0.5, radius: 6, strength: 0.7 }], 3);
    const b = boosted[0];
    assert.equal(b.kind, "bloom");
    assert.equal(b.strength, 1.5, "strength clamps to its max");
    assert.equal(b.radius, 6, "radius (geometry) is not scaled");
    const softer = scaleChain([{ kind: "grain", amount: 0.4 }], 0.5);
    assert.equal(softer[0].amount, 0.2, "amount scales down");
});
test("buildScreenFxFragment emits a scoped, self-contained <canvas> effect with the chain as JSON", () => {
    const frag = buildScreenFxFragment({ id: "a1", imageUrl: "https://ex.test/hero.jpg", chain: SCREEN_FX_PRESETS.crt });
    assert.ok(frag.includes('id="asa-screenfx-a1"'), "scoped container id");
    assert.ok(frag.includes("<canvas") && frag.includes("<script"), "canvas + inline runtime");
    assert.ok(frag.includes('class="asa-screenfx-fallback"') && frag.includes("https://ex.test/hero.jpg"), "plain <img> fallback carries the url");
    assert.ok(frag.includes('role="img"') && frag.includes("aria-label="), "accessible");
    assert.ok(frag.includes("prefers-reduced-motion"), "reduced-motion is guarded");
    assert.ok(frag.includes("requestAnimationFrame"), "animates (grain scroll) when motion is allowed");
    assert.ok(frag.includes("__asaScreenFx"), "exposes an observability handle");
    // crt's declarative stack is embedded verbatim.
    assert.ok(frag.includes('"kind":"scanlines"') && frag.includes('"kind":"chromatic"'), "the chain rides along as JSON");
});
test("gradientOverlay's palette NAME is resolved to explicit stops in the embed (runtime needs no palette table)", () => {
    const frag = buildScreenFxFragment({ id: "g", imageUrl: "data:image/png;base64,AA", chain: SCREEN_FX_PRESETS.grade });
    assert.ok(frag.includes('"stops"'), "gradientOverlay carries resolved rgb stops");
    assert.ok(!frag.includes('"palette"'), "the palette NAME is not shipped (resolved at build time)");
});
test("sizing: aspectCss → aspect-ratio box; otherwise a fixed height", () => {
    const a = buildScreenFxFragment({ id: "s1", imageUrl: "x", chain: SCREEN_FX_PRESETS.bloom, aspectCss: "16 / 9" });
    assert.ok(a.includes("aspect-ratio:16 / 9"), "honours the requested aspect");
    const h = buildScreenFxFragment({ id: "s2", imageUrl: "x", chain: SCREEN_FX_PRESETS.bloom, height: 300 });
    assert.ok(h.includes("height:300px"), "otherwise a fixed height");
});
test("hostile label/url can't break out of the fragment (attr + <script> escaping)", () => {
    const frag = buildScreenFxFragment({
        id: "x",
        imageUrl: 'https://ex.test/a.jpg"><script>alert(1)</script>',
        chain: SCREEN_FX_PRESETS.film,
        label: "<img onerror=alert(1)>",
    });
    // The label lands in an attribute → angle brackets are stripped so no tag can open.
    const labelAttr = /aria-label="([^"]*)"/.exec(frag)?.[1] ?? "";
    assert.ok(!labelAttr.includes("<") && !labelAttr.includes(">"), "label is angle-bracket free");
    // The url is embedded in <script> via jsonForScript, so its "</script>" is neutralised (<): the
    // fragment has exactly ONE real closing </script> and the injected script never becomes live markup.
    assert.equal((frag.match(/<\/script>/g) ?? []).length, 1, "no premature </script> from the url");
    assert.ok(!frag.includes("<script>alert"), "the injected <script> is not live markup");
});
//# sourceMappingURL=screen-fx.test.js.map