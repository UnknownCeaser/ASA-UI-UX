import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCHETYPES } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { LAYOUT_BY_STANCE } from "../design-system/tables.js";
import { TEMPLATES, pickTemplate, renderTemplatePage, deriveTemplateContent, } from "./index.js";
const NEON = ARCHETYPES.find((a) => a.colorMood === "neon-hud"); // 4-member palette family
const content = {
    brandName: "Acme",
    eyebrow: "Now live",
    headline: "Ship the vibe",
    subhead: "A test page.",
    ctaPrimary: "Start",
    ctaSecondary: "Docs",
    features: [
        { title: "One", body: "First." },
        { title: "Two", body: "Second." },
        { title: "Three", body: "Third." },
    ],
};
/** Collapse the :root token block so two renders can be compared on STRUCTURE alone. */
const stripRoot = (html) => html.replace(/:root \{[\s\S]*?\n\}/, ":root {}");
test("every template renders a valid standalone document with the content in it", () => {
    const ds = resolveDesignSystem(NEON, { prompt: "x" });
    for (const t of TEMPLATES) {
        const html = t.render(ds, content);
        assert.ok(html.startsWith("<!DOCTYPE html>"), `${t.id} has doctype`);
        assert.ok(html.includes("</html>"), `${t.id} closes html`);
        assert.ok(html.includes("<main") && html.includes("</main>"), `${t.id} has a main landmark`);
        assert.ok(html.includes("Ship the vibe"), `${t.id} renders the headline`);
        assert.ok(html.includes(":root {"), `${t.id} injects the token vars`);
        // Colours come from tokens, never hardcoded — no raw 6-digit hex outside the :root block.
        assert.ok(!/#[0-9a-fA-F]{6}/.test(stripRoot(html)), `${t.id} body uses var() tokens, not hardcoded hex`);
    }
});
test("free re-theme: two palette-family members → identical STRUCTURE, different palette", () => {
    const dsA = resolveDesignSystem(NEON, { paletteVariant: 0 });
    const dsB = resolveDesignSystem(NEON, { paletteVariant: 1 });
    const t = TEMPLATES[0];
    const a = t.render(dsA, content);
    const b = t.render(dsB, content);
    assert.notEqual(a, b, "the two renders differ (palette changed)");
    assert.equal(stripRoot(a), stripRoot(b), "structure is byte-identical — only :root tokens differ");
    // The accent actually changed, and each render carries its own.
    const accentA = dsA.tokens.color.accent.hex;
    const accentB = dsB.tokens.color.accent.hex;
    assert.notEqual(accentA, accentB, "the family members have different accents");
    assert.ok(a.includes(accentA) && b.includes(accentB), "each render embeds its own accent token");
});
test("deterministic copy fill: same prompt → identical content; different prompt → different headline", () => {
    const ds = resolveDesignSystem(NEON, { prompt: "p" });
    const c1 = deriveTemplateContent("a bold fintech dashboard", ds);
    const c2 = deriveTemplateContent("a bold fintech dashboard", ds);
    assert.deepEqual(c1, c2, "same prompt → identical derived content (pure)");
    const c3 = deriveTemplateContent("a cozy bakery site", ds);
    assert.notEqual(c1.headline, c3.headline, "different prompt → different headline");
    assert.equal(c3.headline, "A Cozy Bakery Site", "headline is derived deterministically from the prompt");
    assert.equal(c3.brandName, "Cozy Bakery", "brand skips stop-words and title-cases");
});
test("zero-LLM page: renderTemplatePage produces a full page from prompt alone (no content passed)", () => {
    const ds = resolveDesignSystem(NEON, { prompt: "a synthwave record label" });
    const { html, templateId } = renderTemplatePage(ds, NEON.layoutStance, { prompt: "a synthwave record label" });
    assert.ok(TEMPLATES.some((t) => t.id === templateId), "returns a real template id");
    assert.ok(html.startsWith("<!DOCTYPE html>"));
    assert.ok(html.includes("A Synthwave Record Label"), "derived headline is rendered");
});
test("templates source a real hero image (deterministic Picsum), not an empty placeholder", () => {
    const ds = resolveDesignSystem(NEON, { prompt: "a rooftop cocktail bar" });
    const c = deriveTemplateContent("a rooftop cocktail bar", ds);
    assert.match(c.heroImageUrl ?? "", /^https:\/\/picsum\.photos\/seed\//, "hero is a curated Picsum URL");
    const html = TEMPLATES[0].render(ds, c);
    assert.ok(html.includes('<img class="hero-media') && html.includes(c.heroImageUrl), "renders a real <img>");
    // The gradient placeholder ELEMENT is absent (the .hero-fallback CSS rule stays in <style>, unused).
    assert.ok(!html.includes('class="hero-media hero-fallback'), "no placeholder element when a hero image exists");
    // Deterministic — same prompt → same hero URL (safe to re-render / re-theme).
    assert.equal(deriveTemplateContent("a rooftop cocktail bar", ds).heroImageUrl, c.heroImageUrl);
});
test("hostile content can't break out — text slots are escaped", () => {
    const ds = resolveDesignSystem(NEON, { prompt: "x" });
    const evil = { ...content, headline: '</h1><script>alert(1)</script>' };
    const html = TEMPLATES[0].render(ds, evil);
    assert.ok(!html.includes("<script>alert(1)</script>"), "the injected script is not live markup");
    assert.ok(html.includes("&lt;script&gt;"), "angle brackets are escaped");
});
test("coverage: EVERY layout stance has ≥1 idiomatic template (pickTemplate never falls back)", () => {
    const stances = Object.keys(LAYOUT_BY_STANCE);
    for (const stance of stances) {
        const fits = TEMPLATES.filter((t) => t.fitsLayoutStances.includes(stance));
        assert.ok(fits.length >= 1, `stance "${stance}" has no fitting template`);
    }
    // The four stances the original two templates missed are now covered.
    for (const stance of ["torn-layered-collage", "packed-info-overload", "scan-lines-chrome-frame", "fractured"]) {
        assert.ok(TEMPLATES.some((t) => t.fitsLayoutStances.includes(stance)), `${stance} still uncovered`);
    }
});
test("every template renders a valid, escaped, token-driven page (all 8 in the family)", () => {
    const ds = resolveDesignSystem(NEON, { prompt: "a test brand" });
    const evilName = '</h1><script>alert(1)</script>';
    const c = { ...content, brandName: evilName, headline: evilName };
    for (const t of TEMPLATES) {
        const html = t.render(ds, content);
        assert.ok(html.startsWith("<!DOCTYPE html>") && html.includes("</html>"), `${t.id} is a valid doc`);
        assert.ok(html.includes("<main") && html.includes("</main>"), `${t.id} has a main landmark`);
        assert.ok(html.includes(":root {"), `${t.id} injects tokens`);
        // No hardcoded 6-digit hex outside the :root token block → guaranteed re-theme.
        assert.ok(!/#[0-9a-fA-F]{6}/.test(stripRoot(html)), `${t.id} body is token-driven (no hardcoded hex)`);
        // Hostile content is escaped in every template.
        const evil = t.render(ds, c);
        assert.ok(!evil.includes("<script>alert(1)</script>"), `${t.id} escapes hostile content`);
    }
});
test("pickTemplate rotates within a stance's family and wraps modulo", () => {
    // A stance both templates fit would rotate; here assert wrap + determinism generally.
    const stance = TEMPLATES[0].fitsLayoutStances[0];
    const first = pickTemplate(stance, 0);
    assert.equal(pickTemplate(stance, 0).id, first.id, "deterministic");
    // index === pool size wraps back to the first of that stance's pool
    const pool = TEMPLATES.filter((t) => t.fitsLayoutStances.includes(stance));
    assert.equal(pickTemplate(stance, pool.length).id, pool[0].id, "wraps");
});
//# sourceMappingURL=templates.test.js.map