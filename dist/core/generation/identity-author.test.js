import { test } from "node:test";
import assert from "node:assert/strict";
// The author resolves provider config (model/key/toolChoice shape) before invoking the injected
// fake; give it a concrete provider so the hermetic tests never hit the fail-open path for the
// wrong reason. Test files run in their own process — no cross-file leakage.
process.env["ASA_PROVIDER"] = "zai";
process.env["ZAI_API_KEY"] = "test-key";
import { authorIdentity, validateTake, mergeAuthoredIdentity, contrastRatio } from "./identity-author.js";
import { getArchetype } from "../archetypes/index.js";
import { displaySiblingsFor } from "../design-system/font-vocab.js";
const ARCH = getArchetype("terminal-interactive");
/** A fake completeSimple that returns the given tool-call arguments (or no tool call at all). */
function fakeComplete(args) {
    return (async () => ({
        content: args === null ? [{ type: "text", text: "prose instead of a tool call" }] : [{ type: "toolCall", id: "t1", name: "submit_identity_take", arguments: args }],
        usage: { input: 100, output: 50 },
    }));
}
const GOOD_TAKE = {
    name: "Ember Terminal",
    concept: "The whole page is one long uptime log that scrolls into being",
    palette: { bg: "#0b0e14", fg: "#e8f0ff", accent: "#ff9f43", muted: "#8892a6", surface: "#131826" },
    displayFace: displaySiblingsFor(ARCH.typographyStance)[0],
    techniques: ["Log-line reveal cadence", "Amber phosphor glow on interactive rows"],
    voiceTone: "dry, precise, quietly funny",
    antiPatterns: ["No rounded cards", "No gradient text"],
};
test("a valid authored take survives validation and reaches every field", async () => {
    const take = await authorIdentity(ARCH, "a devtools landing page", { complete: fakeComplete(GOOD_TAKE) });
    assert.ok(take, "valid take must not be dropped");
    assert.equal(take.name, "Ember Terminal");
    assert.equal(take.palette?.bg, "#0b0e14");
    assert.equal(take.displayFace, GOOD_TAKE.displayFace);
    assert.equal(take.voice?.tone, "dry, precise, quietly funny");
    assert.equal(take.antiPatterns?.length, 2);
});
test("an unreadable palette (contrast < 4.5) is dropped WHOLE while the rest of the take survives", async () => {
    const bad = { ...GOOD_TAKE, palette: { bg: "#888888", fg: "#999999", accent: "#ff9f43", muted: "#8892a6", surface: "#131826" } };
    assert.ok(contrastRatio("#888888", "#999999") < 4.5, "fixture must actually fail contrast");
    const take = await authorIdentity(ARCH, "p", { complete: fakeComplete(bad) });
    assert.ok(take);
    assert.equal(take.palette, undefined, "illegible palette dropped");
    assert.equal(take.name, "Ember Terminal", "the rest of the take stands");
});
test("invalid hexes and off-vocab display faces are dropped; caps clamp runaway lists", () => {
    const raw = {
        name: "x".repeat(200),
        concept: "c",
        palette: { bg: "#0b0e14", fg: "not-a-color", accent: "#ff9f43", muted: "#8892a6", surface: "#131826" },
        displayFace: "Comic Sans MS",
        techniques: ["a", "b", "c", "d", "e", "f", "g", "h"],
        antiPatterns: ["1", "2", "3", "4", "5", "6", "7"],
    };
    const take = validateTake(raw, ARCH);
    assert.equal(take.palette, undefined, "one bad hex kills the palette");
    assert.equal(take.displayFace, undefined, "off-vocab face dropped");
    assert.equal(take.name.length, 60, "name clamped");
    assert.equal(take.techniques.length, 6, "techniques capped");
    assert.equal(take.antiPatterns.length, 5, "anti-patterns capped");
});
test("fail-open: no tool call → null; a throwing model → null", async () => {
    assert.equal(await authorIdentity(ARCH, "p", { complete: fakeComplete(null) }), null);
    const throwing = (async () => {
        throw new Error("provider down");
    });
    assert.equal(await authorIdentity(ARCH, "p", { complete: throwing }), null);
});
test("ASA_IDENTITY_AUTHOR=off short-circuits without calling the model", async () => {
    process.env["ASA_IDENTITY_AUTHOR"] = "off";
    try {
        let called = false;
        const spy = (async () => {
            called = true;
            return { content: [] };
        });
        assert.equal(await authorIdentity(ARCH, "p", { complete: spy }), null);
        assert.equal(called, false, "kill switch must not spend a model call");
    }
    finally {
        delete process.env["ASA_IDENTITY_AUTHOR"];
    }
});
test("mergeAuthoredIdentity: signature moment leads the techniques; the archetype's soul is kept", () => {
    const take = { concept: "one long uptime log", techniques: ["move A"], name: "Ember Terminal" };
    const merged = mergeAuthoredIdentity(ARCH, take);
    assert.equal(merged.id, ARCH.id, "id (lineage) unchanged");
    assert.equal(merged.colorMood, ARCH.colorMood, "mood unchanged");
    assert.equal(merged.name, "Ember Terminal");
    assert.ok(merged.techniques[0].startsWith("Signature moment:"));
    assert.deepEqual(merged.techniques.slice(1), ["move A"]);
    // No authored techniques → house techniques stand behind the signature.
    const onlyConcept = mergeAuthoredIdentity(ARCH, { concept: "x" });
    assert.deepEqual(onlyConcept.techniques.slice(1), ARCH.techniques);
});
test("secondary-text legibility gates: muted must hit 2.5:1 and accent 2:1 on bg, else the palette drops", () => {
    // muted == bg → invisible captions; the palette must fall back whole.
    const invisibleMuted = { ...GOOD_TAKE, palette: { ...GOOD_TAKE.palette, muted: GOOD_TAKE.palette.bg } };
    assert.equal(validateTake(invisibleMuted, ARCH).palette, undefined, "muted==bg dropped");
    // near-bg accent → the 'one loud colour' that never registers.
    const mutedAccent = { ...GOOD_TAKE, palette: { ...GOOD_TAKE.palette, accent: "#141926" } };
    assert.ok(contrastRatio("#0b0e14", "#141926") < 2.0, "fixture accent must actually fail");
    assert.equal(validateTake(mutedAccent, ARCH).palette, undefined, "invisible accent dropped");
    // the good take still passes both new gates.
    assert.ok(validateTake(GOOD_TAKE, ARCH).palette, "legible palette survives");
});
//# sourceMappingURL=identity-author.test.js.map