import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCHETYPES } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { CODE_NATIVE_COMPOSITE, renderCompositePage, renderLogoMark, renderHeroMotif, } from "./index.js";
const NEON = ARCHETYPES.find((a) => a.colorMood === "neon-hud");
const SHARP = ARCHETYPES.find((a) => a.layoutStance === "swiss-grid" || a.layoutStance === "full-bleed-3d") ?? ARCHETYPES[0];
const stripRoot = (html) => html.replace(/:root \{[\s\S]*?\n\}/, ":root {}");
test("logo mark: an inline SVG monogram + wordmark, drawn from tokens, initial + name escaped", () => {
    const ds = resolveDesignSystem(NEON, { prompt: "acme labs" });
    const svg = renderLogoMark(ds, "Acme Labs");
    assert.ok(svg.includes("<svg") && svg.includes("</svg>"), "contains an SVG emblem");
    assert.ok(svg.includes("fill:var(--asa-color-accent)"), "badge fills from the accent token");
    assert.ok(svg.includes(">A</text>"), "monogram is the brand initial");
    assert.ok(svg.includes("Acme Labs"), "wordmark carries the name");
    // Hostile brand can't inject markup.
    assert.ok(!renderLogoMark(ds, "<script>x</script>").includes("<script>x"), "brand name is escaped");
});
test("hero motif: deterministic per seed, palette-driven, geometry echoes the identity", () => {
    const rounded = resolveDesignSystem(ARCHETYPES.find((a) => a.layoutStance === "blob-organic") ?? NEON, {});
    const a = renderHeroMotif(rounded, 7);
    const b = renderHeroMotif(rounded, 7);
    assert.equal(a, b, "same seed → identical SVG (pure)");
    assert.notEqual(renderHeroMotif(rounded, 8), a, "different seed → different composition");
    assert.ok(a.includes("var(--asa-color-accent)") && a.includes("var(--asa-color-surface)"), "fills from palette tokens");
    // Sharp identity (radius 0) → rectangles; rounded → circles.
    const sharpDs = resolveDesignSystem(ARCHETYPES.find((a) => a.layoutStance === "swiss-grid"), {});
    assert.ok(renderHeroMotif(sharpDs, 1).includes("<rect") && !renderHeroMotif(sharpDs, 1).includes("<circle"), "sharp → rects");
    assert.ok(renderHeroMotif(rounded, 1).includes("<circle"), "rounded → circles");
});
test("composite render: logo + motif injected into the layout, complete page, provenance returned", () => {
    const ds = resolveDesignSystem(NEON, { prompt: "a neon arcade" });
    const { html, templateId, assets } = renderCompositePage(ds, NEON.layoutStance, { prompt: "a neon arcade" });
    assert.ok(html.startsWith("<!DOCTYPE html>") && html.includes("</html>"), "a complete standalone page");
    // The logo lockup replaced the plain wordmark in the header, and the motif replaced the hero.
    assert.ok(html.includes('class="asa-logo"'), "templated logo mark is in the page");
    assert.ok(html.includes('class="hero-media hero-svg'), "hero is the code-native motif, not a photo");
    assert.ok(!html.includes("picsum.photos"), "no stock photo fetched — fully code-native");
    assert.ok(!html.includes('class="hero-media hero-fallback'), "no empty placeholder");
    // Provenance: the rendered asset templates come back for reuse.
    assert.ok(assets.logoSvg.includes("<svg") && assets.heroSvg.includes("<svg"));
    assert.ok(CODE_NATIVE_COMPOSITE.assetTemplates.includes("logo-mark"));
    assert.equal(typeof templateId, "string");
});
test("composite is deterministic and re-themes for free (structure fixed, only :root changes)", () => {
    const dsA = renderCompositePage(resolveDesignSystem(NEON, { paletteVariant: 0 }), NEON.layoutStance, { prompt: "p", templateVariant: 0 }).html;
    const dsB = renderCompositePage(resolveDesignSystem(NEON, { paletteVariant: 1 }), NEON.layoutStance, { prompt: "p", templateVariant: 0 }).html;
    assert.notEqual(dsA, dsB, "different palette → different page");
    assert.equal(stripRoot(dsA), stripRoot(dsB), "structure (incl. logo + motif) is identical — assets use var() tokens");
    // Pure: same inputs → byte-identical.
    const again = renderCompositePage(resolveDesignSystem(NEON, { paletteVariant: 0 }), NEON.layoutStance, { prompt: "p", templateVariant: 0 }).html;
    assert.equal(dsA, again, "deterministic");
});
//# sourceMappingURL=composite.test.js.map