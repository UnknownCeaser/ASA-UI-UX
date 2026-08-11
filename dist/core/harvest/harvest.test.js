import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { ARCHETYPES } from "../archetypes/index.js";
import { injectSectionIds } from "../generation/slop-lint.js";
import { harvestTemplate, classifyRole, selectSections, sliceSections } from "./extract.js";
import { emitHarvested } from "./emit.js";
const dsA = resolveDesignSystem(ARCHETYPES[0], { prompt: "a launch page for a synth pedal" });
// a DIFFERENT identity to re-theme onto — pick one whose accent clearly differs
const dsB = resolveDesignSystem(ARCHETYPES.find((a) => a.colorMood !== ARCHETYPES[0].colorMood), { prompt: "re-theme target" });
const cA = dsA.tokens.color;
// A freeform, agent-style page: CSS in <head> (palette as LITERALS), div-soup-ish structure, a <main>
// wrapper around content sections + article cards, stamped exactly like finalize does.
const AGENT_HTML = injectSectionIds(`<!DOCTYPE html><html><head><style>
  body { background: ${cA.bg.hex}; color: ${cA.fg.hex}; }
  .btn { background: ${cA.accent.hex}; color: ${cA.bg.hex}; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); }
</style></head><body>
  <header><nav><a href="#">Home</a><a href="#">Pricing</a></nav></header>
  <main>
    <section class="hero" style="border-bottom: 2px solid ${cA.accent.hex}"><h1>The Pedal</h1><p>Warm drive.</p></section>
    <section class="features grid"><article class="card">A</article><article class="card">B</article><article class="card">C</article></section>
    <section class="cta"><button class="btn">Buy now</button></section>
  </main>
  <footer>© 2026 Pedalworks</footer>
</body></html>`);
test("slicer: finds every stamped section; selector keeps top-level content sections, unwraps <main>", () => {
    const all = sliceSections(AGENT_HTML);
    assert.ok(all.some((s) => s.tag === "main"), "main is stamped");
    const top = selectSections(all);
    const tags = top.map((s) => s.tag);
    assert.ok(!tags.includes("main"), "main is unwrapped, not a section");
    // header + 3 content sections + footer = 5; the article cards (inside features) are NOT sections
    assert.equal(top.length, 5, "5 top-level sections");
    assert.ok(!top.some((s) => s.tag === "article"), "article cards are components, not top-level sections");
});
test("role classification: nav / hero / feature-grid / cta / footer", () => {
    const t = harvestTemplate(AGENT_HTML, dsA, { id: "h1" });
    assert.deepEqual(t.sections.map((s) => s.role), ["nav", "hero", "feature-grid", "cta", "footer"]);
    // components recognized (micro layout)
    const cta = t.sections.find((s) => s.role === "cta");
    assert.ok(cta.components.includes("button"), "cta carries a button component");
    const feat = t.sections.find((s) => s.role === "feature-grid");
    assert.ok(feat.components.includes("card"), "feature-grid carries card components");
});
test("token-binding: source palette LITERALS become var(--asa-color-*)", () => {
    const t = harvestTemplate(AGENT_HTML, dsA, { id: "h2" });
    assert.ok(t.css.includes("var(--asa-color-accent)"), "css accent literal rebound to a token");
    assert.ok(!t.css.includes(cA.accent.hex), "no residual source accent literal in css");
    const hero = t.sections.find((s) => s.role === "hero");
    assert.ok(hero.html.includes("var(--asa-color-accent)"), "inline hero literal rebound too");
});
test("RE-THEME: emit under a different identity swaps the palette, keeps the structure", () => {
    const t = harvestTemplate(AGENT_HTML, dsA, { id: "h3" });
    const out = emitHarvested(t, dsB);
    assert.ok(out.includes(dsB.tokens.color.accent.hex), "the target identity's accent is projected");
    if (cA.accent.hex !== dsB.tokens.color.accent.hex) {
        // source literal must not survive re-theme (it was rebound to a token)
        assert.ok(!out.includes(cA.accent.hex), "source palette does not leak through");
    }
    // structure preserved: all 5 top-level sections re-emitted (nested article cards stay nested)
    assert.equal(selectSections(sliceSections(out)).length, 5, "all top-level sections survive re-emit");
});
test("RE-LAYOUT: reordering by role changes section order deterministically", () => {
    const t = harvestTemplate(AGENT_HTML, dsA, { id: "h4" });
    const reordered = emitHarvested(t, dsA, { roleOrder: ["footer", "cta", "feature-grid", "hero", "nav"] });
    const footerAt = reordered.indexOf("Pedalworks");
    const navAt = reordered.indexOf(">Home<");
    assert.ok(footerAt >= 0 && navAt >= 0, "both landmarks present");
    assert.ok(footerAt < navAt, "footer now precedes the nav");
    // deterministic
    assert.equal(emitHarvested(t, dsA, { roleOrder: ["footer", "cta", "feature-grid", "hero", "nav"] }), reordered);
});
test("harvest carries a fingerprint + provenance", () => {
    const t = harvestTemplate(AGENT_HTML, dsA, { id: "h5", sourceDesignId: "src-1" });
    assert.match(t.fingerprint, /^[a-z0-9]+$/);
    assert.equal(t.sourceDesignId, "src-1");
    assert.equal(t.archetypeId, ARCHETYPES[0].id);
    assert.deepEqual(t.roleOrder, ["nav", "hero", "feature-grid", "cta", "footer"]);
});
test("classifyRole: data + form sections", () => {
    assert.equal(classifyRole("section", `<section><table><tr><td>x</td></tr></table></section>`), "data");
    assert.equal(classifyRole("section", `<section><form><input/><input/></form></section>`), "form");
    assert.equal(classifyRole("footer", `<footer>x</footer>`), "footer");
});
test("scripts don't pollute classification and are stripped from the stored IR (the fal-loader case)", () => {
    // A media section whose only quote-heavy text is a fal cinemagraph loader — it MUST NOT read as a
    // pull-quote (the >100%-coverage editorial bug), and behavior must not travel into the template.
    const html = injectSectionIds(`<!DOCTYPE html><html><head></head><body>
    <section class="hero-media">
      <script>var SRC="https://v3b.fal.me/files/zebra/aaaaaaaaaaaaaaaaaaaaaaaa.mp4";mountVideo(SRC)</script>
      <img src="poster.webp" alt="a slow roast">
    </section>
  </body></html>`);
    const t = harvestTemplate(html, dsA, { id: "hs" });
    const sec = t.sections[0];
    assert.notEqual(sec.role, "testimonial", "a quoted URL inside a <script> is not a pull-quote");
    assert.ok(!/<script/i.test(sec.html), "the <script> is stripped from the stored fragment");
    assert.ok(sec.html.includes("<img"), "the structural media is kept");
});
test("title: captured from the source and used by emit (re-theme keeps the source's tab label)", () => {
    const html = injectSectionIds(`<!DOCTYPE html><html><head><title>The Daily Grind</title></head><body><section><h1>Hi</h1></section></body></html>`);
    const t = harvestTemplate(html, dsA, { id: "ht" });
    assert.equal(t.title, "The Daily Grind", "source <title> captured into the IR");
    const out = emitHarvested(t, dsB);
    assert.match(out, /<title>The Daily Grind<\/title>/, "re-emit uses the harvested title, not the theme identity's name");
});
test("emit falls back to the identity name when the source had no <title>", () => {
    const t = harvestTemplate(AGENT_HTML, dsA, { id: "hf" }); // AGENT_HTML has no <title>
    assert.equal(t.title, undefined, "no source title → field omitted");
    const out = emitHarvested(t, dsB);
    assert.match(out, /<title>[^<]+<\/title>/, "a non-empty title still emitted (the identity name)");
});
test("title entities are decoded on capture so emit escapes exactly once (no double-escape, idempotent)", () => {
    const html = injectSectionIds(`<!DOCTYPE html><html><head><title>Loam &amp; Lot &#8212; caf&#233;</title></head><body><section><h1>Hi</h1></section></body></html>`);
    const t = harvestTemplate(html, dsA, { id: "he" });
    assert.equal(t.title, "Loam & Lot — café", "stored title is PLAIN decoded text");
    const out = emitHarvested(t, dsB);
    // emit re-encodes exactly once → a single &amp; in the markup, and NO &amp;amp;
    assert.match(out, /<title>Loam &amp; Lot — café<\/title>/, "single, correct escaping on re-emit");
    assert.doesNotMatch(out, /&amp;amp;/, "never double-escaped");
});
//# sourceMappingURL=harvest.test.js.map