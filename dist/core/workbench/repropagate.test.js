import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem, toCssVars } from "../design-system/index.js";
import { WorkbenchSessionManager } from "./session.js";
import { createMemoryWorkbenchStore } from "./memory-store.js";
import { createInProcessBenchClient } from "../bench/inprocess.js";
import { rethemePageHtml, remapSanjiPalette, applyTokenEdit, styleDrop, buildTokenEditFromDs, RepropagateError, } from "./repropagate.js";
const __dirname = dirname(fileURLToPath(import.meta.url));
const SVG_AGENT_DIR = process.env.SVG_AGENT_DIR ?? resolve(__dirname, "../../../../../svg-agent");
function ds(archetypeId) {
    return resolveDesignSystem(getArchetype(archetypeId), { id: "v", prompt: "a calm tea brand" });
}
function pageHtml(d) {
    return `<!DOCTYPE html><html><head><style>\n${toCssVars(d, { selector: ":root" }).trim()}\n</style></head><body><h1 style="color:var(--asa-color-accent)">Hi</h1></body></html>`;
}
// ─── Tier 1: page re-theme (pure) ──────────────────────────────────────────────
test("rethemePageHtml swaps the :root token block to the new palette (page re-themes for free)", () => {
    const a = ds("editorial-kinetic");
    const b = ds("y2k-vaporwave");
    assert.notEqual(a.tokens.color.accent.hex, b.tokens.color.accent.hex, "fixtures must differ to be meaningful");
    const before = pageHtml(a);
    const after = rethemePageHtml(before, b);
    assert.ok(after.includes(b.tokens.color.accent.hex), "new accent present");
    assert.ok(!after.includes(a.tokens.color.accent.hex), "old accent gone");
    assert.ok(after.includes('color:var(--asa-color-accent)'), "page body (which reads the var) is untouched");
});
test("rethemePageHtml injects a token block when a legacy page has none", () => {
    const a = ds("editorial-kinetic");
    const out = rethemePageHtml("<!DOCTYPE html><html><head></head><body>x</body></html>", a);
    assert.ok(out.includes("--asa-color-bg"), "tokens injected so var(--asa-*) resolves");
});
// ─── Tier 2: deterministic palette remap (pure) ────────────────────────────────
test("remapSanjiPalette matches by semantic key OR by colour-description hex", () => {
    const ir = JSON.stringify({
        size: 512,
        palette: { accent: { kind: "hex", value: "#111111" }, copper: { kind: "hex", value: "#b5723a" } },
        root: { kind: "group", id: "r", children: [] },
    });
    // by key
    const byKey = remapSanjiPalette(ir, [{ key: "accent", oldHex: "#999999", newHex: "#00ff00" }]);
    assert.ok(byKey && JSON.parse(byKey).palette.accent.value === "#00ff00", "matched the 'accent' key");
    // by hex (Sanji named it 'copper', not 'accent')
    const byHex = remapSanjiPalette(ir, [{ key: "accent", oldHex: "#b5723a", newHex: "#00ff00" }]);
    assert.ok(byHex && JSON.parse(byHex).palette.copper.value === "#00ff00", "matched 'copper' by its hex");
});
test("remapSanjiPalette returns null when there's no palette or nothing matches", () => {
    assert.equal(remapSanjiPalette('{"size":512,"root":{}}', [{ key: "bg", oldHex: "#fff", newHex: "#000" }]), null);
    const ir = '{"palette":{"x":{"kind":"hex","value":"#abcdef"}}}';
    assert.equal(remapSanjiPalette(ir, [{ key: "bg", oldHex: "#000000", newHex: "#ffffff" }]), null);
    assert.equal(remapSanjiPalette("not json", [{ key: "bg", oldHex: "#000", newHex: "#fff" }]), null);
});
// ─── Tier 2: live deterministic recolor via the svg-agent CLI (no API key) ─────
test("remap + recolorFromIr produces a different (recolored) SVG from a real Sanji IR — no key", async (t) => {
    const cli = join(SVG_AGENT_DIR, "cli.ts");
    const fixture = join(SVG_AGENT_DIR, "dist-verify", "ir.json");
    if (!existsSync(cli) || !existsSync(fixture)) {
        t.skip(`svg-agent not present at ${SVG_AGENT_DIR} — skipping live recolor`);
        return;
    }
    const irJson = readFileSync(fixture, "utf8");
    const palette = JSON.parse(irJson).palette;
    const firstHex = Object.values(palette).find((c) => c.kind === "hex")?.value;
    assert.ok(firstHex, "fixture must have a hex palette entry");
    // Recolor that palette colour to a vivid green by matching its hex.
    const remapped = remapSanjiPalette(irJson, [{ key: "accent", oldHex: firstHex.toLowerCase(), newHex: "#00ff00" }]);
    assert.ok(remapped, "a real Sanji palette entry should be remappable");
    const client = createInProcessBenchClient({ svgAgentDir: SVG_AGENT_DIR });
    const [original, recolored] = await Promise.all([
        client.recolorFromIr(irJson),
        client.recolorFromIr(remapped),
    ]);
    assert.ok(original.includes("<svg") && recolored.includes("<svg"), "both render to SVG");
    assert.notEqual(recolored, original, "recolor must change the rendered output (deterministically)");
});
// ─── Orchestration ─────────────────────────────────────────────────────────────
async function systemWithPageAndLogo() {
    const mgr = new WorkbenchSessionManager(createMemoryWorkbenchStore());
    const d = ds("editorial-kinetic");
    const sys = await mgr.commit({
        vibeId: "vibe-1",
        prompt: "a calm tea brand",
        archetypeId: "editorial-kinetic",
        ds: d,
        seedHtml: pageHtml(d),
    });
    // A logo whose palette uses the SAME hexes the design system briefed (so by-hex remap matches).
    const logoIr = JSON.stringify({
        size: 512,
        palette: {
            bg: { kind: "hex", value: d.tokens.color.bg.hex },
            accent: { kind: "hex", value: d.tokens.color.accent.hex },
        },
        root: { kind: "group", id: "r", children: [] },
    });
    await mgr.markAsset(sys.id, {
        slot: "logo",
        tool: "sanji",
        status: "ready",
        source: logoIr,
        renderedPath: `/vibes/${sys.id}/logo.svg`,
        tokensConsumed: ["color.bg", "color.accent"],
    });
    return { mgr, sys };
}
test("applyTokenEdit re-themes every page AND deterministically recolors the logo", async () => {
    const { mgr, sys } = await systemWithPageAndLogo();
    let recolorCalls = 0;
    const result = await applyTokenEdit(sys.id, { color: { accent: "#00ff00" } }, {
        sessions: mgr,
        recolorFromIr: async (ir) => {
            recolorCalls++;
            assert.ok(ir.includes("#00ff00"), "recolor receives the remapped IR");
            return "<svg>recolored</svg>";
        },
        writeAssetSidecar: async (id, slot) => `/vibes/${id}/${slot}.svg?v=2`,
    });
    assert.equal(result.pagesRethemed, 1);
    assert.deepEqual(result.assetsRecolored, ["logo"]);
    assert.deepEqual(result.assetsNeedingRegen, []);
    assert.equal(recolorCalls, 1);
    // Token edited, page re-themed, logo source recolored — all reflected in the system.
    const got = await mgr.get(sys.id);
    assert.equal(got.ds.tokens.color.accent.hex, "#00ff00", "token persisted");
    assert.ok(got.pages[0].html.includes("#00ff00"), "page re-themed");
    const logo = got.assets.find((a) => a.slot === "logo");
    assert.ok(logo.source.includes("#00ff00"), "logo source recolored");
    assert.equal(logo.renderedPath, `/vibes/${sys.id}/logo.svg?v=2`, "sidecar repointed (cache-busted)");
    assert.ok(got.ds.assets.logo.source.includes("#00ff00"), "recolored source folded into the ds");
});
test("applyTokenEdit recolors a Picasso illustration too (sanji + picasso both deterministic)", async () => {
    const mgr = new WorkbenchSessionManager(createMemoryWorkbenchStore());
    const d = ds("editorial-kinetic");
    const sys = await mgr.commit({
        vibeId: "v",
        prompt: "x",
        archetypeId: "editorial-kinetic",
        ds: d,
        seedHtml: pageHtml(d),
    });
    const illoIr = JSON.stringify({
        size: 512,
        palette: { accent: { kind: "hex", value: d.tokens.color.accent.hex } },
        root: { kind: "group", id: "r", children: [] },
    });
    await mgr.markAsset(sys.id, {
        slot: "illustration:teacup",
        tool: "picasso",
        status: "ready",
        source: illoIr,
        renderedPath: `/vibes/${sys.id}/illustration-teacup.svg`,
        tokensConsumed: ["color.accent"],
    });
    const result = await applyTokenEdit(sys.id, { color: { accent: "#00ff00" } }, {
        sessions: mgr,
        recolorFromIr: async (ir) => {
            assert.ok(ir.includes("#00ff00"), "picasso IR recolored");
            return "<svg/>";
        },
        writeAssetSidecar: async (id, slot) => `/vibes/${id}/${slot}.svg?v=9`,
    });
    assert.deepEqual(result.assetsRecolored, ["illustration:teacup"]);
});
test("applyTokenEdit never clobbers a forked (sourceless) asset", async () => {
    const { mgr, sys } = await systemWithPageAndLogo();
    // Fork the logo: a manual override drops the regenerable source.
    await mgr.markAsset(sys.id, { slot: "logo", tool: "sanji", status: "ready", renderedPath: `/vibes/${sys.id}/logo.svg` });
    const result = await applyTokenEdit(sys.id, { color: { accent: "#00ff00" } }, {
        sessions: mgr,
        recolorFromIr: async () => assert.fail("must not recolor a forked asset"),
        writeAssetSidecar: async () => assert.fail("must not write a forked asset"),
    });
    assert.deepEqual(result.assetsRecolored, []);
    assert.deepEqual(result.assetsNeedingRegen, []);
    assert.equal(result.pagesRethemed, 1, "pages still re-theme");
});
// ─── Phase 2: structural edits + Style-Dropper ─────────────────────────────────
test("a structural (typography/space) edit re-themes pages and flags vector assets for regen", async () => {
    const { mgr, sys } = await systemWithPageAndLogo();
    const result = await applyTokenEdit(sys.id, {
        typography: { weightBold: { kind: "fontWeight", weight: 900 } },
        space: { lg: { kind: "dimension", value: 48, unit: "px" } },
    }, {
        sessions: mgr,
        recolorFromIr: async () => assert.fail("a structural change must NOT recolor"),
        writeAssetSidecar: async () => assert.fail("a structural change must NOT rewrite a sidecar"),
    });
    assert.deepEqual(result.assetsRecolored, []);
    assert.deepEqual(result.assetsNeedingRegen, ["logo"], "typography change → sanji logo needs regen");
    assert.equal(result.pagesRethemed, 1, "pages still re-theme (var(--asa-*) picks up the new tokens)");
    const got = await mgr.get(sys.id);
    assert.equal(got.ds.tokens.typography.weightBold.weight, 900, "typography token persisted");
    assert.equal(got.ds.tokens.space.lg.value, 48, "space token persisted");
});
test("styleDrop (colour-only) transfers the palette and recolors the logo deterministically", async () => {
    const { mgr, sys } = await systemWithPageAndLogo();
    const source = ds("y2k-vaporwave");
    assert.notEqual(source.tokens.color.accent.hex, sys.ds.tokens.color.accent.hex);
    const result = await styleDrop(sys.id, source, {
        sessions: mgr,
        recolorFromIr: async (ir) => {
            assert.ok(ir.includes(source.tokens.color.accent.hex.toLowerCase()), "logo recolored to the source accent");
            return "<svg>recolored</svg>";
        },
        writeAssetSidecar: async (id, slot) => `/vibes/${id}/${slot}.svg?v=2`,
    }, ["color"]);
    assert.deepEqual(result.assetsRecolored, ["logo"]);
    const got = await mgr.get(sys.id);
    assert.equal(got.ds.tokens.color.accent.hex, source.tokens.color.accent.hex.toLowerCase(), "palette transferred");
    assert.deepEqual(got.ds.tokens.typography.displayFamily, sys.ds.tokens.typography.displayFamily, "type untouched on a colour-only drop");
});
test("styleDrop (full identity) transfers every token group and flags type-bearing assets for regen", async () => {
    const { mgr, sys } = await systemWithPageAndLogo();
    const source = ds("y2k-vaporwave");
    const result = await styleDrop(sys.id, source, {
        sessions: mgr,
        recolorFromIr: async () => assert.fail("a full drop changes type → regen, not recolor"),
        writeAssetSidecar: async () => assert.fail("no sidecar rewrite on a regen"),
    });
    assert.deepEqual(result.assetsNeedingRegen, ["logo"]);
    assert.deepEqual(result.assetsRecolored, []);
    const got = await mgr.get(sys.id);
    assert.equal(got.ds.tokens.color.accent.hex, source.tokens.color.accent.hex.toLowerCase());
    assert.deepEqual(got.ds.tokens.radius, source.tokens.radius, "radius group transferred");
    assert.deepEqual(got.ds.tokens.grid, source.tokens.grid, "grid group transferred");
    assert.deepEqual(got.ds.tokens.typography.displayFamily, source.tokens.typography.displayFamily, "display face transferred");
});
test("buildTokenEditFromDs restricts to the requested groups", () => {
    const source = ds("y2k-vaporwave");
    const edit = buildTokenEditFromDs(source, ["color", "radius"]);
    assert.ok(edit.color && edit.radius, "requested groups present");
    assert.equal(edit.typography, undefined, "unrequested groups absent");
    assert.equal(edit.color.accent, source.tokens.color.accent.hex);
});
test("applyTokenEdit rejects an empty edit and a bad hex", async () => {
    const { mgr, sys } = await systemWithPageAndLogo();
    const deps = {
        sessions: mgr,
        recolorFromIr: async () => "<svg/>",
        writeAssetSidecar: async () => "/x.svg",
    };
    await assert.rejects(() => applyTokenEdit(sys.id, {}, deps), (e) => e instanceof RepropagateError);
    await assert.rejects(() => applyTokenEdit(sys.id, { color: { accent: "red" } }, deps), (e) => e instanceof RepropagateError && /invalid hex/.test(e.message));
});
//# sourceMappingURL=repropagate.test.js.map