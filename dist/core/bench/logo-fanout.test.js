import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { buildPaletteEdits, paletteHexes, placeholderLogoSvg, recolorLogoIr } from "./logo-fanout.js";
const base = { bg: "#ffffff", fg: "#000000", accent: "#ff0000", muted: "#888888", surface: "#eeeeee" };
const target = { bg: "#101010", fg: "#fafafa", accent: "#00ffaa", muted: "#445566", surface: "#202020" };
test("buildPaletteEdits maps each role base→target (lowercased)", () => {
    const edits = buildPaletteEdits(base, { ...target, accent: "#00FFAA" });
    assert.equal(edits.length, 5);
    const accent = edits.find((e) => e.key === "accent");
    assert.equal(accent.oldHex, "#ff0000");
    assert.equal(accent.newHex, "#00ffaa");
});
test("recolorLogoIr remaps a named-palette IR to the target palette", () => {
    const ir = JSON.stringify({
        size: 512,
        palette: { bg: { kind: "hex", value: "#ffffff" }, accent: { kind: "hex", value: "#ff0000" } },
        root: { kind: "group", id: "r", children: [] },
    });
    const pal = JSON.parse(recolorLogoIr(ir, base, target)).palette;
    assert.equal(pal.accent.value, "#00ffaa", "accent recolored to target");
    assert.equal(pal.bg.value, "#101010", "bg recolored to target");
});
test("recolorLogoIr falls back to the base IR when nothing matches", () => {
    const ir = JSON.stringify({ palette: { weird: { kind: "hex", value: "#123456" } }, root: {} });
    assert.equal(recolorLogoIr(ir, base, target), ir, "no palette match → base IR unchanged");
});
test("paletteHexes reads the five role hexes off a resolved ds", () => {
    const ds = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "x", prompt: "p" });
    const p = paletteHexes(ds);
    assert.equal(p.accent, ds.tokens.color.accent.hex);
    assert.ok(p.bg && p.fg && p.muted && p.surface, "all five roles present");
});
test("placeholderLogoSvg produces a valid coherent wordmark in the fg colour", () => {
    const svg = placeholderLogoSvg("Emberwild Coffee Roasters", target);
    assert.ok(svg.startsWith("<svg"), "is an SVG");
    assert.ok(svg.includes(`fill="${target.fg}"`), "uses the variant fg colour");
    assert.ok(svg.includes("EMBERWILD COFFE"), "label upper-cased + clamped to 16 chars");
    assert.ok(!svg.includes("ROASTERS"), "clamps past 16 chars");
});
test("placeholderLogoSvg escapes XML and falls back to LOGO on empty/undefined label", () => {
    assert.ok(placeholderLogoSvg(undefined, target).includes(">LOGO<"), "undefined → LOGO");
    assert.ok(placeholderLogoSvg("   ", target).includes(">LOGO<"), "blank → LOGO");
    const amp = placeholderLogoSvg("A & B", target);
    assert.ok(amp.includes("&amp;") && !amp.includes("A & B"), "ampersand escaped");
});
//# sourceMappingURL=logo-fanout.test.js.map