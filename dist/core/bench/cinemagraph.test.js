import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCinemagraphHtml, buildCinemagraphFragment, buildVideoCinemagraphFragment } from "./cinemagraph.js";
const frame = (tag) => Buffer.from(`png-${tag}`);
test("buildCinemagraphHtml is fully self-contained — no external references", () => {
    const html = buildCinemagraphHtml([frame("a"), frame("b"), frame("c")], {
        fps: 24,
        width: 360,
        height: 360,
        background: "#101014",
    });
    // No network deps: the only URIs are inlined data: URIs.
    assert.ok(!/https?:\/\//.test(html), "must not reference any http(s) URL");
    assert.ok(!/src=["']\.?\//.test(html), "must not reference local files");
    assert.ok(html.includes("data:image/png;base64,"), "frames inlined as data URIs");
});
test("buildCinemagraphHtml inlines every frame + a canvas player at the spec fps", () => {
    const frames = [frame("a"), frame("b"), frame("c"), frame("d")];
    const html = buildCinemagraphHtml(frames, { fps: 12, width: 200, height: 200 });
    // One data URI per frame.
    const count = (html.match(/data:image\/png;base64,/g) ?? []).length;
    assert.equal(count, frames.length);
    assert.ok(html.includes("<canvas"), "renders into a canvas");
    assert.ok(html.includes("requestAnimationFrame"), "has the loop");
    assert.ok(html.includes("FPS = 12"), "uses the spec fps");
    assert.ok(/prefers-reduced-motion/.test(html), "honors reduced motion");
});
test("buildCinemagraphHtml defaults the poster to the middle frame and applies the background", () => {
    const html = buildCinemagraphHtml([frame("a"), frame("b"), frame("c")], {
        fps: 30,
        width: 100,
        height: 100,
        background: "#abcdef",
    });
    assert.ok(html.includes("POSTER = 1"), "middle of 3 frames");
    assert.ok(html.includes("background: #abcdef"), "paints the system background");
});
test("buildCinemagraphHtml throws on an empty frame set", () => {
    assert.throws(() => buildCinemagraphHtml([], { fps: 30, width: 10, height: 10 }), /no frames/);
});
test("buildCinemagraphFragment is an inline, uniquely-scoped, IIFE-wrapped widget", () => {
    const frag = buildCinemagraphFragment([frame("a"), frame("b")], { fps: 12, width: 320, height: 320, id: "x7" });
    assert.ok(!frag.includes("<!doctype") && !frag.includes("<html"), "a fragment, not a document");
    assert.ok(frag.includes('id="asa-cine-x7"'), "uniquely scoped canvas id");
    assert.ok(frag.includes("(function(){") && frag.includes("})();"), "IIFE-scoped (no global collisions)");
    assert.ok(frag.includes("data:image/png;base64,") && !/https?:\/\//.test(frag), "frames inlined, no external refs");
});
test("the brand tint is overlaid on the motion when provided (and absent otherwise)", () => {
    const tinted = buildCinemagraphFragment([frame("a"), frame("b")], { fps: 12, width: 320, height: 320, id: "t1", tint: "#ff2bd6" });
    assert.ok(tinted.includes("#ff2bd6"), "accent injected as the tint");
    assert.ok(tinted.includes("globalCompositeOperation") && tinted.includes("overlay"), "blended onto each frame");
    const plain = buildCinemagraphFragment([frame("a")], { fps: 12, width: 320, height: 320, id: "t2" });
    assert.ok(plain.includes('var TINT=""'), "no tint → empty (no overlay drawn)");
});
test("buildVideoCinemagraphFragment emits a self-contained, reduced-motion-aware <video> hero", () => {
    const frag = buildVideoCinemagraphFragment("https://fal.media/loop.mp4", { id: "v9", poster: "https://fal.media/still.jpg", label: "Nimbus hero" });
    // A fragment, not a document; uniquely-scoped, IIFE-wrapped, no global collisions.
    assert.ok(!frag.includes("<!doctype") && !frag.includes("<html"), "a fragment, not a document");
    assert.ok(frag.includes("<video") && frag.includes('id="asa-video-cine-v9"'), "uniquely scoped <video> element");
    assert.ok(frag.includes("(function(){") && frag.includes("})();"), "IIFE-scoped");
    // Autoplay-muted-loop-playsinline hero contract.
    assert.ok(frag.includes("muted") && frag.includes("loop") && frag.includes("playsinline"), "muted looping inline video");
    assert.ok(frag.includes("object-fit:cover"), "cover fit for a hero box");
    // Reduced-motion aware: autoplay is applied by the IIFE only when reduce is false; poster/pause otherwise.
    assert.ok(frag.includes("prefers-reduced-motion"), "checks reduced-motion");
    assert.ok(/if\(reduce\)/.test(frag) && frag.includes("v.pause()"), "pauses (poster) under reduced motion");
    assert.ok(frag.includes("v.setAttribute('autoplay','')"), "autoplays only when motion is allowed");
    // The video is referenced by URL (genmedia clip is too heavy to inline).
    assert.ok(frag.includes("https://fal.media/loop.mp4"), "sources the provided video URL");
    assert.ok(frag.includes('poster="https://fal.media/still.jpg"'), "renders the poster attribute");
});
test("buildVideoCinemagraphFragment works without a poster and defaults its label", () => {
    const frag = buildVideoCinemagraphFragment("https://fal.media/x.mp4", { id: "np" });
    assert.ok(!frag.includes("poster="), "no poster attribute when none supplied");
    assert.ok(frag.includes('aria-label="cinemagraph"'), "defaults the accessible label");
});
test("buildVideoCinemagraphFragment throws on an empty URL", () => {
    assert.throws(() => buildVideoCinemagraphFragment("", { id: "z" }), /no videoUrl/);
});
test("aspectCss shapes both fragment paths (canvas + video) via aspect-ratio + object-fit cover", () => {
    const canvas = buildCinemagraphFragment([Buffer.from("p")], { fps: 10, width: 320, height: 320, id: "c1", aspectCss: "16 / 9" });
    assert.ok(canvas.includes("aspect-ratio:16 / 9") && canvas.includes("object-fit:cover"), "canvas honours aspect");
    const video = buildVideoCinemagraphFragment("https://x/v.mp4", { id: "v1", aspectCss: "9 / 16" });
    assert.ok(video.includes("aspect-ratio:9 / 16") && video.includes("object-fit:cover"), "video honours aspect");
    // Default (no aspectCss) keeps the intrinsic/fixed-height behaviour.
    const plain = buildVideoCinemagraphFragment("https://x/v.mp4", { id: "v2", height: 480 });
    assert.ok(plain.includes("height:480px") && !plain.includes("aspect-ratio:"), "no aspect → fixed height");
});
//# sourceMappingURL=cinemagraph.test.js.map