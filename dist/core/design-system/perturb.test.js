import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCHETYPES } from "../archetypes/index.js";
import { resolveDesignSystem } from "./resolve.js";
import { perturbTokens } from "./perturb.js";
import { FONT_SIBLINGS, STANCE_CATEGORY } from "./font-vocab.js";
const A = ARCHETYPES[0];
const resolve = (variantSeed) => resolveDesignSystem(A, variantSeed === undefined ? { id: "x", prompt: "p" } : { id: "x", prompt: "p", variantSeed });
/** HSL lightness of a #rrggbb colour (0..1). */
function lightness(hex) {
    const int = parseInt(hex.slice(1), 16);
    const r = ((int >> 16) & 255) / 255;
    const g = ((int >> 8) & 255) / 255;
    const b = (int & 255) / 255;
    return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
}
test("seed 0 and undefined are the IDENTITY — byte-identical to the base", () => {
    assert.deepEqual(resolve(0), resolve(), "explicit seed 0 == no seed");
});
test("a seed is reproducible — same (archetype, seed) → same tokens", () => {
    assert.deepEqual(resolve(7).tokens, resolve(7).tokens);
    assert.deepEqual(resolve(42).tokens, resolve(42).tokens);
});
test("a seed ≥ 1 actually diverges from the base", () => {
    assert.notDeepEqual(resolve(3).tokens, resolve(0).tokens);
});
test("the accent visibly varies across seeds (breadth)", () => {
    const accents = new Set([1, 2, 3, 4, 5].map((s) => resolve(s).tokens.color.accent.hex));
    assert.ok(accents.size >= 3, `expected varied accents, got ${[...accents].join(",")}`);
});
test("canvas identity is preserved — bg lightness barely moves (dark stays dark)", () => {
    for (const a of ARCHETYPES) {
        const baseL = lightness(resolveDesignSystem(a, {}).tokens.color.bg.hex);
        for (const s of [1, 2, 3, 4, 5, 6]) {
            const l = lightness(resolveDesignSystem(a, { variantSeed: s }).tokens.color.bg.hex);
            assert.ok(Math.abs(l - baseL) < 0.07, `${a.id} seed ${s}: bg lightness drifted ${Math.abs(l - baseL).toFixed(3)}`);
        }
    }
});
test("sharp archetypes stay sharp — radius 0 is never rounded by perturbation", () => {
    let checked = 0;
    for (const a of ARCHETYPES) {
        const base = resolveDesignSystem(a, {});
        if (base.tokens.radius.sm.value !== 0)
            continue;
        checked++;
        for (const s of [1, 2, 3]) {
            const r = resolveDesignSystem(a, { variantSeed: s }).tokens.radius;
            assert.equal(r.sm.value, 0);
            assert.equal(r.md.value, 0);
            assert.equal(r.lg.value, 0);
        }
    }
    assert.ok(checked > 0, "expected at least one sharp archetype to exercise this invariant");
});
test("grid columns + maxWidth are structural and stay fixed under perturbation", () => {
    const b = resolve(0).tokens.grid;
    const k = resolve(9).tokens.grid;
    assert.equal(k.columns.value, b.columns.value);
    assert.equal(k.maxWidth.value, b.maxWidth.value);
});
test("display-face swaps stay within the stance's sibling pool (Phase 1d, loadable fonts)", () => {
    for (const a of ARCHETYPES) {
        const pool = FONT_SIBLINGS[STANCE_CATEGORY[a.typographyStance]];
        const baseHead = resolveDesignSystem(a, {}).tokens.typography.displayFamily.family[0];
        for (const s of [1, 2, 3, 4, 5, 6]) {
            const head = resolveDesignSystem(a, { variantSeed: s }).tokens.typography.displayFamily.family[0];
            assert.ok(head === baseHead || pool.includes(head), `${a.id} seed ${s}: display head '${head}' off-voice`);
        }
    }
});
test("the display face actually varies across seeds (typographic divergence is active)", () => {
    const a = ARCHETYPES.find((x) => FONT_SIBLINGS[STANCE_CATEGORY[x.typographyStance]].length >= 4) ?? ARCHETYPES[0];
    const heads = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((s) => resolveDesignSystem(a, { variantSeed: s }).tokens.typography.displayFamily.family[0]));
    assert.ok(heads.size >= 2, `expected the display face to vary, saw ${[...heads].join(", ")}`);
});
test("a style-seed palette pins the base colours (Phase 6); unseeded roles keep the archetype's", () => {
    const seed = { bg: "#101010", accent: "#00ffaa" };
    const seeded = resolveDesignSystem(A, { id: "x", prompt: "p", palette: seed });
    assert.equal(seeded.tokens.color.bg.hex, "#101010", "seed bg pinned exactly at seed 0");
    assert.equal(seeded.tokens.color.accent.hex, "#00ffaa", "seed accent pinned exactly at seed 0");
    const base = resolveDesignSystem(A, { id: "x", prompt: "p" });
    assert.equal(seeded.tokens.color.fg.hex, base.tokens.color.fg.hex, "unseeded role keeps the archetype palette");
});
test("a provided palette ships EXACT under ANY divergence seed (pinned post-perturb — the variety-era contract)", () => {
    // The per-run variety offset means perturb fires on every default run; a user-pinned reference or
    // an authored (WCAG-gated) palette must still appear byte-exact in what ships — perturbation may
    // only vary type/layout/faces and the roles the palette did NOT provide.
    const seed = { bg: "#101010", fg: "#f2ede4", accent: "#00ffaa" };
    for (const s of [1, 7, 12345, 987654321]) {
        const ds = resolveDesignSystem(A, { id: "x", prompt: "p", palette: seed, variantSeed: s });
        assert.equal(ds.tokens.color.bg.hex, "#101010", `bg pinned at seed ${s}`);
        assert.equal(ds.tokens.color.fg.hex, "#f2ede4", `fg pinned at seed ${s}`);
        assert.equal(ds.tokens.color.accent.hex, "#00ffaa", `accent pinned at seed ${s}`);
    }
    // ...and the divergence still does its job on the axes the palette left alone.
    const r1 = resolveDesignSystem(A, { id: "x", prompt: "p", palette: seed, variantSeed: 1 });
    const r2 = resolveDesignSystem(A, { id: "x", prompt: "p", palette: seed, variantSeed: 7 });
    assert.notDeepEqual(r1.tokens.radius, r2.tokens.radius, "layout density still diverges across seeds");
});
test("perturbTokens is pure — it does not mutate its input", () => {
    const ds = resolve(0);
    const snapshot = JSON.parse(JSON.stringify(ds.tokens));
    perturbTokens(ds.tokens, 5);
    assert.deepEqual(ds.tokens, snapshot);
});
//# sourceMappingURL=perturb.test.js.map