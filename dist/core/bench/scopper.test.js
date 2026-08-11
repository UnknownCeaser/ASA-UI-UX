import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInProcessScopperClient } from "./scopper.js";
// A real 1×1 red PNG (base64) — so decoded frames are genuine PNG bytes, not junk.
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4AWP4z8DwHwAFAAH/e+m+7wAAAABJRU5ErkJggg==";
const SPEC = {
    source: { synth: { kind: "tree" }, width: 32, height: 32 },
    background: "static-source",
    loop: { durationSec: 1, fps: 6, seamless: true },
    layers: [],
};
const origFetch = globalThis.fetch;
const origUrl = process.env["SCOPPER_SERVICE_URL"];
const origDir = process.env["SCOPPER_DIR"];
function restore() {
    globalThis.fetch = origFetch;
    if (origUrl === undefined)
        delete process.env["SCOPPER_SERVICE_URL"];
    else
        process.env["SCOPPER_SERVICE_URL"] = origUrl;
    if (origDir === undefined)
        delete process.env["SCOPPER_DIR"];
    else
        process.env["SCOPPER_DIR"] = origDir;
}
// Capture the fallback chain's console.error breadcrumbs so a test can prove WHICH steps ran (each
// stage logs a distinct message), not just that the call rejected. Restores the real console.error.
function spyConsoleError() {
    const orig = console.error;
    const logs = [];
    console.error = (...args) => {
        logs.push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(" "));
    };
    return { logs, restore: () => void (console.error = orig) };
}
test("renderCinemagraph POSTs to the service when SCOPPER_SERVICE_URL is set, decoding base64 → Buffer[]", async () => {
    process.env["SCOPPER_SERVICE_URL"] = "http://scopper.test";
    let seenUrl = "";
    let seenBody = null;
    globalThis.fetch = (async (url, init) => {
        seenUrl = String(url);
        seenBody = init?.body ? JSON.parse(init.body) : null;
        return {
            ok: true,
            status: 200,
            statusText: "OK",
            json: async () => ({ frames: [PNG_B64, PNG_B64], fps: 6, spec: '{"loop":{"fps":6}}' }),
        };
    });
    try {
        const client = createInProcessScopperClient();
        const out = await client.renderCinemagraph({ demo: "tree", spec: SPEC, maxFrames: 6 });
        // Hit the service, not the spawn path.
        assert.equal(seenUrl, "http://scopper.test/render", "POSTs to <serviceUrl>/render");
        assert.deepEqual(seenBody.spec, SPEC, "sends the MotionDocument");
        assert.equal(seenBody.maxFrames, 6, "sends maxFrames");
        // Return shape is preserved EXACTLY: Buffer[] frames, number fps, string spec.
        assert.equal(out.frames.length, 2);
        assert.ok(Buffer.isBuffer(out.frames[0]), "base64 decoded back into a Buffer");
        assert.equal(out.frames[0].subarray(0, 4).toString("binary"), "\x89PNG", "decoded bytes are a PNG");
        assert.equal(out.fps, 6);
        assert.equal(out.spec, '{"loop":{"fps":6}}', "fps + spec preserved exactly");
    }
    finally {
        restore();
    }
});
test("renderCinemagraph does NOT hit the network when SCOPPER_SERVICE_URL is unset", async () => {
    delete process.env["SCOPPER_SERVICE_URL"];
    // Point the spawn path at an empty dir so it fails fast (no service should be contacted at all).
    const dir = await mkdtemp(join(tmpdir(), "asa-scopper-nohttp-"));
    process.env["SCOPPER_DIR"] = dir;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
        fetchCalled = true;
        throw new Error("network should not be used when SCOPPER_SERVICE_URL is unset");
    });
    const spy = spyConsoleError();
    try {
        const client = createInProcessScopperClient();
        // The spawn path fails (empty dir, no cli.ts) → falls through to renderDemo (also fails) → throws.
        await client.renderCinemagraph({ demo: "tree", spec: SPEC, maxFrames: 6 }).catch(() => { });
        assert.equal(fetchCalled, false, "HTTP transport is not used when the env var is unset");
        // fetchCalled alone can't prove the GATE: if `if (serviceUrl)` were removed, renderViaHttp(undefined)
        // would throw at serviceUrl.replace() BEFORE fetch — so fetchCalled would still be false, but the
        // HTTP-failure breadcrumb WOULD log. Asserting it does NOT log is what actually locks the gate in.
        assert.ok(!spy.logs.some((l) => l.includes("scopper HTTP render failed")), "the HTTP transport is never ENTERED when the env var is unset");
    }
    finally {
        spy.restore();
        restore();
        await rm(dir, { recursive: true, force: true });
    }
});
test("renderCinemagraph falls back to the spawn path when the HTTP service errors", async () => {
    process.env["SCOPPER_SERVICE_URL"] = "http://scopper.test";
    // Point spawn at an empty dir: no cli.ts → the child exits non-zero fast, so the spawn fallback
    // is exercised and fails deterministically (proving the HTTP → spawn transition), without a real render.
    const dir = await mkdtemp(join(tmpdir(), "asa-scopper-fallback-"));
    process.env["SCOPPER_DIR"] = dir;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
        fetchCalled = true;
        return { ok: false, status: 503, statusText: "Service Unavailable", json: async () => ({ error: "down" }) };
    });
    const spy = spyConsoleError();
    try {
        const client = createInProcessScopperClient();
        await assert.rejects(() => client.renderCinemagraph({ demo: "tree", spec: SPEC, maxFrames: 6 }));
        assert.equal(fetchCalled, true, "the HTTP service WAS tried first when the URL is set");
        // Prove the FULL chain ran in order — HTTP failed → SPAWN attempted → then demo. Each stage logs a
        // distinct breadcrumb; a mutation that skipped spawn (HTTP-fail straight to demo) would not emit the
        // "spec render failed" line, so this catches it (the old rejection-only assertion did not).
        assert.ok(spy.logs.some((l) => l.includes("scopper HTTP render failed")), "HTTP failure logged (→ spawn)");
        assert.ok(spy.logs.some((l) => l.includes("scopper spec render failed")), "the spawn path was attempted AFTER the HTTP error (before the demo fallback)");
    }
    finally {
        spy.restore();
        restore();
        await rm(dir, { recursive: true, force: true });
    }
});
test("renderSubjectCinemagraph (W4c) spawns the CLI and REJECTS on failure so the caller degrades", async () => {
    // No HTTP transport for the subject path — it always spawns `cli.ts subject`. Point at an empty dir so
    // the child exits non-zero fast (no cli.ts), proving the method rejects rather than throwing the vibe;
    // the caller (bench-tools tryRig) turns that rejection into a living-photo fallback.
    delete process.env["SCOPPER_SERVICE_URL"];
    const dir = await mkdtemp(join(tmpdir(), "asa-scopper-subject-"));
    process.env["SCOPPER_DIR"] = dir;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
        fetchCalled = true;
        throw new Error("the subject path never uses HTTP");
    });
    try {
        const client = createInProcessScopperClient();
        assert.ok(typeof client.renderSubjectCinemagraph === "function", "the client exposes the rig capability");
        await assert.rejects(() => client.renderSubjectCinemagraph({ heroPath: join(dir, "nope.png"), maxFrames: 6 }));
        assert.equal(fetchCalled, false, "the subject path spawns the CLI, never the HTTP service");
    }
    finally {
        restore();
        await rm(dir, { recursive: true, force: true });
    }
});
test("renderViaHttp rejects a malformed response (missing fps) so the caller falls back", async () => {
    process.env["SCOPPER_SERVICE_URL"] = "http://scopper.test";
    const dir = await mkdtemp(join(tmpdir(), "asa-scopper-malformed-"));
    process.env["SCOPPER_DIR"] = dir;
    globalThis.fetch = (async () => ({
        ok: true,
        status: 200,
        statusText: "OK",
        json: async () => ({ frames: ["not-checked"] }), // no fps, no spec → malformed
    }));
    try {
        const client = createInProcessScopperClient();
        // Malformed 200 → HTTP path throws internally → spawn fallback (empty dir) → rejects. Never a
        // silent bad render; the shape validation guards the return contract.
        await assert.rejects(() => client.renderCinemagraph({ demo: "tree", spec: SPEC, maxFrames: 6 }));
    }
    finally {
        restore();
        await rm(dir, { recursive: true, force: true });
    }
});
//# sourceMappingURL=scopper.test.js.map