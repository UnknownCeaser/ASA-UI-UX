import { test } from "node:test";
import assert from "node:assert/strict";
import { generateAsciiMotion, buildAsciiMotionHtml, buildAsciiMotionFragment } from "./ascii.js";
test("typewriter reveals the text and is deterministic for a seed", () => {
    const a = generateAsciiMotion("HELLO BRAND", { effect: "typewriter", frames: 24, seed: 7 });
    const b = generateAsciiMotion("HELLO BRAND", { effect: "typewriter", frames: 24, seed: 7 });
    assert.deepEqual(a, b, "same seed → same frames");
    assert.equal(a.length, 24);
    assert.ok(a[a.length - 1].includes("HELLO BRAND"), "ends fully revealed");
});
test("glitch settles to the clean text and corrupts early frames", () => {
    const f = generateAsciiMotion("SIGNAL", { effect: "glitch", frames: 30, seed: 3 });
    assert.equal(f[f.length - 1], "SIGNAL", "last frame settles to clean text");
    assert.notEqual(f[0], "SIGNAL", "first frame is corrupted");
    // deterministic
    assert.deepEqual(f, generateAsciiMotion("SIGNAL", { effect: "glitch", frames: 30, seed: 3 }));
});
test("buildAsciiMotionHtml is self-contained and plays the frames in a <pre>", () => {
    const frames = ["A", "AB", "ABC"];
    const html = buildAsciiMotionHtml(frames, { fps: 10, fg: "#33ff66", bg: "#000" });
    assert.ok(!/https?:\/\//.test(html), "no external references");
    assert.ok(html.includes("<pre"), "renders into a <pre>");
    assert.ok(html.includes("requestAnimationFrame"), "has the loop");
    assert.ok(html.includes("FPS = 10"));
    assert.ok(html.includes(JSON.stringify(frames)), "frames inlined");
    assert.ok(/prefers-reduced-motion/.test(html), "honors reduced motion");
});
test("buildAsciiMotionHtml escapes </script> in frame text (no <script> breakout)", () => {
    const html = buildAsciiMotionHtml(["</script><img src=x onerror=alert(1)>"], { fps: 10 });
    // The only literal </script> must be the runtime's own closing tag — not injected by frame data.
    assert.equal((html.match(/<\/script>/g) ?? []).length, 1, "frame data must not add a second </script>");
    assert.ok(html.includes("\\u003c"), "the frame's '<' is escaped");
});
test("buildAsciiMotionHtml throws on no frames", () => {
    assert.throws(() => buildAsciiMotionHtml([], {}), /no frames/);
});
test("buildAsciiMotionFragment is an inline, uniquely-scoped IIFE widget", () => {
    const frag = buildAsciiMotionFragment(["A", "AB"], { fps: 10, id: "q3" });
    assert.ok(!frag.includes("<!doctype") && !frag.includes("<html"), "a fragment, not a document");
    assert.ok(frag.includes('id="asa-ascii-q3"'), "uniquely scoped id");
    assert.ok(frag.includes("(function(){") && frag.includes("})();"), "IIFE-scoped");
    assert.ok(!/https?:\/\//.test(frag), "no external refs");
});
//# sourceMappingURL=ascii.test.js.map