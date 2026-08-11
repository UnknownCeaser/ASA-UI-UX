import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { WorkbenchSessionManager } from "./session.js";
import { createMemoryWorkbenchStore } from "./memory-store.js";
import { runInTenant } from "../../tenancy/context.js";
function ds(id) {
    return resolveDesignSystem(getArchetype("editorial-kinetic"), { id, prompt: "a calm tea brand" });
}
test("commit seeds page 0 from the vibe HTML and caches the system", async () => {
    const mgr = new WorkbenchSessionManager(createMemoryWorkbenchStore());
    const sys = await mgr.commit({
        vibeId: "vibe-1",
        prompt: "a calm tea brand",
        archetypeId: "editorial-kinetic",
        ds: ds("vibe-1"),
        seedHtml: "<!DOCTYPE html><html><body>page zero</body></html>",
    });
    assert.equal(sys.pages.length, 1);
    assert.equal(sys.pages[0].idx, 0);
    assert.equal(sys.pages[0].title, "Home");
    assert.match(sys.pages[0].html, /page zero/);
    assert.equal(sys.vibeId, "vibe-1");
    assert.equal(sys.archetypeId, "editorial-kinetic");
    // Cached: get() returns the same committed system without touching the store again.
    const got = await mgr.get(sys.id);
    assert.equal(got?.id, sys.id);
    assert.equal(got?.pages.length, 1);
});
test("markAsset moves through the render lifecycle and stays in the cached aggregate", async () => {
    const mgr = new WorkbenchSessionManager(createMemoryWorkbenchStore());
    const sys = await mgr.commit({
        vibeId: "vibe-2",
        prompt: "x",
        archetypeId: "editorial-kinetic",
        ds: ds("vibe-2"),
        seedHtml: "<html></html>",
    });
    await mgr.markAsset(sys.id, { slot: "logo", tool: "sanji", status: "rendering" });
    let got = await mgr.get(sys.id);
    assert.equal(got?.assets.length, 1);
    assert.equal(got?.assets[0].status, "rendering");
    // Same slot upserts in place (no duplicate row) and flips to ready with a rendered path.
    await mgr.markAsset(sys.id, {
        slot: "logo",
        tool: "sanji",
        status: "ready",
        source: '{"ir":true}',
        renderedPath: `/vibes/${sys.id}/logo.svg`,
        tokensConsumed: ["color.bg", "color.accent"],
    });
    got = await mgr.get(sys.id);
    assert.equal(got?.assets.length, 1, "same slot must upsert, not duplicate");
    assert.equal(got?.assets[0].status, "ready");
    assert.equal(got?.assets[0].renderedPath, `/vibes/${sys.id}/logo.svg`);
    assert.deepEqual(got?.assets[0].tokensConsumed, ["color.bg", "color.accent"]);
});
test("a fresh manager rehydrates a committed system from the same store (survives restart)", async () => {
    const store = createMemoryWorkbenchStore();
    // Server lifetime #1: commit + an asset.
    const mgr1 = new WorkbenchSessionManager(store);
    const sys = await mgr1.commit({
        vibeId: "vibe-3",
        prompt: "a calm tea brand",
        archetypeId: "editorial-kinetic",
        ds: ds("vibe-3"),
        seedHtml: "<!DOCTYPE html><html><body>restart me</body></html>",
    });
    await mgr1.markAsset(sys.id, {
        slot: "logo",
        tool: "sanji",
        status: "ready",
        source: '{"ir":true}',
        renderedPath: `/vibes/${sys.id}/logo.svg`,
    });
    // Server restart: a brand-new manager (empty cache) over the SAME store.
    const mgr2 = new WorkbenchSessionManager(store);
    const reloaded = await mgr2.get(sys.id);
    assert.ok(reloaded, "system must rehydrate from the store after a cold start");
    assert.equal(reloaded.prompt, "a calm tea brand");
    assert.equal(reloaded.pages.length, 1);
    assert.match(reloaded.pages[0].html, /restart me/);
    assert.equal(reloaded.assets.length, 1);
    assert.equal(reloaded.assets[0].status, "ready");
    assert.equal(reloaded.assets[0].slot, "logo");
});
test("the session cache is partitioned by tenant (no cross-tenant cache hit)", async () => {
    // The cache sits in FRONT of the tenant-scoped store. Keying it by systemId alone would let tenant B
    // read tenant A's system on a cache hit, bypassing loadSystem's tenant scope. Prove the fix by counting
    // store consultations: a same-tenant get() is served from cache (0 extra loads); a different-tenant
    // get() MUST miss the cache and consult the (scoped) store.
    const inner = createMemoryWorkbenchStore();
    let loads = 0;
    const store = { ...inner, loadSystem: (id) => { loads++; return inner.loadSystem(id); } };
    const mgr = new WorkbenchSessionManager(store);
    const sys = await runInTenant({ tenantId: "acme", userId: "u" }, () => mgr.commit({ vibeId: "v", prompt: "x", archetypeId: "editorial-kinetic", ds: ds("v"), seedHtml: "<html></html>" }));
    await runInTenant({ tenantId: "acme", userId: "u" }, async () => {
        loads = 0;
        const hit = await mgr.get(sys.id);
        assert.equal(hit?.id, sys.id, "same tenant resolves its system");
        assert.equal(loads, 0, "same-tenant get() is served from cache (store NOT consulted)");
    });
    await runInTenant({ tenantId: "beta", userId: "u" }, async () => {
        loads = 0;
        await mgr.get(sys.id);
        assert.equal(loads, 1, "different-tenant get() MUST miss the cache and consult the scoped store");
    });
});
test("updateDs persists the new design system through the store", async () => {
    const store = createMemoryWorkbenchStore();
    const mgr = new WorkbenchSessionManager(store);
    const sys = await mgr.commit({
        vibeId: "vibe-4",
        prompt: "x",
        archetypeId: "editorial-kinetic",
        ds: ds("vibe-4"),
        seedHtml: "<html></html>",
    });
    const withLogo = ds("vibe-4");
    withLogo.assets.logo = { tool: "sanji", source: '{"ir":1}', tokensConsumed: ["color.bg"] };
    await mgr.updateDs(sys.id, withLogo);
    // Re-read through a cold manager: the asset source landed in the stored ds.
    const reloaded = await new WorkbenchSessionManager(store).get(sys.id);
    assert.ok(reloaded.ds.assets.logo, "logo source must persist into the stored DesignSystem");
    assert.equal(reloaded.ds.assets.logo.tool, "sanji");
});
//# sourceMappingURL=session.test.js.map