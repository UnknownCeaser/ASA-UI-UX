import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetObjectStore } from "../../storage/index.js";
import { slotFile, putAssetSvg, putAssetHtml, putFanoutLogo, fanoutLogoUrl, loadVibeAsset, } from "./vibe-assets.js";
/** Run `fn` with the process ObjectStore pointed at a throwaway local-fs root, restoring env after. */
async function withLocalStore(fn) {
    const root = await mkdtemp(join(tmpdir(), "asa-vibe-"));
    const prev = { backend: process.env["ASA_STORAGE"], root: process.env["ASA_STORAGE_LOCAL_ROOT"] };
    process.env["ASA_STORAGE"] = "local";
    process.env["ASA_STORAGE_LOCAL_ROOT"] = root;
    resetObjectStore();
    try {
        await fn();
    }
    finally {
        if (prev.backend === undefined)
            delete process.env["ASA_STORAGE"];
        else
            process.env["ASA_STORAGE"] = prev.backend;
        if (prev.root === undefined)
            delete process.env["ASA_STORAGE_LOCAL_ROOT"];
        else
            process.env["ASA_STORAGE_LOCAL_ROOT"] = prev.root;
        resetObjectStore();
        await rm(root, { recursive: true, force: true });
    }
}
test("slotFile: sanitizes colons and other unsafe chars into a filename fragment", () => {
    assert.equal(slotFile("logo"), "logo");
    assert.equal(slotFile("illustration:teacup"), "illustration-teacup");
    assert.equal(slotFile("hero/2"), "hero-2");
});
test("putAssetSvg → loadVibeAsset round-trips with a cache-busted /vibes URL", async () => {
    await withLocalStore(async () => {
        const url = await putAssetSvg("sys-1", "logo", "<svg>mark</svg>");
        assert.match(url, /^\/vibes\/sys-1\/logo\.svg\?v=\d+$/, "stable path + cache-bust query");
        const asset = await loadVibeAsset("sys-1", "logo.svg");
        assert.equal(asset?.body.toString("utf8"), "<svg>mark</svg>");
        assert.equal(asset?.contentType, "image/svg+xml");
    });
});
test("putAssetHtml stores an HTML widget and serves it as text/html", async () => {
    await withLocalStore(async () => {
        const url = await putAssetHtml("sys-1", "hero", "<!DOCTYPE html><body>hi</body>");
        assert.match(url, /^\/vibes\/sys-1\/hero\.html\?v=\d+$/);
        const asset = await loadVibeAsset("sys-1", "hero.html");
        assert.equal(asset?.body.toString("utf8"), "<!DOCTYPE html><body>hi</body>");
        assert.match(asset?.contentType ?? "", /text\/html/);
    });
});
test("putFanoutLogo returns a STABLE url (no cache-bust) and overwrites in place", async () => {
    await withLocalStore(async () => {
        const url = await putFanoutLogo("variant-7", "<svg>a</svg>");
        assert.equal(url, "/vibes/_fanout/variant-7.svg", "stable so it can be embedded before generation");
        assert.equal(url, fanoutLogoUrl("variant-7"));
        // overwrite-in-place: same URL, new bytes
        await putFanoutLogo("variant-7", "<svg>b</svg>");
        const asset = await loadVibeAsset("_fanout", "variant-7.svg");
        assert.equal(asset?.body.toString("utf8"), "<svg>b</svg>");
        assert.equal(asset?.contentType, "image/svg+xml");
    });
});
test("loadVibeAsset: absent key → null (route answers 404)", async () => {
    await withLocalStore(async () => {
        assert.equal(await loadVibeAsset("sys-1", "missing.svg"), null);
    });
});
//# sourceMappingURL=vibe-assets.test.js.map