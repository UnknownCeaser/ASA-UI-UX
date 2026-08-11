import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCHETYPES, getArchetype } from "../../archetypes/index.js";
import { resolveDesignSystem } from "../resolve.js";
import { INTENT_NAMES, toScopperBrief } from "./toScopperBrief.js";
// The full set of built scopper demo scenes (mirrors ScopperDemo / showcase.ts ShowcaseKind subset).
const ALL_DEMOS = ["tree", "pond", "flame", "reactive", "kenburns", "trackpulse", "embers", "reaction", "fluids", "rig"];
test("toScopperBrief maps EVERY archetype to a valid intent + a real (built) demo scene", () => {
    for (const a of ARCHETYPES) {
        const ds = resolveDesignSystem(a, { id: "v", prompt: "x" });
        const b = toScopperBrief(ds);
        assert.ok(INTENT_NAMES.includes(b.intent), `${a.id} → a known intent`);
        assert.ok(ALL_DEMOS.includes(b.demo), `${a.id} → a built demo scene (got ${b.demo})`);
        assert.deepEqual(b.tokensConsumed, ["color.bg", "color.accent"]);
        assert.equal(b.palette.bg, ds.tokens.color.bg.hex, "projects the system bg");
        assert.equal(b.palette.accent, ds.tokens.color.accent.hex, "projects the system accent (for the tint)");
    }
});
test("all 17 archetypes reach a spread of demo scenes (coverage widened beyond tree/pond/flame)", () => {
    const seen = new Set();
    for (const a of ARCHETYPES) {
        seen.add(toScopperBrief(resolveDesignSystem(a, { id: a.id })).demo);
    }
    // The three synth bases plus at least a few of the richer authored scenes must be reachable.
    for (const base of ["tree", "pond", "flame"])
        assert.ok(seen.has(base), `${base} reachable`);
    assert.ok(seen.size >= 6, `at least 6 distinct scenes reached across 17 archetypes (got ${seen.size})`);
});
test("a subject keyword biases the demo scene over the archetype/intent default", () => {
    const ds = resolveDesignSystem(getArchetype("brutalist-maximalist"), { id: "a" }); // archetype→flame
    assert.equal(toScopperBrief(ds).demo, "flame", "no subject → archetype default");
    assert.equal(toScopperBrief(ds, "calm ocean waves").demo, "pond", "water subject → pond");
    assert.equal(toScopperBrief(ds, "a growing forest").demo, "tree", "nature subject → tree");
    assert.equal(toScopperBrief(ds, "neon energy burst").demo, "flame", "energy subject → flame");
    assert.equal(toScopperBrief(ds, "rising smoke plume").demo, "fluids", "smoke subject → fluids");
    assert.equal(toScopperBrief(ds, "glowing embers").demo, "embers", "ember subject → embers");
    assert.equal(toScopperBrief(ds, "aerial landscape vista").demo, "kenburns", "landscape subject → kenburns");
});
test("toScopperBrief reflects archetype energy (tense archetypes → flame, dreamy → pond)", () => {
    const tense = toScopperBrief(resolveDesignSystem(getArchetype("brutalist-maximalist"), { id: "a" }));
    assert.equal(tense.intent, "tense");
    assert.equal(tense.demo, "flame");
    const dreamy = toScopperBrief(resolveDesignSystem(getArchetype("y2k-vaporwave"), { id: "b" }));
    assert.equal(dreamy.intent, "dreamy");
    assert.equal(dreamy.demo, "pond");
});
test("toScopperBrief falls back to 'reveal' + a real demo for an unknown archetype", () => {
    const ds = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "v" });
    ds.meta.archetypeId = "no-such-archetype";
    const b = toScopperBrief(ds);
    assert.equal(b.intent, "reveal");
    assert.ok(ALL_DEMOS.includes(b.demo), "unknown archetype still yields a built demo scene");
});
//# sourceMappingURL=toScopperBrief.test.js.map