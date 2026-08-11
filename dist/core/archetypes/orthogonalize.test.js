import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype, identityOf, playbookOf, resolvePlaybook, PLAYBOOK_BY_PRODUCT } from "./index.js";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { assembleArchetypeUserPrompt } from "../generation/prompt-assembler.js";
const swiss = getArchetype("swiss-modernist"); // no requiredAssets
const fantasy = getArchetype("fantasy-mythic"); // requiredAssets: ["cinemagraph"]
test("identityOf projects only the aesthetic axis (no product/tech fields)", () => {
    const id = identityOf(swiss);
    assert.equal(id.colorMood, swiss.colorMood);
    assert.equal(id.typographyStance, swiss.typographyStance);
    assert.equal(id.layoutStance, swiss.layoutStance);
    assert.ok(!("primitives" in id), "identity carries no primitives");
    assert.ok(!("requiredAssets" in id), "identity carries no assets");
});
test("playbookOf projects only the product axis (no aesthetic fields)", () => {
    const pb = playbookOf(fantasy);
    assert.deepEqual(pb.requiredAssets, ["cinemagraph"], "carries the identity's implied assets");
    assert.equal(pb.primitiveRequired, fantasy.primitiveRequired);
    assert.ok(!("colorMood" in pb), "playbook carries no aesthetic");
});
test("resolveDesignSystem is unchanged by the Identity narrowing (deterministic on the aesthetic triple)", () => {
    // Passing the full archetype vs its projected Identity must yield byte-identical tokens.
    const a = resolveDesignSystem(swiss, { id: "x", prompt: "a portfolio" });
    const b = resolveDesignSystem(identityOf(swiss), { id: "x", prompt: "a portfolio" });
    assert.deepEqual(a.tokens, b.tokens, "identity narrowing preserves determinism");
    assert.deepEqual(a.meta, b.meta);
});
test("resolvePlaybook without a product-type is byte-identical to the archetype's bundled playbook", () => {
    assert.deepEqual(resolvePlaybook(fantasy, undefined), playbookOf(fantasy));
    assert.deepEqual(resolvePlaybook(swiss), playbookOf(swiss));
});
test("resolvePlaybook overlays a product-type's workflow + primitive, keeping the identity's assets", () => {
    const pb = resolvePlaybook(fantasy, "Dashboard/Analytics");
    assert.deepEqual(pb.workflow, PLAYBOOK_BY_PRODUCT["Dashboard/Analytics"].workflow, "product workflow applied");
    assert.deepEqual(pb.primitives, ["canvas"], "product primitive applied");
    assert.equal(pb.productType, "Dashboard/Analytics");
    assert.deepEqual(pb.requiredAssets, ["cinemagraph"], "identity's implied assets preserved (not steamrolled)");
});
test("an unknown product-type falls back to the bundled playbook (no crash, no overlay)", () => {
    assert.deepEqual(resolvePlaybook(swiss, "Nonexistent Product"), playbookOf(swiss));
});
test("the product workflow surfaces in the composer user prompt as a starting structure", () => {
    // Overlay a landing-page playbook onto the swiss identity → the flow appears; the aesthetic name still leads.
    const effective = { ...swiss, ...resolvePlaybook(swiss, "Landing Page") };
    const withFlow = assembleArchetypeUserPrompt("a startup site", effective);
    assert.match(withFlow, /Suggested section flow/, "workflow hint present when a playbook supplies one");
    assert.match(withFlow, /hero → value-props/, "the landing-page section order is offered");
    // Same identity, no playbook overlay → no flow line (byte-identical prompt shape).
    const noFlow = assembleArchetypeUserPrompt("a startup site", swiss);
    assert.ok(!noFlow.includes("Suggested section flow"), "no flow line without a product playbook");
});
//# sourceMappingURL=orthogonalize.test.js.map