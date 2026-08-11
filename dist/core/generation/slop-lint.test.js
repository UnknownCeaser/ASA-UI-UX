import { test } from "node:test";
import assert from "node:assert/strict";
import { auditSlop, injectSlopComment, injectSectionIds } from "./slop-lint.js";
import { finalizeDesignHtml } from "./css-compat.js";
test("auditSlop flags the high-precision AI tells", () => {
    const sloppy = `<style>body{font-family:Inter,sans-serif;color:#6366f1}h1{background-clip:text}a{transition:all .2s}</style>`;
    const codes = auditSlop(sloppy).map((f) => f.code);
    assert.ok(codes.includes("font-inter"));
    assert.ok(codes.includes("ai-purple"));
    assert.ok(codes.includes("gradient-text"));
    assert.ok(codes.includes("transition-all"));
});
test("auditSlop is quiet on a clean, on-identity page (no false positives)", () => {
    const clean = `<style>body{font-family:'Cormorant Garamond',serif;color:#19110a;background:#f5edde}a{transition:color .2s}</style>`;
    assert.deepEqual(auditSlop(clean), [], "no findings for on-token styling");
});
test("injectSectionIds stamps a stable index on structural regions, idempotently", () => {
    const html = `<body><header>h</header><main><section>a</section><section class="x">b</section></main></body>`;
    const once = injectSectionIds(html);
    assert.match(once, /<header data-asa-section="0"/);
    assert.match(once, /<main data-asa-section="1"/);
    assert.match(once, /<section data-asa-section="2"/);
    assert.match(once, /<section data-asa-section="3" class="x"/);
    assert.equal(injectSectionIds(once), once, "idempotent");
});
test("injectSlopComment appends an inspectable (non-visual) comment before </body>; no-op when clean", () => {
    const html = "<html><body><p>hi</p></body></html>";
    const withFindings = injectSlopComment(html, auditSlop(`<style>font-family:Inter</style>`));
    assert.match(withFindings, /<!--asa-slop-report[\s\S]*font-inter[\s\S]*-->\s*<\/body>/);
    assert.equal(injectSlopComment(html, []), html, "empty findings → unchanged");
});
test("finalizeDesignHtml runs the lint + section-ids passes unconditionally", () => {
    const page = `<!DOCTYPE html><html><body><main><section>hero</section></main><style>h1{font-family:Inter}</style></body></html>`;
    const out = finalizeDesignHtml(page);
    assert.match(out, /data-asa-section="0"/, "section ids stamped");
    assert.match(out, /asa-slop-report/, "slop lint ran (not gated on enableCritique)");
    assert.match(out, /font-inter/, "the Inter tell is reported");
});
test("injectSectionIds stamps NEW sections continuing from max+1; existing ids never change", () => {
    const html = `<body><section data-asa-section="0">a</section><section data-asa-section="4">b</section><section class="new">c</section><footer>f</footer></body>`;
    const out = injectSectionIds(html);
    assert.match(out, /<section data-asa-section="0">a<\/section>/, "existing id 0 unchanged");
    assert.match(out, /<section data-asa-section="4">b<\/section>/, "existing id 4 unchanged");
    assert.match(out, /<section data-asa-section="5" class="new">/, "new section gets max+1");
    assert.match(out, /<footer data-asa-section="6">/, "subsequent new tag increments");
    assert.equal(injectSectionIds(out), out, "idempotent once fully stamped");
});
//# sourceMappingURL=slop-lint.test.js.map