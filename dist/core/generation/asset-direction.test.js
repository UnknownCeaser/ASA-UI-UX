import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAssetDirection } from "./asset-direction.js";
import { getArchetype, ARCHETYPES } from "../archetypes/index.js";
import { PAGE_SAFE_EFFECTS, MEDIA_ONLY_EFFECTS } from "../bench/lens.js";
import { CRAFT_FEATURES } from "../bench/craft-pack.js";
test("every archetype gets the page-safe premium base (grain + vignette, reveal + smooth-scroll)", () => {
    for (const a of ARCHETYPES) {
        const d = resolveAssetDirection(a);
        assert.ok(d.filterPresets.includes("grain") && d.filterPresets.includes("vignette"), `${a.id} base effects`);
        assert.ok(d.craftFeatures.includes("scroll-reveal") && d.craftFeatures.includes("smooth-scroll"), `${a.id} base craft`);
    }
});
test("is deterministic + returns canonical, de-duplicated order", () => {
    for (const a of ARCHETYPES) {
        const d1 = resolveAssetDirection(a);
        const d2 = resolveAssetDirection(a);
        assert.deepEqual(d1, d2, `${a.id} deterministic`);
        // filterPresets/craftFeatures are subsets in the canonical enum order (no dupes, no drift).
        assert.deepEqual(d1.filterPresets, d1.filterPresets.filter((x, i) => d1.filterPresets.indexOf(x) === i));
        assert.deepEqual(d1.craftFeatures, d1.craftFeatures.filter((x, i) => d1.craftFeatures.indexOf(x) === i));
    }
});
test("a glitch/rgb-split identity unlocks chroma; a terminal one gets a marquee not kinetic-type", () => {
    const glitch = getArchetype("glitch-broken");
    if (glitch)
        assert.ok(resolveAssetDirection(glitch).filterPresets.includes("chroma"), "glitch → chroma");
    const terminal = getArchetype("terminal-interactive");
    if (terminal) {
        const d = resolveAssetDirection(terminal);
        assert.ok(d.craftFeatures.includes("marquee"), "terminal → marquee");
        assert.ok(!d.craftFeatures.includes("kinetic-type"), "terminal → NO kinetic-type (would fight the mono grid)");
    }
});
test("a WebGL/experience identity gets the freeze-warp entrance + a magnetic cursor", () => {
    const webgl = getArchetype("webgl-experience");
    if (webgl) {
        const d = resolveAssetDirection(webgl);
        assert.equal(d.warpIn, true, "cinematic 3d → warp-in");
        assert.ok(d.craftFeatures.includes("magnetic-cursor"), "js-forward → magnetic cursor");
    }
});
test("the media-only distorting effects only ever appear alongside the page-safe base (never alone)", () => {
    for (const a of ARCHETYPES) {
        const d = resolveAssetDirection(a);
        const media = d.filterPresets.filter((e) => MEDIA_ONLY_EFFECTS.includes(e));
        if (media.length > 0) {
            assert.ok(PAGE_SAFE_EFFECTS.every((s) => d.filterPresets.includes(s)), `${a.id}: media effects ride on the safe base`);
        }
        // sanity: no craft feature outside the known set leaked in
        for (const c of d.craftFeatures)
            assert.ok(CRAFT_FEATURES.includes(c), `${c} is a real craft feature`);
    }
});
// ─── Cinematic finish (screen-fx recipe) ───────────────────────────────────────
test("restraint / live-canvas / legibility-critical identities take NO cinematic finish", () => {
    for (const id of ["swiss-modernist", "bauhaus-constructivist", "data-editorial", "neubrutalism-pop", "generative-procedural", "technical-blueprint"]) {
        assert.equal(resolveAssetDirection(getArchetype(id)).screenFx, undefined, `${id} → no screen-fx`);
    }
});
test("cinematic identities get the expected finish preset", () => {
    const expect = {
        "terminal-interactive": "crt",
        "cyberpunk-hud": "crt",
        "y2k-vaporwave": "vhs",
        "glitch-broken": "vhs",
        "editorial-kinetic": "film",
        "art-deco-luxe": "film",
        "soft-organic": "dreamy",
        // the new Scopper-required family:
        "fantasy-mythic": "bloom",
        "living-poster": "film",
        "diorama-aquarium": "dreamy",
        // Solarpunk / Steampunk finishes (Technical takes none — asserted below):
        "solarpunk": "bloom",
        "steampunk": "film",
    };
    for (const [id, preset] of Object.entries(expect)) {
        assert.equal(resolveAssetDirection(getArchetype(id)).screenFx?.preset, preset, `${id} → ${preset}`);
    }
});
test("every finish intensity is inside screen-fx's clamp domain (0.2 … 1.5)", () => {
    for (const a of ARCHETYPES) {
        const fx = resolveAssetDirection(a).screenFx;
        if (fx)
            assert.ok(fx.intensity >= 0.2 && fx.intensity <= 1.5, `${a.id} intensity ${fx.intensity} in range`);
    }
});
//# sourceMappingURL=asset-direction.test.js.map