/**
 * Seed mode — how much of the page the engine writes before the author arrives.
 *
 * The measurement that motivated this: over the r13c corpus, 80% of the nodes in a finished page
 * came from the seed, and 0% of their props survived verbatim. The author rewrote every word and
 * inherited every bone. "The agent just filled in a template" is a property of the SEED, not of the
 * model — so `brief` hands over the register's chrome and nothing else.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { AuthoringSession, seedBlueprintFor } from "./authoring-session.js";
import { createPageSeedDocument } from "./seed.js";
import { compilePageDocument } from "./compiler.js";
import { getArchetypeProfile, getArchetypeRegister } from "./profiles.js";
import { resolveStyleCommitment } from "./registers.js";
import type { IntentPlan } from "./intent.js";

const MARKETING_INTENT: IntentPlan = {
  version: 1,
  pageKind: "marketing",
  product: "Continue",
  audience: "People who play games and read about them",
  primaryGoal: "Bring readers back for the next piece",
  primaryAction: { label: "Read the latest", href: "#latest" },
  sections: [],
  facts: [],
  constraints: [],
};

const ARCHETYPE = "brutalist-maximalist";

function registerAndBlueprint(kind: "marketing" | "editorial" = "marketing") {
  const profile = getArchetypeProfile(ARCHETYPE);
  const register = profile?.registers[0];
  assert.ok(register, "fixture archetype is expected to carry a register");
  return { register, full: register.layout.sectionBlueprint[kind] };
}

test("blueprint mode is unchanged — the engine still writes the whole spine", () => {
  const { full } = registerAndBlueprint();
  assert.equal(seedBlueprintFor(full, "blueprint"), undefined, "undefined means 'use the register's own blueprint'");
});

test("brief mode keeps the register's chrome and drops its body", () => {
  const { full } = registerAndBlueprint();
  const brief = seedBlueprintFor(full, "brief");
  assert.ok(brief);
  assert.equal(brief.length, 2);
  assert.equal(brief[0], full[0], "the register still says what furniture its pages wear");
  assert.equal(brief[1], full[full.length - 1]);
  assert.ok(full.length > 2, "this register is expected to have a body to drop");
  // Everything between is now the author's to compose. That is the entire change.
  for (const component of full.slice(1, -1)) assert.ok(!brief.includes(component));
});

test("the chrome is the REGISTER's, not a hardcoded Navbar and Footer", () => {
  const profile = getArchetypeProfile(ARCHETYPE);
  assert.ok(profile);
  for (const register of profile.registers) {
    for (const kind of ["marketing", "editorial"] as const) {
      const full = register.layout.sectionBlueprint[kind];
      const brief = seedBlueprintFor(full, "brief");
      if (!brief) continue;
      assert.equal(brief[0], full[0], `${register.id}/${kind} must open with its own first section`);
      assert.equal(brief[1], full[full.length - 1], `${register.id}/${kind} must close with its own last section`);
    }
  }
});

test("a blueprint too short to have a body is left alone", () => {
  assert.equal(seedBlueprintFor(["Navbar", "Footer"], "brief"), undefined);
  assert.equal(seedBlueprintFor(["Hero"], "brief"), undefined);
});

test("REGRESSION: a brief seed can open a session even where the register demands more", () => {
  // The live failure, verbatim: webgl-experience/arcade-neon requires SceneField, CTA and Ticker as
  // component evidence, and `brief` hands the author two nodes of chrome. The session constructor
  // compiled the STARTING document under the full distinctiveness gate, so it refused the run before
  // the author existed — a taste gate asked to judge work nobody had done yet. It never surfaced
  // under blueprint seeding because a register's blueprint contains exactly what that register
  // demands: the engine was checking its own homework.
  const profile = getArchetypeProfile("webgl-experience");
  const register = profile?.registers.find((candidate) => candidate.id === "arcade-neon") ?? profile?.registers[0];
  assert.ok(register);
  const brief = seedBlueprintFor(register.layout.sectionBlueprint.marketing, "brief");
  assert.ok(brief);
  const identity = { archetypeId: "webgl-experience", designSystemId: "ds_regression", version: 1 as const };
  const seeded = createPageSeedDocument(MARKETING_INTENT, identity, resolveStyleCommitment(register), brief);

  // Legality holds; taste is reported, not enforced, on a document that is only a place to begin.
  const asSeed = compilePageDocument(seeded, { distinctivenessGate: "report" });
  assert.equal(asSeed.ok, true, asSeed.diagnostics.map((item) => item.message).join("; "));
  new AuthoringSession(seeded, 8, true);

  // …and the same document under the full gate still fails, so nothing was softened for the page
  // that ships — only for the one the author has not written yet.
  const asPage = compilePageDocument(seeded);
  assert.equal(asPage.ok, false);
  assert.ok(asPage.diagnostics.some((item) => item.code === "V7_DISTINCTIVENESS_GATE_FAILED"));
});

test("a brief-seeded document still compiles — the author starts from something legal", () => {
  const { register, full } = registerAndBlueprint();
  const brief = seedBlueprintFor(full, "brief");
  assert.ok(brief);
  const intent = MARKETING_INTENT;
  const identity = { archetypeId: ARCHETYPE, designSystemId: "ds_seed_mode_fixture", version: 1 as const };
  const style = resolveStyleCommitment(register);

  const seeded = createPageSeedDocument(intent, identity, style, brief);
  assert.equal(seeded.nodes.length, 2, "the author receives chrome only");
  const compiled = compilePageDocument(seeded, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("; "));

  // And the same seed under blueprint mode is the full spine — the contrast the experiment turns on.
  const wholeSpine = createPageSeedDocument(intent, identity, style, undefined);
  assert.ok(wholeSpine.nodes.length > seeded.nodes.length);
  assert.equal(wholeSpine.nodes.length, full.length);
});
