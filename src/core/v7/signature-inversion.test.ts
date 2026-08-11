/**
 * The register offers a signature move; it does not assign one.
 *
 * Before this, `signatureMoveIds[kind]` was enforced by equality: a document that declared any other
 * move set `registerEvidenceValid = false` and failed `V7_DISTINCTIVENESS_GATE_FAILED`. An author
 * who invented a signature was refused by the gate named for distinctiveness, which is the sharpest
 * form the "registers hold the authorship" problem took. Departure is now allowed and priced —
 * taking the offer is scored prorated as before, declining it demands the whole proof.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PageDocument } from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import { getArchetypeRegister } from "./profiles.js";

const ARCHETYPE = "brutalist-maximalist";

function fixtureAndRegister(): { document: PageDocument; offered: string; alternative: string } {
  const document = marketingFixture(ARCHETYPE);
  const register = getArchetypeRegister(ARCHETYPE, document.style.registerId);
  if (!register) throw new Error("fixture register is expected to resolve");
  const offered = register.signatureMoveIds.marketing;
  const alternative = register.artistry.signatureMoves.find((move) => move.id !== offered)?.id;
  if (!alternative) throw new Error("the register is expected to govern more than one signature move");
  return { document, offered, alternative };
}

test("taking the register's offer behaves exactly as it always did", () => {
  const { document, offered } = fixtureAndRegister();
  assert.equal(document.artistry.signatureMoveId, offered);
  const result = compilePageDocument(document);
  assert.ok(result.ok);
  assert.equal(result.page?.distinctiveness.passed, true);
  assert.deepEqual(result.page?.distinctiveness.signature, { offered, departed: false, proved: true });
});

test("a declined offer that is PROVED passes — the author earned their own signature", () => {
  const { document, offered, alternative } = fixtureAndRegister();
  document.artistry = { ...document.artistry, signatureMoveId: alternative };
  // The alternative move names Navbar among its required variants, the page has one, and it is cited
  // as evidence — so every requirement the page can carry is carried.
  assert.ok(document.artistry.evidenceNodeIds.includes("nav_main"));

  const result = compilePageDocument(document);
  assert.ok(result.ok, "a proved departure must compile");
  assert.equal(result.page?.distinctiveness.passed, true);
  assert.deepEqual(result.page?.distinctiveness.signature, { offered, departed: true, proved: true });
});

test("a declined offer that is NOT proved fails, and says what proof would have been", () => {
  const { document, alternative } = fixtureAndRegister();
  document.artistry = {
    ...document.artistry,
    signatureMoveId: alternative,
    // Drop the one node that could have demonstrated the declared move.
    evidenceNodeIds: ["hero_main", "features_main", "cta_main"],
  };

  const result = compilePageDocument(document);
  assert.equal(result.ok, false, "an unproved departure must not compile");
  const gate = result.diagnostics.find((item) => item.code === "V7_DISTINCTIVENESS_GATE_FAILED");
  assert.ok(gate, "the distinctiveness gate is expected to fail");
  assert.match(gate.message, /must be proved/);
  assert.match(gate.message, new RegExp(alternative));
});

test("the bound is kept: an ungoverned move is still invalid, offered or not", () => {
  const { document } = fixtureAndRegister();
  document.artistry = { ...document.artistry, signatureMoveId: "a-move-nobody-governs" };
  const result = compilePageDocument(document);
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.some((item) => item.code === "V7_ARTISTRY_INTENT_INVALID"));
});

test("declining in favour of a move this page cannot demonstrate is not proof", () => {
  const { document, alternative } = fixtureAndRegister();
  document.artistry = { ...document.artistry, signatureMoveId: alternative };
  // Remove the only component the declared move names, so no requirement is even present. A move
  // whose components the page does not contain must not be claimable for free.
  document.nodes = document.nodes.filter((node) => node.component !== "Navbar");
  document.artistry = { ...document.artistry, evidenceNodeIds: ["hero_main", "features_main", "cta_main"] };

  const result = compilePageDocument(document);
  assert.equal(result.ok, false);
  const gate = result.diagnostics.find((item) => item.code === "V7_DISTINCTIVENESS_GATE_FAILED");
  assert.ok(gate);
  assert.match(gate.message, /names no component this page contains/);
});
