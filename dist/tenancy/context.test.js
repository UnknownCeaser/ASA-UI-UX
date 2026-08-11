import { test } from "node:test";
import assert from "node:assert/strict";
import { runInTenant, currentTenant, currentContext } from "./context.js";
test("no context → defaults to the default tenant / anonymous", () => {
    assert.equal(currentTenant(), "default");
    assert.deepEqual(currentContext(), { tenantId: "default", userId: "anonymous" });
});
test("runInTenant establishes the ambient tenant for the callback", () => {
    runInTenant({ tenantId: "acme", userId: "u1" }, () => {
        assert.equal(currentTenant(), "acme");
        assert.deepEqual(currentContext(), { tenantId: "acme", userId: "u1" });
    });
    assert.equal(currentTenant(), "default", "leaves the context on exit");
});
test("nested contexts restore the outer on exit", () => {
    runInTenant({ tenantId: "a", userId: "ua" }, () => {
        runInTenant({ tenantId: "b", userId: "ub" }, () => {
            assert.equal(currentTenant(), "b");
        });
        assert.equal(currentTenant(), "a", "inner does not leak out");
    });
});
test("context propagates across awaits (the property the DB layer relies on)", async () => {
    await runInTenant({ tenantId: "acme", userId: "u1" }, async () => {
        await new Promise((r) => setTimeout(r, 5));
        assert.equal(currentTenant(), "acme", "survives an await + timer");
        await Promise.resolve();
        assert.equal(currentTenant(), "acme");
    });
});
test("concurrent contexts don't bleed into each other", async () => {
    const seen = [];
    await Promise.all([
        runInTenant({ tenantId: "t1", userId: "u" }, async () => {
            await new Promise((r) => setTimeout(r, 10));
            seen.push(currentTenant());
        }),
        runInTenant({ tenantId: "t2", userId: "u" }, async () => {
            await new Promise((r) => setTimeout(r, 5));
            seen.push(currentTenant());
        }),
    ]);
    assert.deepEqual(seen.sort(), ["t1", "t2"], "each async chain kept its own tenant");
});
//# sourceMappingURL=context.test.js.map