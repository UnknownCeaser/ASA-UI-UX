import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMotionAffinity } from "./select.js";
import { getArchetype } from "./index.js";
import type { ArchetypeScore } from "./types.js";

// The deterministic pull-through that guarantees a Scopper-requiring motion archetype surfaces when the
// prompt vocabulary calls for it (so the cinemagraph engine is actually exercised). No LLM involved.

test("a fantasy prompt injects fantasy-mythic at a competitive score even if the LLM missed it", () => {
  const sel: ArchetypeScore[] = [
    { archetypeId: "swiss-modernist", score: 8, reasoning: "x" },
    { archetypeId: "data-editorial", score: 6, reasoning: "x" },
  ];
  applyMotionAffinity(sel, "a landing page for a fantasy RPG guild with a dragon");
  const fm = sel.find((s) => s.archetypeId === "fantasy-mythic");
  assert.ok(fm, "fantasy-mythic was added");
  assert.ok(fm!.score >= 9, "it ranks competitively");
});

test("cinematic and aquatic vocabularies map to their motion archetypes", () => {
  const cine: ArchetypeScore[] = [];
  applyMotionAffinity(cine, "a cinematic film trailer teaser microsite");
  assert.equal(cine.find((s) => s.archetypeId === "living-poster")?.score, 11);

  const aqua: ArchetypeScore[] = [];
  applyMotionAffinity(aqua, "an underwater aquarium exhibit page with jellyfish");
  assert.equal(aqua.find((s) => s.archetypeId === "diorama-aquarium")?.score, 11);
});

test("a non-motion prompt boosts nothing (no regression on ordinary prompts)", () => {
  const sel: ArchetypeScore[] = [
    { archetypeId: "swiss-modernist", score: 8, reasoning: "x" },
    { archetypeId: "neubrutalism-pop", score: 7, reasoning: "x" },
  ];
  const before = JSON.stringify(sel);
  applyMotionAffinity(sel, "a clean SaaS analytics dashboard for finance teams");
  assert.equal(JSON.stringify(sel), before, "untouched — no motion vocabulary hit");
});

test("a named aesthetic is GUARANTEED at 11 (above the LLM's 1-10) and never lowered", () => {
  // A named aesthetic outranks the LLM: even an LLM 10 is raised to the 11 guarantee (never lowered).
  const sel: ArchetypeScore[] = [{ archetypeId: "fantasy-mythic", score: 10, reasoning: "LLM loved it" }];
  applyMotionAffinity(sel, "an epic fantasy dragon saga");
  assert.equal(sel[0]!.score, 11, "a named aesthetic is pinned above the LLM's max of 10");

  const low: ArchetypeScore[] = [{ archetypeId: "fantasy-mythic", score: 3, reasoning: "under-scored" }];
  applyMotionAffinity(low, "an epic fantasy dragon saga");
  assert.equal(low[0]!.score, 11, "an under-scored named pick is raised to the guarantee floor");
});

test("every motion archetype id the affinity references is a real, registered archetype", () => {
  for (const id of ["fantasy-mythic", "living-poster", "diorama-aquarium"]) {
    assert.ok(getArchetype(id), `${id} is registered`);
  }
});
