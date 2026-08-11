import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "./resolve.js";
import { toDtcg, fromDtcg } from "./dtcg.js";
import { toDesignMd } from "./projections/toDesignMd.js";
import { validateDesignSystem } from "./validate.js";
/** A resolved identity enriched with the V6 voice + anti-patterns. */
function sampleDs() {
    const ds = resolveDesignSystem(getArchetype("swiss-modernist"), { id: "sys1", name: "Helvetica House", prompt: "a design studio" });
    return {
        ...ds,
        voice: { tone: "precise, quiet, confident", vocabulary: ["clarity", "system"], avoid: ["revolutionary", "game-changing"] },
        antiPatterns: ["never use a purple gradient", "never center everything"],
    };
}
test("toDtcg → fromDtcg round-trips the full identity byte-stable (assets excepted)", () => {
    const ds = sampleDs();
    const back = fromDtcg(toDtcg(ds));
    assert.deepEqual(back.tokens, ds.tokens, "tokens survive the DTCG round-trip");
    assert.deepEqual(back.meta, ds.meta, "meta (id/name/archetype/prompt/version) survives");
    assert.equal(back.brief, ds.brief, "brief survives in $extensions");
    assert.deepEqual(back.voice, ds.voice, "voice survives");
    assert.deepEqual(back.antiPatterns, ds.antiPatterns, "anti-patterns survive");
    assert.deepEqual(back, ds, "the whole DesignSystem round-trips");
});
test("a reconstructed identity passes validateDesignSystem (safe to commit)", () => {
    const back = fromDtcg(toDtcg(sampleDs()));
    assert.deepEqual(validateDesignSystem(back).errors, [], "imported identity is valid");
});
test("fromDtcg rejects a doc that isn't an ASA identity file", () => {
    assert.throws(() => fromDtcg({ color: {}, $description: "some other tokens" }), /not an ASA identity file/);
});
test("toDesignMd renders the 9 sections incl. voice + anti-patterns", () => {
    const md = toDesignMd(sampleDs());
    assert.match(md, /^# Helvetica House/, "titled by the identity name");
    assert.match(md, /## 2\. Color Palette & Roles/);
    assert.match(md, /## 7\. Voice/);
    assert.match(md, /precise, quiet, confident/, "voice tone present");
    assert.match(md, /## 8\. Anti-patterns/);
    assert.match(md, /never use a purple gradient/, "anti-pattern present");
});
test("legacy identity (no voice/anti-patterns) still exports + round-trips", () => {
    const ds = resolveDesignSystem(getArchetype("fantasy-mythic"), { id: "leg", prompt: "x" });
    const back = fromDtcg(toDtcg(ds));
    assert.deepEqual(back, ds, "no voice/anti-patterns → still byte-stable");
    assert.match(toDesignMd(ds), /inherits the aesthetic/, "voice section degrades gracefully");
});
//# sourceMappingURL=identity-file.test.js.map