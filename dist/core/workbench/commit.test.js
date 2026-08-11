import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { WorkbenchSessionManager } from "./session.js";
import { createMemoryWorkbenchStore } from "./memory-store.js";
import { commitVibeToSystem, CommitError } from "./commit.js";
function deps(over = {}) {
    return {
        getVibe: async (id) => id === "vibe-1" ? { prompt: "a calm tea brand", archetypeId: "editorial-kinetic" } : null,
        getVibeHtml: async () => "<!DOCTYPE html><html><body>the vibe page</body></html>",
        getArchetype,
        sessions: new WorkbenchSessionManager(createMemoryWorkbenchStore()),
        ...over,
    };
}
test("commitVibeToSystem reproduces the vibe's EXACT design system and seeds page 0 with its HTML", async () => {
    const sys = await commitVibeToSystem("vibe-1", deps());
    // The committed identity must be byte-identical to re-resolving with the same id + prompt —
    // that determinism is the coherence guarantee (the page was built against this same DS).
    const expected = resolveDesignSystem(getArchetype("editorial-kinetic"), {
        id: "vibe-1",
        prompt: "a calm tea brand",
    });
    assert.deepEqual(sys.ds, expected);
    assert.equal(sys.archetypeId, "editorial-kinetic");
    assert.equal(sys.vibeId, "vibe-1");
    assert.equal(sys.pages.length, 1);
    assert.match(sys.pages[0].html, /the vibe page/);
});
test("commit re-attaches the vibe's persisted fan-out assets to the system manifest (reprojectable)", async () => {
    const sys = await commitVibeToSystem("vibe-1", deps({
        getVibeAssets: async () => [
            { slot: "logo", tool: "sanji", status: "ready", source: '{"palette":{}}', tokensConsumed: ["color.bg"] },
            { slot: "illustration:0", tool: "picasso", status: "ready", source: '{"palette":{}}', renderedPath: "/x.svg" },
        ],
    }));
    assert.equal(sys.assets.length, 2, "both persisted assets re-attached");
    const illo = sys.assets.find((a) => a.slot === "illustration:0");
    assert.equal(illo.tool, "picasso");
    assert.equal(illo.status, "ready");
    assert.ok(illo.source, "source carried across so a token edit can reproject it");
});
test("commit works with no persisted assets (getVibeAssets omitted or null)", async () => {
    const sys = await commitVibeToSystem("vibe-1", deps({ getVibeAssets: async () => null }));
    assert.equal(sys.assets.length, 0);
});
test("commit falls back to an empty page when the vibe has no stored HTML", async () => {
    const sys = await commitVibeToSystem("vibe-1", deps({ getVibeHtml: async () => null }));
    assert.equal(sys.pages.length, 1);
    assert.match(sys.pages[0].html, /<!DOCTYPE html>/i);
});
test("commit refuses a v4 vibe with no archetype (not committable)", async () => {
    await assert.rejects(() => commitVibeToSystem("legacy", deps({ getVibe: async () => ({ prompt: "x", archetypeId: null }) })), (e) => e instanceof CommitError && /no archetype/.test(e.message));
});
test("commit refuses an unknown vibe and an unknown archetype", async () => {
    await assert.rejects(() => commitVibeToSystem("missing", deps({ getVibe: async () => null })), (e) => e instanceof CommitError && /not found/.test(e.message));
    await assert.rejects(() => commitVibeToSystem("vibe-1", deps({ getVibe: async () => ({ prompt: "x", archetypeId: "no-such-archetype" }) })), (e) => e instanceof CommitError && /unknown archetype/.test(e.message));
});
test("commit PREFERS the persisted sidecar DS — the exact identity generation used (variety/authored take)", async () => {
    // A divergent take: same archetype, but the DS generation actually produced (nonzero seed +
    // palette variant). Re-resolving {id, prompt} canonically would NOT reproduce this — the sidecar
    // is the only faithful record.
    const persisted = resolveDesignSystem(getArchetype("editorial-kinetic"), {
        id: "vibe-1",
        prompt: "a calm tea brand",
        variantSeed: 7,
        paletteVariant: 2,
    });
    const sys = await commitVibeToSystem("vibe-1", deps({ getVibeDs: async () => persisted }));
    assert.deepEqual(sys.ds, persisted, "committed identity = the persisted one, not a canonical re-resolve");
    const canonical = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "vibe-1", prompt: "a calm tea brand" });
    assert.notDeepEqual(sys.ds.tokens, canonical.tokens, "fixture must actually diverge from canonical");
});
test("commit falls back to canonical re-resolve when the sidecar is missing or invalid", async () => {
    const canonical = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "vibe-1", prompt: "a calm tea brand" });
    // Missing sidecar (legacy vibe).
    const missing = await commitVibeToSystem("vibe-1", deps({ getVibeDs: async () => null }));
    assert.deepEqual(missing.ds, canonical);
    // Corrupt sidecar: fails validateDesignSystem → treated as absent.
    const corrupt = JSON.parse(JSON.stringify(canonical));
    corrupt.tokens.color.bg.hex = "not-a-color";
    const fallback = await commitVibeToSystem("vibe-1", deps({ getVibeDs: async () => corrupt }));
    assert.deepEqual(fallback.ds, canonical, "invalid sidecar must not commit a broken system");
});
test("commit rejects a SHAPELESS sidecar ({}/foreign JSON pass leaf validation) and falls back", async () => {
    const canonical = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "vibe-1", prompt: "a calm tea brand" });
    for (const junk of [{}, { foo: 1, tokens: { bar: "x" } }, 42, "hello", { meta: { id: "x" }, tokens: {} }]) {
        const sys = await commitVibeToSystem("vibe-1", deps({ getVibeDs: async () => junk }));
        assert.deepEqual(sys.ds, canonical, `junk sidecar ${JSON.stringify(junk).slice(0, 30)} must fall back`);
    }
});
//# sourceMappingURL=commit.test.js.map