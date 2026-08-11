import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { sourceHeroImage } from "./hero-source.js";
const origFetch = globalThis.fetch;
function restoreFetch() {
    globalThis.fetch = origFetch;
}
/** A semantic provider that returns real subject-matched URLs (find_image tags these seed="<name>:q"). */
const semantic = (urls) => ({ name: "mock", search: async () => urls });
/** A stub fetch that returns the given bytes with a content-type, counting calls. */
function stubFetch(bytes, contentType = "image/png") {
    let calls = 0;
    globalThis.fetch = (async () => {
        calls++;
        return {
            ok: true,
            status: 200,
            headers: { get: (h) => (h.toLowerCase() === "content-type" ? contentType : null) },
            arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        };
    });
    return { calls: () => calls };
}
test("(a) semantic provider → hero sourced + persisted, cleanup removes the file", async () => {
    const png = Buffer.from("PNGDATA-hero");
    const f = stubFetch(png, "image/png");
    try {
        const hero = await sourceHeroImage("misty forest at dawn", semantic(["https://x/1.png", "https://x/2.png"]));
        assert.ok(hero, "a hero was sourced from the semantic provider");
        assert.equal(f.calls(), 1, "exactly ONE image fetched (no multiplied billing)");
        assert.match(hero.path, /asa-hero-.*hero\.png$/, "persisted to an asa-hero temp file with a png ext");
        const onDisk = await readFile(hero.path);
        assert.deepEqual(onDisk, png, "the fetched bytes were written to the temp file");
        await hero.cleanup();
        await assert.rejects(stat(hero.path), "cleanup removed the temp file");
    }
    finally {
        restoreFetch();
    }
});
test("(b) no semantic provider (Picsum-only) → no hero, ZERO fetches", async () => {
    const f = stubFetch(Buffer.from("unused"));
    try {
        // provider === null forces OFF, exactly like a Picsum-only environment (no keys configured).
        const hero = await sourceHeroImage("mountain lake", null);
        assert.equal(hero, null, "Picsum fallback ⇒ no subject hero (never animate a random image)");
        assert.equal(f.calls(), 0, "no provider ⇒ ZERO fetches");
    }
    finally {
        restoreFetch();
    }
});
test("(b') provider active but MISSES (empty results → find_image Picsum fallback) → no hero, ZERO fetches", async () => {
    const f = stubFetch(Buffer.from("unused"));
    try {
        const hero = await sourceHeroImage("obscure subject", semantic([]));
        assert.equal(hero, null, "provider miss ⇒ Picsum pick is subject-irrelevant ⇒ no hero");
        assert.equal(f.calls(), 0, "the Picsum URL is never fetched as a hero");
    }
    finally {
        restoreFetch();
    }
});
test("(c) fetch failure → no hero (synth fallback), never throws", async () => {
    globalThis.fetch = (async () => ({
        ok: false,
        status: 500,
        headers: { get: () => null },
        arrayBuffer: async () => new ArrayBuffer(0),
    }));
    try {
        const hero = await sourceHeroImage("river delta", semantic(["https://x/1.png"]));
        assert.equal(hero, null, "HTTP failure degrades to null (caller uses the synth spec)");
    }
    finally {
        restoreFetch();
    }
});
test("empty subject → no hero (nothing to match), ZERO fetches", async () => {
    const f = stubFetch(Buffer.from("unused"));
    try {
        const hero = await sourceHeroImage("   ", semantic(["https://x/1.png"]));
        assert.equal(hero, null, "blank subject ⇒ no hero");
        assert.equal(f.calls(), 0, "no fetch for a blank subject");
    }
    finally {
        restoreFetch();
    }
});
test("jpeg content-type → .jpg extension on the persisted hero", async () => {
    const jpg = Buffer.from("JPEGDATA");
    stubFetch(jpg, "image/jpeg");
    try {
        const hero = await sourceHeroImage("golden hour skyline", semantic(["https://x/1.jpg"]));
        assert.ok(hero);
        assert.match(hero.path, /hero\.jpg$/, "jpeg content-type → .jpg ext");
        await hero.cleanup();
    }
    finally {
        restoreFetch();
    }
});
//# sourceMappingURL=hero-source.test.js.map