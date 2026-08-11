import { test } from "node:test";
import assert from "node:assert/strict";
import { injectRevealFailsafe } from "./reveal-failsafe.js";
const doc = (body) => `<!doctype html><html><head><title>t</title></head><body>${body}</body></html>`;
test("injects the failsafe style + script right before </body>", () => {
    const out = injectRevealFailsafe(doc('<section class="reveal">hi</section>'));
    assert.match(out, /<style id="asa-reveal-failsafe">/, "failsafe CSS present");
    assert.match(out, /<script id="asa-reveal-failsafe-js">/, "failsafe JS present");
    // Injected before the closing body tag (so the DOM it protects is already parsed).
    const styleIdx = out.indexOf('id="asa-reveal-failsafe"');
    assert.ok(styleIdx < out.lastIndexOf("</body>"), "block sits inside <body>, before </body>");
});
test("the failsafe forces the revealed state and reveals on error / observer / timeout", () => {
    const out = injectRevealFailsafe(doc("<main></main>"));
    assert.match(out, /\[data-asa-seen\]\{opacity:1!important/, "data-asa-seen forces visible");
    assert.match(out, /addEventListener\('error',seeAll,true\)/, "hard page error → reveal everything");
    assert.match(out, /IntersectionObserver/, "our own observer reveals on scroll");
    assert.match(out, /setTimeout\(seeAll,\d+\)/, "absolute catch-all timeout");
    assert.match(out, /prefers-reduced-motion/, "reduced-motion path reveals immediately");
});
test("targets reveal-INTENT selectors only — never generic modals/dropdowns or bare fade/animate", () => {
    // The selector is embedded via JSON.stringify, so its quotes appear escaped (\"reveal\") — assert on
    // escaping-agnostic substrings.
    const out = injectRevealFailsafe(doc("<div></div>"));
    assert.ok(out.includes("reveal"), "matches reveal-intent classes");
    assert.ok(out.includes("fade-in") && out.includes("slide-in"), "matches fade-in / slide-in reveals");
    assert.ok(out.includes("data-aos"), "matches the AOS library convention");
    assert.ok(!out.includes("modal"), "never targets modals");
    assert.ok(!out.includes("dropdown"), "never targets dropdowns");
    // bare fade/animate are excluded (Bootstrap .fade modals, Tailwind animate-* utilities) — only -in/-up.
    // A bare-fade selector would embed as  fade\"  (fade immediately before the escaped closing quote).
    assert.ok(!out.includes('fade\\"'), "no bare fade selector (only fade-in / fade-up)");
});
test("rescues an entrance transition (asa-warp-in) that wraps the whole page", () => {
    const out = injectRevealFailsafe(doc('<main class="grimoire asa-warp-in">content</main>'));
    // The warp entrance is covered by the rescue paths (error handler + timeout seeAll query ENT)...
    assert.ok(out.includes("warp"), "the entrance selector covers warp-in");
    assert.ok(out.includes("ENT"), "entrance nodes are a distinct rescue set");
    // ...but must NOT be fed to the scroll observer (that would cut its entrance animation on a healthy page).
    // The observer only ever observes the SCROLL set (`els`), never `ent`.
    assert.match(out, /io\.observe/, "a scroll observer exists");
    assert.match(out, /els\.forEach\(function\(el\)\{io\.observe/, "the observer is fed the scroll set only");
    assert.doesNotMatch(out, /ent\.forEach\(function\(el\)\{io\.observe/, "entrance nodes are NOT observed (animation preserved)");
});
test("idempotent — a page already carrying the failsafe is returned unchanged", () => {
    const once = injectRevealFailsafe(doc('<section class="fade-in">x</section>'));
    const twice = injectRevealFailsafe(once);
    assert.equal(twice, once, "second pass is a no-op (no double injection)");
});
test("a fragment with no </body> is left untouched (nothing to protect)", () => {
    const frag = '<div class="reveal">just a fragment</div>';
    assert.equal(injectRevealFailsafe(frag), frag);
});
//# sourceMappingURL=reveal-failsafe.test.js.map