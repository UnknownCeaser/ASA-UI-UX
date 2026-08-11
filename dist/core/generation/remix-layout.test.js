import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { LAYOUT_BY_STANCE } from "../design-system/tables.js";
import { ARCHETYPES } from "../archetypes/index.js";
import { remixLayoutHtml, remixLayoutViaHarvest } from "./remix-layout.js";
import { injectSectionIds } from "./slop-lint.js";
const UI_ARCH = ARCHETYPES.find((a) => a.layoutStance === "dashboard-modular");
const PAGE_ARCH = ARCHETYPES.find((a) => a.layoutStance === "editorial-scroll");
const UI_PROMPT = "an inventory admin dashboard for a plant nursery";
const PAGE_PROMPT = "a launch page for a synth pedal";
test("remix advances to the next DISTINCT variant and is deterministic ($0, no LLM)", () => {
    const ds = resolveDesignSystem(UI_ARCH, { layoutVariant: 0, prompt: UI_PROMPT });
    const r = remixLayoutHtml(ds, UI_PROMPT);
    assert.equal(r.fromVariantId, LAYOUT_BY_STANCE["dashboard-modular"].variants[0].id, "started at variant 0");
    assert.notEqual(r.variantId, r.fromVariantId, "landed on a different variant");
    assert.equal(r.distinct, true, "the remixed surface actually differs");
    // deterministic
    assert.equal(remixLayoutHtml(ds, UI_PROMPT).html, r.html, "same input → byte-identical html");
});
test("remix skips engine-identical variants (UI ignores a density-only delta)", () => {
    // dashboard-modular v1 (exec-overview) differs from v0 only by density, which the UI engine does
    // not express → remix must NOT stop on it; it lands on v2 (ops-console → master-detail region).
    const v = LAYOUT_BY_STANCE["dashboard-modular"].variants;
    const ds = resolveDesignSystem(UI_ARCH, { layoutVariant: 0, prompt: UI_PROMPT });
    const r = remixLayoutHtml(ds, UI_PROMPT);
    assert.notEqual(r.variantId, v[1].id, "did not stop on the density-only variant");
    assert.ok(r.html.includes("uir-masterdetail") || r.ds.layout.paneTopology === "master-detail", "moved to a real topology change");
});
test("remix changes the SKELETON for a UI design, tokens unchanged", () => {
    const ds = resolveDesignSystem(UI_ARCH, { layoutVariant: 0, prompt: UI_PROMPT });
    const r = remixLayoutHtml(ds, UI_PROMPT);
    assert.equal(r.surface, "ui", "operable prompt → UI engine");
    assert.equal(r.distinct, true, "distinct=true ⇒ the surface differs from the current variant's render");
    assert.ok(r.html.startsWith("<!DOCTYPE html>"), "standalone document");
    assert.equal(JSON.stringify(r.ds.tokens), JSON.stringify(ds.tokens), "tokens unchanged (layout is a sibling)");
});
test("remix routes a narrative prompt through the page-template engine", () => {
    const ds = resolveDesignSystem(PAGE_ARCH, { layoutVariant: 0, prompt: PAGE_PROMPT });
    const r = remixLayoutHtml(ds, PAGE_PROMPT);
    assert.equal(r.surface, "page", "narrative prompt → page-template engine");
    assert.ok(r.html.startsWith("<!DOCTYPE html>"), "standalone document");
});
test("remixLayoutViaHarvest: reorders an agent page's OWN sections, structure-preserving ($0)", () => {
    const ds = resolveDesignSystem(PAGE_ARCH, { prompt: PAGE_PROMPT });
    const html = injectSectionIds(`<!DOCTYPE html><html><head><style>.x{color:${ds.tokens.color.fg.hex}}</style></head><body>
    <header><nav><a href="#">Home</a></nav></header>
    <section class="hero"><h1>HERO</h1></section>
    <section class="a"><h2>Alpha</h2><p>one</p></section>
    <section class="b"><h2>Beta</h2><p>two</p></section>
    <footer>FOOT</footer>
  </body></html>`);
    const r = remixLayoutViaHarvest(html, ds, { sourceDesignId: "d1" });
    assert.ok(r, "a rich page harvest-remixes");
    assert.equal(r.distinct, true);
    // the middle rotates (hero moves down); nav stays first, footer stays last
    const at = (needle) => r.html.indexOf(needle);
    assert.ok(at("Home") < at("Alpha"), "nav stays first");
    assert.ok(at("Alpha") < at("HERO"), "the middle rotated — Alpha now precedes the hero");
    assert.ok(at("HERO") < at("FOOT"), "footer stays last");
    // content preserved (this is the agent's OWN text, not a generic template)
    assert.ok(at("Beta") >= 0 && at("Alpha") >= 0, "the page's real content is preserved");
});
test("remixLayoutViaHarvest: returns null when there's nothing to rearrange (caller falls back)", () => {
    const ds = resolveDesignSystem(PAGE_ARCH, { prompt: PAGE_PROMPT });
    const html = injectSectionIds(`<body><header><nav><a>x</a></nav></header><section><h1>Only</h1></section></body>`);
    assert.equal(remixLayoutViaHarvest(html, ds), null, "1 reorderable section → null");
});
test("remix works on a legacy identity with no ds.layout (falls back to the archetype stance)", () => {
    const ds = resolveDesignSystem(UI_ARCH, { prompt: UI_PROMPT });
    // simulate a legacy sidecar: strip the layout sibling
    const legacy = { ...ds };
    delete legacy.layout;
    const r = remixLayoutHtml(legacy, UI_PROMPT);
    assert.equal(r.stance, "dashboard-modular", "recovered the stance from the archetype");
    assert.ok(r.ds.layout, "remixed ds carries a resolved layout");
});
//# sourceMappingURL=remix-layout.test.js.map