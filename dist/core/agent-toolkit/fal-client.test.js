import { test } from "node:test";
import assert from "node:assert/strict";
import { falTextToImage, falImageToVideo, falEnabled, falCinemagraph } from "./fal-client.js";
import { falProvider } from "./image-providers.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
const origFetch = globalThis.fetch;
const origKey = process.env["FAL_KEY"];
const origApiKey = process.env["FAL_API_KEY"];
function restore() {
    globalThis.fetch = origFetch;
    if (origKey === undefined)
        delete process.env["FAL_KEY"];
    else
        process.env["FAL_KEY"] = origKey;
    if (origApiKey === undefined)
        delete process.env["FAL_API_KEY"];
    else
        process.env["FAL_API_KEY"] = origApiKey;
}
const ds = resolveDesignSystem(getArchetype("terminal-interactive"), { id: "v", prompt: "Nimbus CLI" });
test("falTextToImage degrades cleanly with no key (returns [])", async () => {
    delete process.env["FAL_KEY"];
    delete process.env["FAL_API_KEY"];
    try {
        assert.equal(falEnabled(), false);
        assert.deepEqual(await falTextToImage("a mountain"), []);
    }
    finally {
        restore();
    }
});
test("falTextToImage posts to fal.run with Key auth + parses images[].url", async () => {
    process.env["FAL_KEY"] = "test-key";
    let seenUrl = "";
    let seenAuth = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let seenBody = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.fetch = (async (url, init) => {
        seenUrl = String(url);
        seenAuth = init.headers.Authorization;
        seenBody = JSON.parse(init.body);
        return { ok: true, json: async () => ({ images: [{ url: "https://fal.media/x.jpg" }, { url: "https://fal.media/y.jpg" }] }) };
    });
    try {
        const urls = await falTextToImage("a mountain trail", { width: 1200, height: 800, count: 2 });
        assert.deepEqual(urls, ["https://fal.media/x.jpg", "https://fal.media/y.jpg"]);
        assert.ok(seenUrl.startsWith("https://fal.run/fal-ai/flux/schnell"), `sync endpoint, got ${seenUrl}`);
        assert.equal(seenAuth, "Key test-key");
        assert.equal(seenBody.prompt, "a mountain trail");
        assert.deepEqual(seenBody.image_size, { width: 1200, height: 800 });
        assert.equal(seenBody.num_images, 2);
    }
    finally {
        restore();
    }
});
test("falTextToImage returns [] on API error (degrades cleanly)", async () => {
    process.env["FAL_KEY"] = "test-key";
    globalThis.fetch = (async () => ({ ok: false, status: 500, text: async () => "boom" }));
    try {
        assert.deepEqual(await falTextToImage("x"), []);
    }
    finally {
        restore();
    }
});
test("falProvider delegates to fal text-to-image", async () => {
    process.env["FAL_KEY"] = "test-key";
    globalThis.fetch = (async () => ({ ok: true, json: async () => ({ images: [{ url: "u" }] }) }));
    try {
        const urls = await falProvider().search("q", 100, 100, 1);
        assert.deepEqual(urls, ["u"]);
    }
    finally {
        restore();
    }
});
test("falImageToVideo returns null with no key", async () => {
    delete process.env["FAL_KEY"];
    delete process.env["FAL_API_KEY"];
    try {
        assert.equal(await falImageToVideo("img-url", "prompt"), null);
    }
    finally {
        restore();
    }
});
test("falCinemagraph returns null with no key (no fal calls)", async () => {
    delete process.env["FAL_KEY"];
    delete process.env["FAL_API_KEY"];
    let calls = 0;
    globalThis.fetch = (async () => {
        calls++;
        return { ok: true, json: async () => ({}) };
    });
    try {
        assert.equal(await falCinemagraph(ds, "a misty forest"), null);
        assert.equal(calls, 0, "no key → zero fal fetches");
    }
    finally {
        restore();
    }
});
test("falCinemagraph runs still → video and returns the video URL", async () => {
    process.env["FAL_KEY"] = "test-key";
    const seen = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.fetch = (async (url, init) => {
        const u = String(url);
        seen.push({ url: u, method: init?.method, body: init?.body ? JSON.parse(init.body) : undefined });
        if (u.startsWith("https://fal.run/")) {
            // text-to-image (sync): the ON-BRAND still.
            return { ok: true, json: async () => ({ images: [{ url: "https://fal.media/still.jpg" }] }) };
        }
        // Status/response polls FIRST (exact match) — the submit URL is queue.fal.run/<model>.
        if (u === "https://queue.fal.run/status")
            return { ok: true, json: async () => ({ status: "COMPLETED" }) };
        if (u === "https://queue.fal.run/response")
            return { ok: true, json: async () => ({ video: { url: "https://fal.media/loop.mp4" } }) };
        if (u.startsWith("https://queue.fal.run/")) {
            // image-to-video submit → status/response urls.
            return { ok: true, json: async () => ({ status_url: "https://queue.fal.run/status", response_url: "https://queue.fal.run/response" }) };
        }
        throw new Error(`unexpected url ${u}`);
    });
    try {
        const video = await falCinemagraph(ds, "a misty forest");
        assert.equal(video, "https://fal.media/loop.mp4", "returns the Wan 2.2 video URL");
        // The still prompt is ON-BRAND: subject + the identity's palette (a hex anchor) baked in.
        const still = seen.find((s) => s.url.startsWith("https://fal.run/"));
        assert.ok(still, "made a text-to-image call for the still");
        const prompt = still.body.prompt;
        assert.ok(prompt.includes("a misty forest"), "still prompt carries the subject");
        assert.ok(/#[0-9a-f]{6}/i.test(prompt), "still prompt anchors the palette by hex");
        // The image-to-video call animates the generated still.
        const submit = seen.find((s) => s.url.startsWith("https://queue.fal.run/") && s.method === "POST");
        assert.ok(submit, "submitted an image-to-video job");
        assert.equal(submit.body.image_url, "https://fal.media/still.jpg", "animates the generated still");
    }
    finally {
        restore();
    }
});
test("falCinemagraph returns null when the still generation yields nothing", async () => {
    process.env["FAL_KEY"] = "test-key";
    let videoCalls = 0;
    globalThis.fetch = (async (url) => {
        const u = String(url);
        if (u.startsWith("https://fal.run/"))
            return { ok: true, json: async () => ({ images: [] }) };
        videoCalls++;
        return { ok: true, json: async () => ({}) };
    });
    try {
        assert.equal(await falCinemagraph(ds), null, "no still → null (no video call)");
        assert.equal(videoCalls, 0, "never attempts image-to-video without a still");
    }
    finally {
        restore();
    }
});
// Regression: the two live-caught fal 422s.
test("falTextToImage clamps num_images to fal's max of 4 (find_image asks for 12)", async () => {
    process.env["FAL_KEY"] = "test-key";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let body = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.fetch = (async (_u, init) => {
        body = JSON.parse(init.body);
        return { ok: true, json: async () => ({ images: [{ url: "u" }] }) };
    });
    try {
        await falTextToImage("x", { count: 12 });
        assert.equal(body.num_images, 4, "count 12 → clamped to fal's max of 4");
    }
    finally {
        restore();
    }
});
test("falImageToVideo sends a fixed aspect_ratio (Wan rejects 'auto'/odd sizes)", async () => {
    process.env["FAL_KEY"] = "test-key";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bodies = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.fetch = (async (u, init) => {
        const url = String(u);
        if (init?.method === "POST")
            bodies.push(JSON.parse(init.body));
        if (url.endsWith("/status"))
            return { ok: true, json: async () => ({ status: "COMPLETED" }) };
        if (url.endsWith("/response"))
            return { ok: true, json: async () => ({ video: { url: "v.mp4" } }) };
        return { ok: true, json: async () => ({ status_url: "https://queue.fal.run/status", response_url: "https://queue.fal.run/response" }) };
    });
    try {
        const v = await falImageToVideo("img", "motion", { pollMs: 1000 });
        assert.equal(v, "v.mp4");
        assert.equal(bodies[0].aspect_ratio, "16:9", "defaults to a Wan-supported aspect_ratio");
    }
    finally {
        restore();
    }
});
//# sourceMappingURL=fal-client.test.js.map