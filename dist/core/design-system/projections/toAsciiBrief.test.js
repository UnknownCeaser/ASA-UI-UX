import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCHETYPES, getArchetype } from "../../archetypes/index.js";
import { resolveDesignSystem } from "../resolve.js";
import { toAsciiBrief } from "./toAsciiBrief.js";
test("toAsciiBrief picks glitch for glitchy archetypes and typewriter otherwise", () => {
    const glitch = toAsciiBrief(resolveDesignSystem(getArchetype("glitch-broken"), { id: "v", prompt: "x" }));
    assert.equal(glitch.effect, "glitch");
    const terminal = toAsciiBrief(resolveDesignSystem(getArchetype("terminal-interactive"), { id: "v", prompt: "x" }));
    assert.equal(terminal.effect, "typewriter");
});
test("toAsciiBrief draws its text from the prompt (falling back to the name) + records colour tokens", () => {
    const ds = resolveDesignSystem(getArchetype("terminal-interactive"), { id: "v", prompt: "Nimbus CLI" });
    const b = toAsciiBrief(ds);
    assert.equal(b.text, "Nimbus CLI");
    assert.deepEqual(b.tokensConsumed, ["color.accent", "color.bg"]);
});
test("toAsciiBrief now informs generate_ascii_art too — every archetype gets defined art defaults + a role", () => {
    const roles = new Set(["background", "foreground", "hero"]);
    for (const a of ARCHETYPES) {
        const b = toAsciiBrief(resolveDesignSystem(a, { prompt: "x" }));
        assert.ok(b.artSelector, `${a.id} has an artSelector default`);
        assert.ok(b.artColor, `${a.id} has an artColor default`);
        assert.ok(roles.has(b.role), `${a.id} has a valid role`);
        if (b.artColor === "palette")
            assert.ok(b.retroPalette, `${a.id} palette colour carries a retro ramp`);
    }
});
test("scenic/illustrative identities default to 'source' colour (full-colour scene, not palette-locked)", () => {
    for (const id of ["fantasy-mythic", "solarpunk", "living-poster", "diorama-aquarium"]) {
        const b = toAsciiBrief(resolveDesignSystem(getArchetype(id), { prompt: "a fantasy vista in ascii" }));
        assert.equal(b.artColor, "source", `${id} keeps the source image's real colours`);
    }
    // A deliberately palette-locked identity stays palette-locked (its monochrome IS the aesthetic).
    assert.equal(toAsciiBrief(resolveDesignSystem(getArchetype("terminal-interactive"), { prompt: "x" })).artColor, "quantize");
});
test("scenic identities name a SCENE subject (source a vista, not the brand monogram)", () => {
    const fantasy = toAsciiBrief(resolveDesignSystem(getArchetype("fantasy-mythic"), { prompt: "x" }));
    assert.match(fantasy.artSubject ?? "", /fantasy|landscape|castle/i, "fantasy sources a fantasy scene");
    const aqua = toAsciiBrief(resolveDesignSystem(getArchetype("diorama-aquarium"), { prompt: "x" }));
    assert.match(aqua.artSubject ?? "", /underwater|reef|coral/i, "aquarium sources an underwater scene");
    // A palette-locked identity has no scene subject → the ASCII sources on the brand name (a logo/monogram).
    assert.equal(toAsciiBrief(resolveDesignSystem(getArchetype("terminal-interactive"), { prompt: "x" })).artSubject, undefined);
});
test("scenic vistas default to the DARK ground (bright saturated scene glows; light washes it out)", () => {
    // A bright source scene pops on the vibe's dark bg; a light ground is opt-in only (tool ground:"light").
    for (const id of ["solarpunk", "diorama-aquarium", "fantasy-mythic", "living-poster"]) {
        assert.equal(toAsciiBrief(resolveDesignSystem(getArchetype(id), { prompt: "x" })).ground, undefined, `${id} keeps the dark ground by default`);
    }
});
test("toAsciiBrief cyberpunk → an on-thesis BACKGROUND field (halftone + cyberpunk ramp)", () => {
    const b = toAsciiBrief(resolveDesignSystem(getArchetype("cyberpunk-hud"), { prompt: "x" }));
    assert.equal(b.artSelector, "halftone");
    assert.equal(b.artColor, "palette");
    assert.equal(b.retroPalette, "cyberpunk");
    assert.equal(b.role, "background");
});
//# sourceMappingURL=toAsciiBrief.test.js.map