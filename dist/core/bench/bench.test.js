import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { SANJI_LOGO_TOKENS, toSanjiBrief } from "../design-system/projections/toSanjiBrief.js";
import { createInProcessBenchClient } from "./inprocess.js";
const __dirname = dirname(fileURLToPath(import.meta.url));
const SVG_AGENT_DIR = process.env.SVG_AGENT_DIR ?? resolve(__dirname, "../../../../../svg-agent");
test("toSanjiBrief projects the design system's real palette + type, by name, with tokensConsumed", () => {
    const ds = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "v", prompt: "a calm tea brand" });
    const { brief, tokensConsumed } = toSanjiBrief(ds);
    // Every palette colour reaches the brief, keyed by its semantic NAME (so the IR references by name →
    // deterministic recolor) AND with the real resolved hex.
    for (const [name, tok] of [
        ["bg", ds.tokens.color.bg],
        ["fg", ds.tokens.color.fg],
        ["accent", ds.tokens.color.accent],
        ["muted", ds.tokens.color.muted],
        ["surface", ds.tokens.color.surface],
    ]) {
        assert.ok(brief.includes(`${name}=${tok.hex}`), `brief should carry ${name}=${tok.hex}`);
    }
    assert.ok(brief.includes(ds.tokens.typography.displayFamily.family[0]), "display family present");
    assert.ok(brief.includes(ds.tokens.typography.bodyFamily.family[0]), "body family present");
    assert.ok(/by name/i.test(brief), "instructs reference-by-name (recolor mitigation)");
    assert.deepEqual(tokensConsumed, [...SANJI_LOGO_TOKENS]);
});
test("a different vibe yields a different brief (the brief tracks the identity)", () => {
    const a = toSanjiBrief(resolveDesignSystem(getArchetype("terminal-interactive"), { id: "a", prompt: "x" })).brief;
    const b = toSanjiBrief(resolveDesignSystem(getArchetype("y2k-vaporwave"), { id: "b", prompt: "x" })).brief;
    assert.notEqual(a, b);
});
// Integration: the CLI-subprocess transport (deterministic `render`, no API key). Skips where the
// sibling svg-agent repo isn't checked out so ASA's suite stays self-contained.
test("recolorFromIr recompiles a Sanji IR to SVG via the svg-agent CLI (no key)", async (t) => {
    const cli = join(SVG_AGENT_DIR, "cli.ts");
    const fixture = join(SVG_AGENT_DIR, "dist-verify", "ir.json");
    if (!existsSync(cli) || !existsSync(fixture)) {
        t.skip(`svg-agent not present at ${SVG_AGENT_DIR} — skipping transport smoke test`);
        return;
    }
    const irJson = readFileSync(fixture, "utf8");
    const client = createInProcessBenchClient({ svgAgentDir: SVG_AGENT_DIR });
    const svg = await client.recolorFromIr(irJson);
    assert.ok(svg.includes("<svg"), "render output should be SVG markup");
    assert.ok(!svg.includes("NaN"), "no NaN in rendered SVG");
});
//# sourceMappingURL=bench.test.js.map