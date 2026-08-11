import { test } from "node:test";
import assert from "node:assert/strict";
import { injectTargetingBridge, applySandboxHeaders, applyV7SandboxHeaders, TARGETING_BRIDGE } from "./untrusted-html.js";
// ── injectTargetingBridge ───────────────────────────────────────────────────────
test("injects the bridge just before </body>", () => {
    const out = injectTargetingBridge("<html><body><h1>hi</h1></body></html>");
    assert.match(out, /<h1>hi<\/h1><script data-asa-bridge>[\s\S]*<\/script><\/body>/);
});
test("injection is idempotent — a doc already carrying the bridge is unchanged", () => {
    const once = injectTargetingBridge("<html><body>x</body></html>");
    const twice = injectTargetingBridge(once);
    assert.equal(twice, once);
    assert.equal((twice.match(/data-asa-bridge/g) ?? []).length, 1, "exactly one bridge");
});
test("appends the bridge when there is no </body>", () => {
    const out = injectTargetingBridge("<div>fragment</div>");
    assert.ok(out.startsWith("<div>fragment</div>"));
    assert.ok(out.endsWith(TARGETING_BRIDGE));
});
test("uses the LAST </body> when several appear (nested/escaped)", () => {
    const html = "<body>a</body><!-- </body> in a comment --><body>b</body>";
    const out = injectTargetingBridge(html);
    // injected before the final </body>, i.e. after 'b'
    assert.match(out, /b<script data-asa-bridge>[\s\S]*<\/script><\/body>$/);
});
// ── applySandboxHeaders ───────────────────────────────────────────────────────────
function fakeRes() {
    const headers = {};
    const res = { setHeader: (k, v) => { headers[k] = v; } };
    return { res, headers };
}
test("hardens with nosniff + CORP + a CSP that does NOT restrict script-src (designs run JS)", () => {
    const prev = process.env["FRONTEND_URL"];
    delete process.env["FRONTEND_URL"];
    try {
        const { res, headers } = fakeRes();
        applySandboxHeaders(res);
        assert.equal(headers["X-Content-Type-Options"], "nosniff");
        assert.equal(headers["Cross-Origin-Resource-Policy"], "cross-origin");
        assert.equal(headers["Content-Security-Policy"], "frame-ancestors 'self'; base-uri 'none'; form-action 'none'");
        assert.doesNotMatch(headers["Content-Security-Policy"], /script-src/, "must not restrict the design's own JS");
    }
    finally {
        if (prev === undefined)
            delete process.env["FRONTEND_URL"];
        else
            process.env["FRONTEND_URL"] = prev;
    }
});
test("frame-ancestors is the configured app origins when FRONTEND_URL is set", () => {
    const prev = process.env["FRONTEND_URL"];
    process.env["FRONTEND_URL"] = "https://app.asa.dev, https://asa.dev";
    try {
        const { res, headers } = fakeRes();
        applySandboxHeaders(res);
        assert.equal(headers["Content-Security-Policy"], "frame-ancestors https://app.asa.dev https://asa.dev; base-uri 'none'; form-action 'none'");
    }
    finally {
        if (prev === undefined)
            delete process.env["FRONTEND_URL"];
        else
            process.env["FRONTEND_URL"] = prev;
    }
});
test("V7 CSP denies ambient network and executable capabilities", () => {
    const prev = process.env["FRONTEND_URL"];
    delete process.env["FRONTEND_URL"];
    try {
        const { res, headers } = fakeRes();
        applyV7SandboxHeaders(res);
        const csp = headers["Content-Security-Policy"];
        assert.match(csp, /default-src 'none'/);
        assert.match(csp, /connect-src 'self'/);
        assert.doesNotMatch(csp, /connect-src[^;]*https:/);
        assert.match(csp, /object-src 'none'/);
        assert.match(csp, /frame-src 'none'/);
        assert.match(csp, /worker-src 'none'/);
        assert.match(csp, /script-src 'self' 'unsafe-inline'/);
        assert.match(csp, /img-src 'self' data: https:/);
    }
    finally {
        if (prev === undefined)
            delete process.env["FRONTEND_URL"];
        else
            process.env["FRONTEND_URL"] = prev;
    }
});
//# sourceMappingURL=untrusted-html.test.js.map