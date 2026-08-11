import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalObjectStore, LOCAL_STORE_ROUTE } from "./local-store.js";
import { R2ObjectStore } from "./r2-store.js";
import { assertSafeKey, contentTypeForKey } from "./types.js";
import * as keys from "./keys.js";
/** The behavioural contract every ObjectStore backend must satisfy — run against local-fs here, and
 *  against R2 when the environment is configured, so the two backends can never silently diverge. */
async function runContract(makeStore, label) {
    await test(`${label}: put/get/getText round-trip (string + Buffer)`, async () => {
        const s = await makeStore();
        await s.put("tenants/t1/designs/a.html", "<h1>hi</h1>", { contentType: "text/html" });
        assert.equal((await s.get("tenants/t1/designs/a.html"))?.toString("utf8"), "<h1>hi</h1>");
        assert.equal(await s.getText("tenants/t1/designs/a.html"), "<h1>hi</h1>");
        await s.put("tenants/t1/x.bin", Buffer.from([1, 2, 3]));
        assert.deepEqual([...(await s.get("tenants/t1/x.bin"))], [1, 2, 3]);
    });
    await test(`${label}: missing key → null (get/getText/head)`, async () => {
        const s = await makeStore();
        assert.equal(await s.get("tenants/t1/nope.html"), null);
        assert.equal(await s.getText("tenants/t1/nope.html"), null);
        assert.equal(await s.head("tenants/t1/nope.html"), null);
    });
    await test(`${label}: head returns size + content type`, async () => {
        const s = await makeStore();
        await s.put("tenants/t1/designs/b.html", "abcde", { contentType: "text/html; charset=utf-8" });
        const meta = await s.head("tenants/t1/designs/b.html");
        assert.equal(meta?.size, 5);
        assert.match(meta?.contentType ?? "", /text\/html/);
    });
    await test(`${label}: delete removes; deleting a missing key is not an error`, async () => {
        const s = await makeStore();
        await s.put("tenants/t1/del.json", "{}");
        await s.delete("tenants/t1/del.json");
        assert.equal(await s.get("tenants/t1/del.json"), null);
        await s.delete("tenants/t1/del.json"); // no throw
    });
    await test(`${label}: list returns keys under a prefix, sorted`, async () => {
        const s = await makeStore();
        await s.put("tenants/t1/harvested/2.json", "{}");
        await s.put("tenants/t1/harvested/1.json", "{}");
        await s.put("tenants/t1/components/c.json", "{}");
        const harvested = await s.list("tenants/t1/harvested/");
        assert.deepEqual(harvested, ["tenants/t1/harvested/1.json", "tenants/t1/harvested/2.json"]);
        assert.ok(!harvested.includes("tenants/t1/components/c.json"), "prefix scoping holds");
        assert.deepEqual(await s.list("tenants/t1/none/"), [], "empty prefix → no keys");
    });
    await test(`${label}: url() returns a browser-fetchable string for the key`, async () => {
        const s = await makeStore();
        await s.put("tenants/t1/designs/u.html", "x");
        const u = await s.url("tenants/t1/designs/u.html");
        assert.equal(typeof u, "string");
        assert.ok(u.length > 0);
    });
}
// ── local-fs backend (always) ────────────────────────────────────────────────
await runContract(async () => {
    const dir = await mkdtemp(join(tmpdir(), "asa-store-"));
    return new LocalObjectStore(dir);
}, "local");
test("local: url() is the dev route path; cleanup after", async () => {
    const dir = await mkdtemp(join(tmpdir(), "asa-store-"));
    try {
        const s = new LocalObjectStore(dir);
        await s.put("tenants/t/designs/z.html", "x");
        assert.equal(await s.url("tenants/t/designs/z.html"), `${LOCAL_STORE_ROUTE}/tenants/t/designs/z.html`);
    }
    finally {
        await rm(dir, { recursive: true, force: true });
    }
});
test("local: traversal-unsafe keys are rejected before touching disk", async () => {
    const dir = await mkdtemp(join(tmpdir(), "asa-store-"));
    try {
        const s = new LocalObjectStore(dir);
        for (const bad of ["../escape", "/abs", "a/../../b", "", "x\0y"]) {
            await assert.rejects(() => s.put(bad, "x"), /unsafe object key|escapes store root/, `rejects ${JSON.stringify(bad)}`);
        }
    }
    finally {
        await rm(dir, { recursive: true, force: true });
    }
});
// ── R2 backend (only when configured — real bucket, gated on env) ─────────────
const r2Ready = process.env["ASA_TEST_R2"] === "1" &&
    ["R2_ENDPOINT", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"].every((k) => process.env[k]);
if (r2Ready) {
    await runContract(async () => {
        const { storageConfig } = await import("../config.js");
        return new R2ObjectStore(storageConfig().r2);
    }, "r2");
}
else {
    test("r2: contract skipped (set ASA_TEST_R2=1 + R2_* to run against a real bucket)", () => {
        assert.ok(true);
    });
}
// ── unit: key scheme + guards ─────────────────────────────────────────────────
test("keys: tenant-prefixed scheme is stable", () => {
    assert.equal(keys.designHtml("t1", "d9"), "tenants/t1/designs/d9.html");
    assert.equal(keys.vibeAsset("t1", "sys", "logo.svg"), "tenants/t1/vibes/sys/logo.svg");
    assert.equal(keys.harvestedTemplate("t1", "h7"), "tenants/t1/harvested/h7.json");
    assert.equal(keys.component("t1", "button-abc"), "tenants/t1/components/button-abc.json");
    assert.equal(keys.tenantPrefix("t1"), "tenants/t1/");
});
test("assertSafeKey / contentTypeForKey", () => {
    assert.doesNotThrow(() => assertSafeKey("tenants/t/designs/a.html"));
    for (const bad of ["", "/x", "a/../b", "a/./b", "x\0y"])
        assert.throws(() => assertSafeKey(bad));
    assert.match(contentTypeForKey("a.html") ?? "", /text\/html/);
    assert.equal(contentTypeForKey("a.webp"), "image/webp");
    assert.equal(contentTypeForKey("a.unknownext"), undefined);
});
//# sourceMappingURL=object-store.test.js.map