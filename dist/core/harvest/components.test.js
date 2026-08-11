import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { ARCHETYPES } from "../archetypes/index.js";
import { harvestTemplate } from "./extract.js";
import { extractComponents, scopeCss, splitCssTopLevel } from "./components.js";
import { emitComponent } from "./emit.js";
const dsA = resolveDesignSystem(ARCHETYPES[0], { prompt: "a launch page for a synth pedal" });
const dsB = resolveDesignSystem(ARCHETYPES.find((a) => a.colorMood !== ARCHETYPES[0].colorMood), { prompt: "re-theme target" });
const cA = dsA.tokens.color;
const PAGE = `<!DOCTYPE html><html><head><style>
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
  .card { border: 1px solid ${cA.muted.hex}; padding: 16px; }
  .btn { background: ${cA.accent.hex}; color: ${cA.bg.hex}; border-radius: 8px; padding: 10px 16px; }
  .btn:hover { filter: brightness(1.1); }
  @media (max-width: 600px) { .btn { width: 100%; } .grid { grid-template-columns: 1fr; } }
</style></head><body>
  <header><nav><a href="#">Home</a><a href="#">Pricing</a></nav></header>
  <main>
    <section class="hero"><h1>The Pedal</h1></section>
    <section class="features grid">
      <article class="card">A</article><article class="card">B</article><article class="card">C</article>
    </section>
    <section class="cta"><button class="btn">Buy now</button></section>
  </main>
  <footer>© 2026</footer>
</body></html>`;
function components() {
    const t = harvestTemplate(PAGE, dsA, { id: "tpl" });
    return { t, comps: extractComponents(PAGE, t.css, dsA, { idOf: (s) => s, sourceTemplateId: "tpl", sourceDesignId: "d1" }) };
}
test("splitCssTopLevel: top-level rules + @media blocks, brace-depth aware", () => {
    const nodes = splitCssTopLevel(`.a{x:1}@media (max-width:600px){.a{y:2}.b{z:3}}.c{w:4}`);
    assert.equal(nodes.length, 3);
    assert.equal(nodes[1].kind, "at");
    assert.match(nodes[1].prelude, /@media/);
});
test("scopeCss: keeps only the component's rules (incl. its @media), drops unrelated ones", () => {
    const css = harvestTemplate(PAGE, dsA, { id: "x" }).css;
    const scoped = scopeCss(css, "button", ["btn"]);
    assert.ok(scoped.includes(".btn"), "keeps the .btn rule");
    assert.ok(scoped.includes(":hover"), "keeps the .btn:hover state");
    assert.ok(/@media[^}]*\.btn/s.test(scoped), "keeps the responsive .btn rule inside @media");
    assert.ok(!scoped.includes(".card"), "drops unrelated .card");
    assert.ok(!scoped.includes(".grid"), "drops unrelated .grid");
});
test("extractComponents: recognizes button / card / nav; DEDUPES identical instances", () => {
    const { comps } = components();
    const types = comps.map((c) => c.type).sort();
    assert.deepEqual([...new Set(types)].sort(), ["button", "card", "nav"]);
    // 3 identical article.card → ONE library entry
    assert.equal(comps.filter((c) => c.type === "card").length, 1, "identical cards dedupe to one");
});
test("extractComponents: each component is token-bound + carries its scoped css", () => {
    const { comps } = components();
    const btn = comps.find((c) => c.type === "button");
    assert.ok(btn.css.includes("var(--asa-color-accent)"), "scoped css is token-bound");
    assert.ok(!btn.css.includes(cA.accent.hex), "no residual source literal");
    assert.ok(btn.css.includes(".btn"), "carries its own rule");
    assert.match(btn.signature, /^button-[a-z0-9]+$/, "filename-safe signature");
});
test("signature is stable → re-harvesting the same page adds nothing new", () => {
    const a = components().comps.map((c) => c.signature).sort();
    const b = components().comps.map((c) => c.signature).sort();
    assert.deepEqual(a, b, "deterministic signatures");
});
// Traversal safety moved down a layer: the harvest store now keys into ObjectStore, whose
// `assertSafeKey` rejects any `../` segment before touching R2/disk (see object-store.test.ts), and
// the DB index is parameterized. A malicious `:id`/signature yields an unsafe key → getText throws →
// the store's `.catch(() => null)` returns null (plus endpoint id-shape validation upstream).
test("emitComponent RE-THEMES: the same button under a different identity", () => {
    const { comps } = components();
    const btn = comps.find((c) => c.type === "button");
    const out = emitComponent(btn, dsB);
    assert.ok(out.includes(dsB.tokens.color.accent.hex), "target identity's accent projected");
    assert.ok(out.includes("Buy now"), "the component renders");
    assert.ok(out.startsWith("<!DOCTYPE html>"), "standalone harness");
});
//# sourceMappingURL=components.test.js.map