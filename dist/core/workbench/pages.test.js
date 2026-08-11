import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { WorkbenchSessionManager } from "./session.js";
import { createMemoryWorkbenchStore } from "./memory-store.js";
import { addPageToSystem, AddPageError, deriveTitle } from "./pages.js";
const fakeProductCtx = {
    productRow: { "Product Type": "Tea Shop" },
    reasoningRow: null,
    decisionRules: {},
};
async function committedSystem(withLogo) {
    const mgr = new WorkbenchSessionManager(createMemoryWorkbenchStore());
    const ds = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "vibe-1", prompt: "a calm tea brand" });
    const sys = await mgr.commit({
        vibeId: "vibe-1",
        prompt: "a calm tea brand",
        archetypeId: "editorial-kinetic",
        ds,
        seedHtml: "<html>seed</html>",
    });
    if (withLogo) {
        await mgr.markAsset(sys.id, {
            slot: "logo",
            tool: "sanji",
            status: "ready",
            source: "{}",
            renderedPath: `/vibes/${sys.id}/logo.svg`,
        });
    }
    return { mgr, sys };
}
test("addPageToSystem composes a sibling page constrained to the locked system + reusing the logo", async () => {
    const { mgr, sys } = await committedSystem(true);
    let captured;
    const page = await addPageToSystem(sys.id, "an about page", {
        sessions: mgr,
        getArchetype,
        classifyProduct: async () => fakeProductCtx,
        composePage: async (args) => {
            captured = args;
            return { html: "<html>about</html>" };
        },
    });
    assert.equal(page.idx, 1, "appends after the seed page");
    assert.equal(page.title, "An about page");
    assert.match(page.html, /about/);
    // Composed against the COMMITTED identity (not re-resolved), and reuses the bespoke logo.
    assert.deepEqual(captured?.lockedDesignSystem, sys.ds);
    assert.equal(captured?.brandLogoUrl, `/vibes/${sys.id}/logo.svg`);
    const reloaded = await mgr.get(sys.id);
    assert.equal(reloaded?.pages.length, 2);
});
test("addPageToSystem omits brandLogoUrl until the logo is ready", async () => {
    const { mgr, sys } = await committedSystem(false);
    let captured;
    await addPageToSystem(sys.id, "contact", {
        sessions: mgr,
        getArchetype,
        classifyProduct: async () => fakeProductCtx,
        composePage: async (args) => {
            captured = args;
            return { html: "<html>c</html>" };
        },
    });
    assert.equal(captured?.brandLogoUrl, undefined);
});
test("addPageToSystem rejects an unknown system and an empty prompt", async () => {
    const { mgr, sys } = await committedSystem(false);
    const deps = {
        sessions: mgr,
        getArchetype,
        classifyProduct: async () => fakeProductCtx,
        composePage: async () => ({ html: "" }),
    };
    await assert.rejects(() => addPageToSystem("nope", "x", deps), (e) => e instanceof AddPageError);
    await assert.rejects(() => addPageToSystem(sys.id, "   ", deps), (e) => e instanceof AddPageError);
});
test("deriveTitle capitalizes, defaults, and caps length", () => {
    assert.equal(deriveTitle("an about page"), "An about page");
    assert.equal(deriveTitle("   "), "Page");
    assert.ok(deriveTitle("x".repeat(100)).length <= 48);
});
//# sourceMappingURL=pages.test.js.map