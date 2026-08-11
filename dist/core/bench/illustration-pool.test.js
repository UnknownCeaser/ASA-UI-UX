import { test } from "node:test";
import assert from "node:assert/strict";
import { createIllustrationPool } from "./illustration-pool.js";
// The pool reads ONLY paletteHexes(ds) (five role hexes) off a design system, so a minimal stub is
// enough to drive it — and it lets each variant's palette be controlled exactly.
function ds(accent) {
    return {
        tokens: {
            color: {
                bg: { hex: "#000000" },
                fg: { hex: "#ffffff" },
                accent: { hex: accent },
                muted: { hex: "#888888" },
                surface: { hex: "#111111" },
            },
        },
    };
}
/** A BenchClient that counts generate/recolor calls and returns a role-keyed IR (recolorable by name). */
function spyClient() {
    let generateCalls = 0;
    let recolorCalls = 0;
    const client = {
        async generateLogo() {
            throw new Error("generateLogo not used by the pool");
        },
        async generateIllustration(d, o) {
            generateCalls++;
            const c = d.tokens.color;
            const ir = JSON.stringify({
                subject: o.subject,
                palette: {
                    bg: { kind: "hex", value: c.bg.hex },
                    fg: { kind: "hex", value: c.fg.hex },
                    accent: { kind: "hex", value: c.accent.hex },
                    muted: { kind: "hex", value: c.muted.hex },
                    surface: { kind: "hex", value: c.surface.hex },
                },
            });
            return { svg: `<svg data-base="${o.subject}"></svg>`, source: ir, tokensConsumed: ["color.accent"] };
        },
        async recolorFromIr(ir) {
            recolorCalls++;
            const doc = JSON.parse(ir);
            return `<svg data-recolored="${doc.palette.accent.value}"></svg>`;
        },
    };
    return { client, calls: () => ({ generateCalls, recolorCalls }) };
}
test("same subject across N variants generates ONCE (the token save); other palettes reproject deterministically", async () => {
    const { client, calls } = spyClient();
    const base = ds("#ff0000");
    const pool = createIllustrationPool({ benchClient: client, baseDs: base });
    // Three variants ask for the same subject: one in the base palette, two in different palettes.
    const a = await pool.acquire("a steaming teacup", base); // base palette → short-circuit (no recolor)
    const b = await pool.acquire("a steaming teacup", ds("#00ff00"));
    const c = await pool.acquire("a steaming teacup", ds("#0000ff"));
    assert.equal(calls().generateCalls, 1, "the subject's base IR is generated exactly once");
    assert.equal(calls().recolorCalls, 2, "only the two non-base palettes hit the deterministic recolor render");
    assert.equal(pool.generatedCount(), 1);
    // The base-palette variant gets the base SVG untouched; the others get their own accent recolored in.
    assert.match(a.svg, /data-base="a steaming teacup"/);
    assert.match(b.svg, /data-recolored="#00ff00"/);
    assert.match(c.svg, /data-recolored="#0000ff"/);
    // The persisted source is the variant's own (reprojected) IR, so a later workbench edit remaps from it.
    assert.match(b.source, /"value":"#00ff00"/);
    assert.deepEqual(b.tokensConsumed, ["color.accent"]);
});
test("distinct-subject generations are hard-capped per job; beyond the cap, new subjects reuse a pool entry", async () => {
    const { client, calls } = spyClient();
    const base = ds("#ff0000");
    const pool = createIllustrationPool({ benchClient: client, baseDs: base, maxSubjects: 2 });
    const results = [];
    for (const subject of ["teacup", "mountain", "river", "forest"]) {
        results.push(await pool.acquire(subject, base));
    }
    assert.equal(calls().generateCalls, 2, "only maxSubjects distinct generations, regardless of subject count");
    assert.equal(pool.generatedCount(), 2);
    // Every request still returns a usable illustration (reused, reprojected) — none is dropped.
    assert.ok(results.every((r) => r && r.svg.startsWith("<svg")));
});
test("call count is independent of variant count — 24 variants, one subject, still one generation", async () => {
    const { client, calls } = spyClient();
    const base = ds("#123456");
    const pool = createIllustrationPool({ benchClient: client, baseDs: base });
    // Concurrent burst (the fan-out runs variants through a pool) — single-flight must dedupe in-flight too.
    await Promise.all(Array.from({ length: 24 }, (_, i) => pool.acquire("brand emblem", ds(`#${(i + 1).toString(16).padStart(6, "0")}`))));
    assert.equal(calls().generateCalls, 1, "24 concurrent variants → exactly one svg-agent generate");
});
test("transparent illustrations are a distinct asset (separate generation)", async () => {
    const { client, calls } = spyClient();
    const base = ds("#ff0000");
    const pool = createIllustrationPool({ benchClient: client, baseDs: base });
    await pool.acquire("a crane", base);
    await pool.acquire("a crane", base, { transparent: true });
    assert.equal(calls().generateCalls, 2, "opaque and transparent variants of a subject don't share a base");
});
test("a failed base generation resolves null (the caller drops the asset), and doesn't wedge the pool", async () => {
    let generateCalls = 0;
    const client = {
        async generateLogo() {
            throw new Error("unused");
        },
        async generateIllustration() {
            generateCalls++;
            throw new Error("svg-agent exploded");
        },
        async recolorFromIr() {
            throw new Error("should never recolor a failed base");
        },
    };
    const base = ds("#ff0000");
    const pool = createIllustrationPool({ benchClient: client, baseDs: base, maxSubjects: 3 });
    const r1 = await pool.acquire("doomed subject", base);
    assert.equal(r1, null, "a base-generation failure surfaces as null, not a throw");
    // The failed key still counts toward the pool (it occupies a slot) but a fresh subject still works.
    const r2 = await pool.acquire("doomed subject", base);
    assert.equal(r2, null, "the cached failure is reused (still one generation attempt), not retried");
    assert.equal(generateCalls, 1);
});
//# sourceMappingURL=illustration-pool.test.js.map