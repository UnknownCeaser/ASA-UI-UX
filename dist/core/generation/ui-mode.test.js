import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { ARCHETYPES } from "../archetypes/index.js";
import { detectUiIntent, uiTemplateRatio } from "./ui-mode.js";
import { composeUiTemplateVibe } from "./vibe-composer.js";
import { composeVibes, planItem } from "./pipeline.js";
const NEON = ARCHETYPES.find((a) => a.colorMood === "neon-hud");
const SWISS = ARCHETYPES.find((a) => a.colorMood === "swiss-signal") ?? ARCHETYPES[1];
// ─── detectUiIntent ───────────────────────────────────────────────────────────
test("detectUiIntent: operable-surface asks are UI", () => {
    for (const p of [
        "a food delivery admin dashboard",
        "player management console for a game studio",
        "an invoice tracker for freelancers",
        "settings page for a note-taking app",
        "internal tool for order management",
        "a kanban board for the design team",
        "analytics dashboard for a podcast network",
    ]) {
        assert.equal(detectUiIntent(p), true, p);
    }
});
test("detectUiIntent: narrative-page asks are NOT UI — even when they mention a product", () => {
    for (const p of [
        "a landing page for a CRM startup",
        "marketing site for a dashboard product",
        "a portfolio for a game studio",
        "food blog with recipes",
        "a headphone launch page, brutalist, no grid",
    ]) {
        assert.equal(detectUiIntent(p), false, p);
    }
});
test("detectUiIntent: the classifier's product type breaks ties for ambiguous prompts", () => {
    assert.equal(detectUiIntent("something for tracking my orders", "Admin Dashboard"), true);
    assert.equal(detectUiIntent("something for my bakery", "Landing Page"), false);
});
test("uiTemplateRatio: defaults to 1/3, respects env, clamps garbage", () => {
    const prev = process.env["ASA_UI_TEMPLATE_RATIO"];
    try {
        delete process.env["ASA_UI_TEMPLATE_RATIO"];
        assert.ok(Math.abs(uiTemplateRatio() - 1 / 3) < 1e-9, "default 1/3");
        process.env["ASA_UI_TEMPLATE_RATIO"] = "0.5";
        assert.equal(uiTemplateRatio(), 0.5);
        process.env["ASA_UI_TEMPLATE_RATIO"] = "9";
        assert.equal(uiTemplateRatio(), 1, "clamped to 1");
        process.env["ASA_UI_TEMPLATE_RATIO"] = "banana";
        assert.ok(Math.abs(uiTemplateRatio() - 1 / 3) < 1e-9, "garbage → default");
    }
    finally {
        if (prev === undefined)
            delete process.env["ASA_UI_TEMPLATE_RATIO"];
        else
            process.env["ASA_UI_TEMPLATE_RATIO"] = prev;
    }
});
// ─── Planning ─────────────────────────────────────────────────────────────────
function dirsOf(...archetypes) {
    return {
        archetypes,
        selections: archetypes.map((a) => ({ archetypeId: a.id, score: 1, reasoning: `fits ${a.name}` })),
        fallbackUsed: false,
    };
}
test("planItem: ui intent dedicates the stride to ui-templates; the hero stays the agent", () => {
    const dirs = dirsOf(NEON, SWISS);
    const modes = Array.from({ length: 6 }, (_, i) => {
        const item = planItem(dirs, i, "an admin for a bakery", 7, true);
        return `${item.mode}${item.templateKind ? `:${item.templateKind}` : ""}`;
    });
    // default ui ratio 1/3 → stride 3: indices 2 and 5 are ui-templates, everything else the agent
    assert.deepEqual(modes, ["agent", "agent", "template:ui", "agent", "agent", "template:ui"]);
});
test("planItem: without ui intent nothing changes (page templates stay opt-in via ASA_TEMPLATE_RATIO)", () => {
    const dirs = dirsOf(NEON, SWISS);
    for (let i = 0; i < 6; i++) {
        const item = planItem(dirs, i, "a launch page for a synth pedal", 7, false);
        assert.equal(item.mode, "agent", `index ${i}`);
        assert.equal(item.templateKind, undefined);
    }
});
// ─── Composition ──────────────────────────────────────────────────────────────
test("composeUiTemplateVibe renders a real, persisted UI vibe — token-native, script-free, no LLM", async () => {
    const vibe = await composeUiTemplateVibe(NEON, "a food delivery admin dashboard", {
        variantSeed: 3,
        paletteVariant: 1,
        templateVariant: 2,
    });
    try {
        assert.ok(vibe.html.startsWith("<!DOCTYPE html>"), "standalone document");
        assert.ok(vibe.html.includes("var(--asa-color-bg)"), "consumes identity tokens");
        // The delivered page carries ONLY the standard finalize failsafe — no template-authored JS.
        const scripts = vibe.html.match(/<script\b[^>]*>/gi) ?? [];
        assert.equal(scripts.length, 1, "exactly one script (the reveal failsafe)");
        assert.match(scripts[0], /asa-reveal-failsafe/, "and it is the failsafe guard");
        assert.ok(vibe.designSystem, "carries its resolved design system");
        assert.match(vibe.fitReasoning ?? "", /Deterministic UI surface/, "labels itself honestly");
        const onDisk = await readFile(vibe.filepath, "utf8");
        assert.equal(onDisk, vibe.html, "persisted byte-identical");
    }
    finally {
        await rm(vibe.filepath, { force: true });
    }
});
test("combo rotation: different seeds land on different shell×region surfaces", async () => {
    const a = await composeUiTemplateVibe(NEON, "an admin for a bakery", { variantSeed: 0, templateVariant: 0 });
    const b = await composeUiTemplateVibe(NEON, "an admin for a bakery", { variantSeed: 0, templateVariant: 1 });
    try {
        assert.notEqual(a.fitReasoning, b.fitReasoning, "adjacent feed indices render different surfaces");
    }
    finally {
        await rm(a.filepath, { force: true });
        await rm(b.filepath, { force: true });
    }
});
test("fan-out end-to-end: a ui-template plan item flows through composeVibes like any vibe", async () => {
    const events = [];
    const created = [];
    const job = {
        jobId: "test-ui-job",
        prompt: "a game ops console for players",
        variantCount: 1,
        productContext: {},
        inspirationContext: {},
        variationVectors: [],
    };
    const item = {
        archetype: NEON,
        variantSeed: 1,
        paletteVariant: 4,
        mode: "template",
        templateKind: "ui",
        vibeIndex: 0,
        fitReasoning: "test direction",
    };
    try {
        const n = await composeVibes(job, [item], (e) => events.push(e), async (r) => {
            created.push(r.filepath);
        });
        assert.equal(n, 1, "the ui vibe completed");
        assert.ok(events.some((e) => e.type === "vibe_complete"), "vibe_complete emitted");
        assert.ok(events.every((e) => e.type !== "vibe_error"), "no vibe_error");
        const html = await readFile(created[0], "utf8");
        assert.ok(html.includes("var(--asa-color-bg)"), "a real UI surface landed on disk");
    }
    finally {
        await Promise.all(created.map((f) => rm(f, { force: true })));
    }
});
//# sourceMappingURL=ui-mode.test.js.map