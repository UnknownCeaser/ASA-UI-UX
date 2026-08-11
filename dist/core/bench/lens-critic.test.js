import { test } from "node:test";
import assert from "node:assert/strict";
import { auditLensUsage, lensFindingsAsIssues } from "./lens-critic.js";
const codes = (html) => auditLensUsage(html).map((f) => f.code);
test("a clean page (no effects) yields no findings", () => {
    const html = `<main><h1>Hello</h1><p>Some perfectly ordinary body copy with no effects at all.</p></main>`;
    assert.deepEqual(auditLensUsage(html), []);
});
test("a media-only effect on a <p> is flagged (legibility craft-floor)", () => {
    const html = `<p class="asa-fx-chroma">This paragraph should never be distorted.</p>`;
    const f = auditLensUsage(html);
    assert.equal(f.length, 1);
    assert.equal(f[0].code, "media-effect-on-text");
    assert.equal(f[0].severity, "P1");
    assert.match(f[0].message, /chroma/);
});
test("a media-only effect on a large display heading is ALLOWED (not body copy)", () => {
    // <h1> is not a body/interactive text tag → chroma on a headline is a valid signature move.
    const html = `<h1 class="asa-fx-chroma">GLITCH</h1>`;
    assert.deepEqual(auditLensUsage(html), []);
});
test("a media effect on <img> is fine WITH alt, flagged WITHOUT it", () => {
    assert.deepEqual(codes(`<img class="asa-fx-glass" alt="A rippling hero" src="x.jpg">`), [], "with alt → clean");
    assert.deepEqual(codes(`<img class="asa-fx-glass" src="x.jpg">`), ["media-effect-img-no-alt"], "no alt → flagged");
});
test("a media effect on <nav> is flagged (warps the nav links)", () => {
    assert.deepEqual(codes(`<nav class="asa-fx-halo"><a href="#">Home</a></nav>`), ["media-effect-on-nav"]);
});
test("a media effect on an interactive <a>/<button>/<label> is flagged", () => {
    assert.ok(codes(`<a href="#" class="asa-fx-chroma">click</a>`).includes("media-effect-on-text"));
    assert.ok(codes(`<button class="asa-fx-glass">go</button>`).includes("media-effect-on-text"));
});
test("kinetic-type on long running copy is flagged; on a short line it is fine", () => {
    const long = `<p class="asa-kinetic-type">${"word ".repeat(20)}</p>`;
    assert.deepEqual(codes(long), ["kinetic-on-body-copy"]);
    const short = `<p class="asa-kinetic-type">Design that moves</p>`;
    assert.deepEqual(codes(short), [], "short line (≤14 words) is a fine kinetic target");
});
test("motion without a reduced-motion guard is flagged; with the guard it passes", () => {
    const unguarded = `<style>@keyframes spin{to{transform:rotate(360deg)}}.x{animation:spin 2s}</style>`;
    assert.deepEqual(codes(unguarded), ["motion-without-reduced-motion"]);
    const guarded = unguarded + `<style>@media (prefers-reduced-motion: reduce){.x{animation:none}}</style>`;
    assert.deepEqual(codes(guarded), [], "a reduced-motion guard clears the finding");
});
test("a darkening page-safe effect over a section of body copy is a P2 advisory", () => {
    const html = `<section class="asa-fx-vignette"><h2>Title</h2><p>edge copy here</p></section>`;
    const f = auditLensUsage(html);
    assert.equal(f.length, 1);
    assert.equal(f[0].code, "darkening-over-body-copy");
    assert.equal(f[0].severity, "P2");
    // vignette over a section with NO body copy is fine (no advisory)
    assert.deepEqual(auditLensUsage(`<section class="asa-fx-vignette"><img alt="x" src="y"></section>`), []);
});
test("findings are ordered P0 → P1 → P2 and de-duplicated", () => {
    const html = `<p class="asa-fx-chroma">a</p><p class="asa-fx-chroma">b</p>` + // same code+msg twice → deduped
        `<section class="asa-fx-grain"><p>copy</p></section>`;
    const f = auditLensUsage(html);
    const sev = f.map((x) => x.severity);
    assert.deepEqual([...sev].sort(), sev, "already in P1→P2 order");
    assert.equal(f.filter((x) => x.code === "media-effect-on-text").length, 1, "duplicate P1 collapsed");
});
test("lensFindingsAsIssues renders the 'P1: message' strings the critique pass collects", () => {
    const issues = lensFindingsAsIssues(auditLensUsage(`<p class="asa-fx-chroma">x</p>`));
    assert.equal(issues.length, 1);
    assert.match(issues[0], /^P1: /);
});
//# sourceMappingURL=lens-critic.test.js.map