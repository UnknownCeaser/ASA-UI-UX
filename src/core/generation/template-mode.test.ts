import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ARCHETYPES } from "../archetypes/index.js";
import { composeTemplateVibe } from "./vibe-composer.js";
import { composeVibes, modeForIndex, type VibePlanItem } from "./pipeline.js";
import type { GenerationJob, AsaSSEEvent } from "../../types.js";

const NEON = ARCHETYPES.find((a) => a.colorMood === "neon-hud")!;
const SWISS = ARCHETYPES.find((a) => a.colorMood === "swiss-signal") ?? ARCHETYPES[1]!;

/** The template fan-out path never reads productContext/inspiration — a cast keeps the test light. */
function fakeJob(prompt: string): GenerationJob {
  return { jobId: "test-job", prompt, variantCount: 2, productContext: {}, inspirationContext: {}, variationVectors: [] } as unknown as GenerationJob;
}

function templateItem(archetype: typeof NEON, vibeIndex: number): VibePlanItem {
  return { archetype, variantSeed: 0, paletteVariant: vibeIndex, mode: "template", vibeIndex };
}

test("modeForIndex: ratio 0 → every vibe is the agent (feature off by default)", () => {
  for (let i = 0; i < 8; i++) assert.equal(modeForIndex(i, 0), "agent", `index ${i}`);
});

test("modeForIndex: ratio 0.25 → the hero (0) stays agent, every 4th is a template", () => {
  const modes = Array.from({ length: 8 }, (_, i) => modeForIndex(i, 0.25));
  assert.deepEqual(modes, ["agent", "agent", "agent", "template", "agent", "agent", "agent", "template"]);
});

test("modeForIndex: ratio 0.5 → every other; ratio 1 → all templates", () => {
  assert.deepEqual(
    Array.from({ length: 4 }, (_, i) => modeForIndex(i, 0.5)),
    ["agent", "template", "agent", "template"],
  );
  for (let i = 0; i < 4; i++) assert.equal(modeForIndex(i, 1), "template", `index ${i}`);
});

test("composeTemplateVibe produces a real, persisted Vibe with the SAME shape as an agent vibe — no LLM", async () => {
  const dir = await mkdtemp(join(tmpdir(), "asa-tpl-"));
  try {
    const vibe = await composeTemplateVibe(NEON, "a synthwave record label", {
      paletteVariant: 1,
      templateVariant: 0,
      outputDir: dir,
    });
    // Shape parity with composeVibe's return.
    assert.equal(vibe.archetypeId, NEON.id);
    assert.ok(vibe.designSystem, "carries the resolved design system");
    assert.deepEqual(vibe.primitiveBundle, ["css-only"], "a template page is css-only");
    assert.ok(vibe.html.startsWith("<!DOCTYPE html>") && vibe.html.includes("</html>"));
    assert.ok(vibe.html.includes("A Synthwave Record Label"), "derived headline rendered");
    // It was actually written to disk at filepath (the deliverable), byte-identical to the returned html.
    const onDisk = await readFile(vibe.filepath, "utf8");
    assert.equal(onDisk, vibe.html, "the on-disk file IS the returned html");
    // The chosen palette-family member's accent is embedded (re-themeable identity).
    assert.ok(vibe.html.includes(vibe.designSystem!.tokens.color.accent.hex), "accent token embedded");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("composeTemplateVibe is deterministic — same inputs → byte-identical html", async () => {
  const a = await composeTemplateVibe(NEON, "a cozy bakery", { paletteVariant: 0, templateVariant: 0, outputDir: await mkdtemp(join(tmpdir(), "asa-tpl-")) });
  const b = await composeTemplateVibe(NEON, "a cozy bakery", { paletteVariant: 0, templateVariant: 0, outputDir: await mkdtemp(join(tmpdir(), "asa-tpl-")) });
  assert.equal(a.html, b.html, "pure render — identical html for identical inputs");
});

test("fan-out end-to-end: composeVibes drives a template plan through the pool (no LLM, no network)", async () => {
  const events: AsaSSEEvent[] = [];
  const completed: Array<{ vibeIndex: number; hasDs: boolean; filepath: string }> = [];
  const items = [templateItem(NEON, 0), templateItem(SWISS, 1)];
  const createdFiles: string[] = [];
  try {
    const n = await composeVibes(
      fakeJob("a launch page for a synth pedal"),
      items,
      (e) => events.push(e),
      async (r) => {
        completed.push({ vibeIndex: r.vibeIndex, hasDs: !!r.designSystem, filepath: r.filepath });
        createdFiles.push(r.filepath);
      },
    );

    assert.equal(n, 2, "both template vibes completed");
    // Lifecycle events fired for each vibe.
    const starts = events.filter((e) => e.type === "vibe_start");
    const dones = events.filter((e) => e.type === "vibe_complete");
    assert.equal(starts.length, 2, "vibe_start ×2");
    assert.equal(dones.length, 2, "vibe_complete ×2");
    assert.ok(events.every((e) => e.type !== "vibe_error"), "no vibe_error");
    // The persist callback received both, each with a resolved design system.
    assert.equal(completed.length, 2);
    assert.ok(completed.every((c) => c.hasDs), "every completed vibe carries its design system");
    // Each vibe's html actually landed on disk.
    for (const c of completed) {
      const html = await readFile(c.filepath, "utf8");
      assert.ok(html.startsWith("<!DOCTYPE html>"), `${c.filepath} is a real page`);
    }
  } finally {
    // composeVibes writes to the module OUTPUT_DIR; remove only the files this test created.
    await Promise.all(createdFiles.map((f) => rm(f, { force: true })));
  }
});
