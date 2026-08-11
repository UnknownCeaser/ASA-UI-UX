import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUT_BY_STANCE, resolveLayoutStructure } from "./tables.js";
import { resolveDesignSystem } from "./resolve.js";
import { toDtcg, fromDtcg } from "./dtcg.js";
import { ARCHETYPES } from "../archetypes/index.js";
import { validateTake } from "../generation/identity-author.js";
import { pickTemplate } from "../templates/registry.js";
const STANCES = Object.keys(LAYOUT_BY_STANCE);
const NAV = ["rail", "topbar", "spine", "centered", "none"];
const TOPO = ["single-column", "split", "triptych", "master-detail", "modular-grid", "canvas"];
const DENS = ["airy", "balanced", "dense"];
// ─── Coverage: every stance is a real, well-formed grammar ──────────────────────
test("coverage: every layout stance resolves a complete, enum-valid structure with ≥2 variants", () => {
    for (const stance of STANCES) {
        const base = LAYOUT_BY_STANCE[stance];
        assert.ok(base.variants.length >= 2, `${stance} has ≥2 variants`);
        assert.ok(NAV.includes(base.navModel), `${stance} navModel in vocab`);
        assert.ok(TOPO.includes(base.paneTopology), `${stance} paneTopology in vocab`);
        assert.ok(DENS.includes(base.density), `${stance} density in vocab`);
        assert.ok(base.sectionOrder.length >= 3, `${stance} has a real section spine`);
        assert.ok(base.signatureLayout.length > 20, `${stance} has a concrete signature`);
        // variant ids are unique + kebab
        const ids = base.variants.map((v) => v.id);
        assert.equal(new Set(ids).size, ids.length, `${stance} variant ids unique`);
        for (const v of base.variants) {
            if (v.navModel)
                assert.ok(NAV.includes(v.navModel), `${stance}/${v.id} navModel in vocab`);
            if (v.paneTopology)
                assert.ok(TOPO.includes(v.paneTopology), `${stance}/${v.id} paneTopology in vocab`);
            if (v.density)
                assert.ok(DENS.includes(v.density), `${stance}/${v.id} density in vocab`);
        }
    }
});
test("variants[0] is canonical — it never overrides the stance base (index 0 == the base skeleton)", () => {
    for (const stance of STANCES) {
        const base = LAYOUT_BY_STANCE[stance];
        const v0 = base.variants[0];
        assert.equal(v0.navModel ?? base.navModel, base.navModel, `${stance} v0 nav`);
        assert.equal(v0.paneTopology ?? base.paneTopology, base.paneTopology, `${stance} v0 topo`);
        assert.equal(v0.density ?? base.density, base.density, `${stance} v0 density`);
        const r = resolveLayoutStructure(stance, 0);
        assert.equal(r.navModel, base.navModel);
        assert.equal(r.paneTopology, base.paneTopology);
        assert.equal(r.density, base.density);
        assert.equal(r.variantId, v0.id);
    }
});
// ─── resolveLayoutStructure: deterministic, wraps, applies overrides ─────────────
test("resolveLayoutStructure: variant index selects + wraps deterministically", () => {
    for (const stance of STANCES) {
        const n = LAYOUT_BY_STANCE[stance].variants.length;
        const a = resolveLayoutStructure(stance, 1);
        assert.equal(resolveLayoutStructure(stance, 1).variantId, a.variantId, "deterministic");
        assert.equal(resolveLayoutStructure(stance, n).variantId, resolveLayoutStructure(stance, 0).variantId, `${stance} wraps modulo variants`);
        // a negative index still lands in range
        assert.ok(LAYOUT_BY_STANCE[stance].variants.some((v) => v.id === resolveLayoutStructure(stance, -1).variantId));
    }
});
test("resolveLayoutStructure: a variant's overrides win over the base", () => {
    // find a stance whose variant[1] overrides at least one axis (they all do by construction)
    const stance = STANCES.find((s) => {
        const v = LAYOUT_BY_STANCE[s].variants[1];
        return v && (v.navModel || v.paneTopology || v.density);
    });
    const v1 = LAYOUT_BY_STANCE[stance].variants[1];
    const r = resolveLayoutStructure(stance, 1);
    if (v1.navModel)
        assert.equal(r.navModel, v1.navModel);
    if (v1.paneTopology)
        assert.equal(r.paneTopology, v1.paneTopology);
    if (v1.density)
        assert.equal(r.density, v1.density);
});
// ─── resolve: ds.layout present; token bytes UNCHANGED across layout variants ────
test("resolveDesignSystem populates ds.layout; layoutVariant changes the skeleton but NOT the tokens", () => {
    const arch = ARCHETYPES[0];
    const a = resolveDesignSystem(arch, { layoutVariant: 0 });
    const b = resolveDesignSystem(arch, { layoutVariant: 1 });
    assert.ok(a.layout, "ds.layout resolved");
    assert.equal(a.layout.stance, arch.layoutStance);
    // skeleton differs
    assert.notEqual(a.layout.variantId, b.layout.variantId, "different variant ⇒ different skeleton");
    // but the token tree is byte-identical (layout is a sibling, never a token; grid stays frozen)
    assert.equal(JSON.stringify(a.tokens), JSON.stringify(b.tokens), "token bytes unchanged across layout variants");
});
test("legacy behavior: no layoutVariant → canonical variant 0", () => {
    const arch = ARCHETYPES[0];
    const ds = resolveDesignSystem(arch);
    assert.equal(ds.layout.variantId, LAYOUT_BY_STANCE[arch.layoutStance].variants[0].id);
});
// ─── DTCG round-trip preserves the layout sibling ───────────────────────────────
test("DTCG round-trip preserves ds.layout in $extensions", () => {
    const ds = resolveDesignSystem(ARCHETYPES[3], { layoutVariant: 2 });
    const back = fromDtcg(toDtcg(ds));
    assert.deepEqual(back.layout, ds.layout, "layout survives toDtcg → fromDtcg");
});
// ─── Identity author: validateTake resolves an authored variant pick to its index ─
test("validateTake: a valid layout variant id → its index; garbage is dropped", () => {
    const identity = ARCHETYPES[0];
    const variants = LAYOUT_BY_STANCE[identity.layoutStance].variants;
    const pickId = variants[2].id;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ok = validateTake({ techniques: ["a", "b"], layout: { variant: pickId } }, identity);
    assert.equal(ok?.layoutVariant, 2, "authored id resolved to its index");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bad = validateTake({ techniques: ["a", "b"], layout: { variant: "not-a-real-variant" } }, identity);
    assert.equal(bad?.layoutVariant, undefined, "garbage variant dropped");
});
// ─── pickTemplate: density biases the deterministic pick ────────────────────────
function struct(density) {
    return {
        stance: "swiss-grid",
        navModel: "topbar",
        paneTopology: "modular-grid",
        density,
        sectionOrder: ["a", "b", "c"],
        ctaPlacement: "x",
        signatureLayout: "y",
    };
}
test("pickTemplate: density biases the pick (airy=+0, balanced=+1, dense=+2) deterministically", () => {
    for (const stance of STANCES) {
        // airy = no shift
        assert.equal(pickTemplate(stance, 0, struct("airy")).id, pickTemplate(stance, 0).id, `${stance} airy unbiased`);
        // balanced = +1, dense = +2 (equivalent to bumping the variant index)
        assert.equal(pickTemplate(stance, 0, struct("balanced")).id, pickTemplate(stance, 1).id, `${stance} balanced +1`);
        assert.equal(pickTemplate(stance, 0, struct("dense")).id, pickTemplate(stance, 2).id, `${stance} dense +2`);
    }
});
test("pickTemplate: no structure = unbiased (back-compat)", () => {
    for (const stance of STANCES) {
        assert.equal(pickTemplate(stance, 0).id, pickTemplate(stance, 0, undefined).id);
    }
});
//# sourceMappingURL=layout-grammar.test.js.map