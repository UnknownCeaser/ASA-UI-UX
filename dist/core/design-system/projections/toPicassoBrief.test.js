import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../../archetypes/index.js";
import { resolveDesignSystem } from "../resolve.js";
import { PICASSO_ILLUSTRATION_TOKENS, toPicassoBrief } from "./toPicassoBrief.js";
const ds = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "v", prompt: "a calm tea brand" });
const clone = (d) => JSON.parse(JSON.stringify(d));
test("resolve populates DTCG-clean illustration tokens; corner derives from the layout radius", () => {
    assert.equal(ds.tokens.illustration.lineWeight.kind, "dimension");
    assert.equal(ds.tokens.illustration.detail.kind, "number");
    assert.equal(ds.tokens.illustration.cornerRadius.kind, "dimension");
    assert.equal(ds.tokens.illustration.cornerRadius.value, ds.tokens.radius.md.value, "corner derives from layout radius.md");
});
test("toPicassoBrief carries palette BY NAME + hexes, type-style, illustration style, and the subject", () => {
    const { brief, tokensConsumed } = toPicassoBrief(ds, "a steaming teacup");
    assert.match(brief, /a steaming teacup/, "the subject");
    assert.ok(brief.includes(`bg=${ds.tokens.color.bg.hex}`), "bg by name + hex");
    assert.ok(brief.includes(`accent=${ds.tokens.color.accent.hex}`), "accent by name + hex");
    assert.match(brief, /line weight/i, "carries the illustration style");
    assert.match(brief, /by name/i, "instructs reference-by-name (recolor mitigation)");
    assert.deepEqual(tokensConsumed, [...PICASSO_ILLUSTRATION_TOKENS]);
});
test("toPicassoBrief describes corners from the cornerRadius token", () => {
    const sharp = clone(ds);
    sharp.tokens.illustration.cornerRadius.value = 0;
    assert.match(toPicassoBrief(sharp, "x").brief, /sharp corners/i);
    const round = clone(ds);
    round.tokens.illustration.cornerRadius.value = 12;
    assert.match(toPicassoBrief(round, "x").brief, /rounded corners/i);
});
test("toPicassoBrief tolerates an empty subject", () => {
    assert.match(toPicassoBrief(ds, "   ").brief, /illustration of:/i);
});
test("renderStyle: material-defined archetypes opt out of flat; the rest stay flat", () => {
    const y2k = resolveDesignSystem(getArchetype("y2k-vaporwave"), { id: "v", prompt: "a chrome media player" });
    const r = toPicassoBrief(y2k, "an aqua button");
    assert.equal(r.renderStyle, "glossy-chrome", "y2k is a material identity");
    assert.match(r.brief, /Glossy Y2K chrome/i, "the material directive is in the brief");
    assert.match(r.brief, /every gradient stop \/ highlight \/ shadow referenced BY NAME/i, "non-flat recolor guard");
    const deco = toPicassoBrief(resolveDesignSystem(getArchetype("art-deco-luxe"), { prompt: "x" }), "a fan motif");
    assert.equal(deco.renderStyle, "gilded-metallic");
    const swiss = toPicassoBrief(resolveDesignSystem(getArchetype("swiss-modernist"), { prompt: "x" }), "a grid");
    assert.equal(swiss.renderStyle, "flat", "restraint identities stay flat");
    assert.match(swiss.brief, /Flat vector shapes/i);
});
test("new archetypes get their signature render material (2 new stroke/glass styles + a metal reuse)", () => {
    const solar = toPicassoBrief(resolveDesignSystem(getArchetype("solarpunk"), { prompt: "an eco greenhouse" }), "a stained-glass leaf panel");
    assert.equal(solar.renderStyle, "leaded-glass-gilt");
    assert.match(solar.brief, /stained-glass/i);
    assert.match(solar.brief, /lead-line/i, "brass lead-line seams");
    const steam = toPicassoBrief(resolveDesignSystem(getArchetype("steampunk"), { prompt: "a brass airship" }), "a pressure gauge");
    assert.equal(steam.renderStyle, "gilded-metallic", "steampunk reuses the brushed-metal material");
    const tech = toPicassoBrief(resolveDesignSystem(getArchetype("technical-blueprint"), { prompt: "a hardware spec" }), "an exploded assembly");
    assert.equal(tech.renderStyle, "technical-linework");
    assert.match(tech.brief, /hairline STROKES only/i, "stroke-only construction");
    assert.match(tech.brief, /NO fills/i, "a blueprint has no fills");
    const line = tech.brief.split("\n").find((l) => l.startsWith("Rendering:"));
    assert.ok(!/#[0-9a-fA-F]{6}/.test(line), "linework names tokens, stays recolorable");
});
test("the material directive references palette NAMES only — no raw hex leaks into the render style", () => {
    const y2k = resolveDesignSystem(getArchetype("y2k-vaporwave"), { prompt: "x" });
    const renderingLine = toPicassoBrief(y2k, "a button").brief.split("\n").find((l) => l.startsWith("Rendering:"));
    assert.ok(!/#[0-9a-fA-F]{6}/.test(renderingLine), "the depth shading names tokens, never inlined hex (stays recolorable)");
});
//# sourceMappingURL=toPicassoBrief.test.js.map