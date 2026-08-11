import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { assembleArchetypeSystemPrompt } from "./prompt-assembler.js";
const ctx = {
    productRow: { "Product Type": "Tea Shop" },
    reasoningRow: null,
    decisionRules: {},
};
const archetype = getArchetype("editorial-kinetic");
const ds = resolveDesignSystem(archetype, { id: "v", prompt: "a calm tea brand" });
test("non-binding design-system block exposes tokens but not fixed art-direction", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds);
    assert.match(p, /--asa-color-bg/, "tokens are present");
    assert.doesNotMatch(p, /<art_direction>/, "no fixed brief for a cheap fan-out vibe");
});
test("binding mode adds the brief as FIXED art-direction + the brand-logo reuse rule", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, {
        binding: true,
        brandLogoUrl: "/vibes/sys-1/logo.svg",
    });
    assert.match(p, /<art_direction>/, "brief becomes binding art-direction");
    assert.match(p, /sibling/i, "page must read as a sibling of existing pages");
    assert.match(p, /find_image\(\{ slot: "logo" \}\)/, "instructs reuse of the bespoke logo");
    assert.match(p, /--asa-color-bg/, "tokens still present");
});
test("binding without a brand logo omits the logo-reuse rule", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, { binding: true });
    assert.match(p, /<art_direction>/);
    assert.doesNotMatch(p, /slot: "logo"/, "no bespoke logo → no reuse rule");
});
// ─── W0+W1 page-effects block ──────────────────────────────────────────────────
test("no page effects → no <page_filters> block (opt-in, byte-lean baseline)", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds);
    assert.doesNotMatch(p, /<page_filters>/, "effect-free prompt carries no page-filters block");
});
test("page effects inject the class convention with legibility + reduced-motion guards", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, {
        pageEffects: ["grain", "vignette", "chroma", "halo", "glass"],
    });
    assert.match(p, /<page_filters>/, "block present when effects are wired in");
    // the class convention is taught
    assert.match(p, /asa-fx-grain/, "grain class documented");
    assert.match(p, /asa-fx-chroma/, "chroma class documented");
    // legibility guard distinguishes page-safe from media-only
    assert.match(p, /PAGE-SAFE/, "page-safe subset labelled");
    assert.match(p, /MEDIA-ONLY/, "media-only subset labelled");
    assert.match(p, /NEVER to <p>/, "media-only effects are forbidden on body copy");
    // reduced-motion contract present
    assert.match(p, /prefers-reduced-motion: reduce/, "reduced-motion fallback referenced");
    // token-driven, not hardcoded
    assert.match(p, /--asa-color-accent/, "effects tint from tokens");
    // pure paint over live DOM, not canvas
    assert.match(p, /pure paint/i, "effects declared pure-paint over the accessible DOM");
});
test("page-safe subset and media-only subset land in the block distinctly", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, {
        pageEffects: ["grain", "chroma"],
    });
    // grain (page-safe) is listed as coverable-including-body-copy; chroma (media-only) is quarantined
    const safeIdx = p.indexOf("PAGE-SAFE (may wrap");
    const mediaIdx = p.indexOf("MEDIA-ONLY (apply ONLY");
    assert.ok(safeIdx >= 0, "page-safe guidance present");
    assert.ok(mediaIdx >= 0, "media-only guidance present");
    assert.match(p.slice(safeIdx, mediaIdx), /asa-fx-grain/, "grain is in the page-safe subset");
    assert.match(p.slice(mediaIdx), /asa-fx-chroma/, "chroma is in the media-only subset");
});
test("working pattern verifies via the last edit's result, not a full-file re-read", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds);
    assert.doesNotMatch(p, /do one final read/, "the final full-file verify read is gone");
    assert.match(p, /do NOT re-read the whole file/, "cheap edit-result verification is taught instead");
});
// ─── Artistry upgrade: art-direction, all-8 bench tools, self-grading, finishing ───
test("the <authored_direction> anti-slop bar is present on every prompt (even without bench tools)", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds);
    assert.match(p, /<authored_direction>/, "the authorship doctrine ships");
    assert.match(p, /Slop is not a style/i, "the no-decision maxim");
    assert.match(p, /TENSION PAIR/, "tension-pair tone");
    assert.match(p, /NEVER SETTLE FOR STOCK/i, "generate-never-stock");
    assert.match(p, /YIELD to an archetype/i, "bans yield to a chrome/deco/neon identity");
});
test("bench block advertises ALL EIGHT tools (incl. the two previously invisible ones) with confident framing", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, { benchTools: true });
    for (const t of [
        "generate_illustration",
        "generate_cinemagraph",
        "add_interactive_character",
        "add_screen_fx",
        "generate_ascii_art",
        "generate_ascii_motion",
        "add_lens",
        "add_mirror_hero",
    ]) {
        assert.match(p, new RegExp(t), `${t} is advertised in the prose`);
    }
    assert.match(p, /they ARE the point of this engine/i, "confident register, not 'use sparingly'");
    assert.doesNotMatch(p, /slow, so use them deliberately/i, "the old damping is gone");
    assert.match(p, /BACKGROUND/, "ascii background role surfaced");
    assert.match(p, /FOREGROUND/, "ascii foreground role surfaced");
    assert.match(p, /skeuomorphic/i, "Picasso material capability surfaced");
});
test("self-grading now scores bespoke art, texture/finishing, and aesthetic commitment", () => {
    const p = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, { benchTools: true });
    assert.match(p, /Bespoke art present/i, "did you generate custom art?");
    assert.match(p, /Texture, material & finishing/i, "tactility + finishing criterion");
    assert.match(p, /Aesthetic commitment/i, "commitment + slop test");
    assert.match(p, /slop test/i, "the explicit slop test");
});
test("requiredAssets fires a MUST directive for a Scopper-required archetype (only when bench tools exist)", () => {
    const fantasy = getArchetype("fantasy-mythic");
    const withBench = assembleArchetypeSystemPrompt(fantasy, ctx, undefined, ds, { benchTools: true });
    assert.match(withBench, /<required_assets>/, "the required-assets directive is emitted");
    assert.match(withBench, /generate_cinemagraph/, "it names the exact generator");
    assert.match(withBench, /do not skip it/i, "framed as required, not optional");
    // No bench tools → the tool doesn't exist → no directive.
    const noBench = assembleArchetypeSystemPrompt(fantasy, ctx, undefined, ds);
    assert.doesNotMatch(noBench, /<required_assets>/, "no directive when the generator is unavailable");
    // An ordinary archetype (no requiredAssets) never emits the block.
    const plain = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, { benchTools: true });
    assert.doesNotMatch(plain, /<required_assets>/, "existing archetypes are unaffected");
});
test("<finishing_touch> names the cinematic preset, gated on screenFx AND bench tools", () => {
    const withFx = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, {
        benchTools: true,
        screenFx: { preset: "film", intensity: 0.6 },
    });
    assert.match(withFx, /<finishing_touch>/, "the finishing block is present");
    assert.match(withFx, /"film"/, "it names the chosen preset");
    assert.match(withFx, /0\.6/, "it names the intensity");
    assert.match(withFx, /NEVER over running text/i, "legibility guard");
    assert.match(withFx, /reduced-\nmotion|reduced-motion/i, "reduced-motion contract");
    // screenFx but no bench tools → the tool wouldn't exist → no block.
    const noTool = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, {
        screenFx: { preset: "film", intensity: 0.6 },
    });
    assert.doesNotMatch(noTool, /<finishing_touch>/, "no finishing block without add_screen_fx");
    // No screenFx → no block.
    const noFx = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, { benchTools: true });
    assert.doesNotMatch(noFx, /<finishing_touch>/, "no finishing block when the identity takes no finish");
});
// ─── "prior" mode — archetype as a PRIOR, not a PRISON ──────────────────────────
test("prior mode inverts the stance: NOT graded on archetype resemblance", () => {
    const prison = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, {}, "prison");
    assert.match(prison, /scored on how faithfully you execute the archetype/i, "prison keeps the faithfulness scorecard");
    const prior = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, {}, "prior");
    assert.doesNotMatch(prior, /scored on how faithfully you execute the archetype/i, "prior drops the faithfulness scorecard");
    assert.match(prior, /NOT graded on resembling it/i, "prior states the model is not graded on resemblance");
    assert.match(prior, /design director/i, "prior reframes the role as director");
});
test("prior mode presents the archetype as a starting point with liberties, not a lock", () => {
    const prior = assembleArchetypeSystemPrompt(archetype, ctx, undefined, ds, {}, "prior");
    assert.match(prior, /<starting_point>/, "the archetype is a starting point");
    assert.match(prior, /<liberties>/, "permissions become liberties");
    assert.doesNotMatch(prior, /a permission granted and unused is a failed archetype/i, "the mandate is gone");
    assert.doesNotMatch(prior, /<archetype_permissions>/, "the prison permission block is gone");
});
test("prior mode states the prompt as a plain brief, not an OUTRANK fight", () => {
    const dsWithPrompt = resolveDesignSystem(archetype, { id: "v", prompt: "a fantasy scene as an ascii background" });
    const prior = assembleArchetypeSystemPrompt(archetype, ctx, undefined, dsWithPrompt, {}, "prior");
    assert.match(prior, /<brief>/, "the prompt is stated as the brief");
    assert.doesNotMatch(prior, /<user_direction>/, "no override-scaffold block");
    assert.doesNotMatch(prior, /OUTRANKS the archetype/i, "no OUTRANK fight — nothing is fighting the brief");
    assert.match(prior, /the RIGHT SLOT/i, "still teaches literal, right-slot execution");
});
test("prior mode does NOT force a required asset; self-grading is the 4 axes", () => {
    const fantasy = getArchetype("fantasy-mythic"); // requiredAssets: ["cinemagraph"]
    const prior = assembleArchetypeSystemPrompt(fantasy, ctx, undefined, ds, { benchTools: true }, "prior");
    assert.doesNotMatch(prior, /<required_assets>/, "no required-asset mandate in prior mode");
    assert.doesNotMatch(prior, /REQUIRED, not optional/i, "the cinemagraph is offered, not forced");
    // Reoriented grading: the four axes, no "Archetype faithfulness" as a criterion.
    assert.match(prior, /BRIEF SERVED/i);
    assert.match(prior, /NOT SLOP/i);
    assert.match(prior, /COHERENT/i);
    assert.match(prior, /BESPOKE ART/i);
    assert.doesNotMatch(prior, /Archetype faithfulness/i, "resemblance is no longer a grading criterion");
    // The bench tool menu is still offered (assets available, just not mandated).
    assert.match(prior, /generate_cinemagraph/, "the cinemagraph tool is still on the menu");
});
//# sourceMappingURL=prompt-assembler.test.js.map