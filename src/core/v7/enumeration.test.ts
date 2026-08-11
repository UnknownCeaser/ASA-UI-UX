/**
 * Numbering is an identity signature, not a renderer default.
 *
 * Every page of all 96 registers used to carry a positional "01" beside every story and every article
 * section, unconditionally and `aria-hidden` — the engine asserting in the same breath that the figure
 * carried no information. On the r8 board that was 3 to 17 of them per page, competing for attention
 * with the real numbers the brief supplied. An index is information only when the ORDER is.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { registerEnumerates } from "./registers.js";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { createPageSeedDocument } from "./seed.js";
import { createFallbackIntentPlan } from "./intent.js";
import { resolveStyleCommitment } from "./registers.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";

const PROMPT = "Publish an editorial journal for Common Hours with public-library essays, a lending-data study of one year of borrowing, and a lead investigation.";

const allRegisters = ARCHETYPE_PROFILES.flatMap((profile) => profile.registers.map((register) => ({ profile, register })));

test("numbering belongs to the registers whose information model is an enumeration", () => {
  const on = allRegisters.filter(({ register }) => registerEnumerates(register.layout));
  // It must be a minority. The defect was that it was universal.
  assert.ok(on.length > 0, "some registers must number, or the capability is dead");
  assert.ok(on.length < allRegisters.length / 2,
    `numbering must be a signature, not a default — ${on.length} of ${allRegisters.length} enumerate`);

  // A ledger IS a manifest and a broadsheet numbers its chapter turns; both number by topology.
  for (const { register } of allRegisters) {
    if (register.layout.paneTopology === "data-ledger" || register.layout.paneTopology === "broadsheet") {
      assert.equal(registerEnumerates(register.layout), true, `${register.id} is a ${register.layout.paneTopology} and must enumerate`);
    }
  }
  // An explicit declaration outranks the topology in both directions.
  assert.equal(registerEnumerates({ ...allRegisters[0]!.register.layout, paneTopology: "canvas", enumerated: true }), true);
  assert.equal(registerEnumerates({ ...allRegisters[0]!.register.layout, paneTopology: "data-ledger", enumerated: false }), false);
});

test("every register that claims numbering in its own prose actually numbers", () => {
  // The registers whose description or signature commits to it in words. If the prose says "numbered
  // claims" and the engine renders none, the register is lying about itself — the same class of defect
  // as a register called parallax that renders no parallax.
  let checked = 0;
  for (const { register } of allRegisters) {
    // The seed's `signatures` reach the composed register as its signature-move descriptions under
    // `artistry`, so the prose has to be read there — scanning the register's own fields silently
    // covered only half the claims and let the test pass while examining nothing that mattered.
    const prose = JSON.stringify([register.id, register.label, register.description ?? "", register.artistry ?? ""]);
    if (!/number/i.test(prose)) continue;
    checked += 1;
    assert.equal(registerEnumerates(register.layout), true,
      `${register.id} promises numbering in its own prose but would render none`);
  }
  // Without this the test passes by examining nothing, which is how it read before the prose was
  // traced to the right field.
  assert.ok(checked >= 6, `expected the corpus's numbering claims to be covered, only saw ${checked}`);
});

function renderFor(registerId: string): string {
  const { profile, register } = allRegisters.find(({ register }) => register.id === registerId)!;
  const ds = resolveDesignSystem(getArchetype(profile.archetypeId)!, { id: `ds_enum_${registerId}`, prompt: PROMPT });
  const document = createPageSeedDocument(
    createFallbackIntentPlan(PROMPT),
    { archetypeId: profile.archetypeId, designSystemId: ds.meta.id, version: 1 },
    resolveStyleCommitment(register),
  );
  const compiled = compilePageDocument(document);
  assert.equal(compiled.ok, true, `${registerId}: ${JSON.stringify(compiled.diagnostics)}`);
  return renderCompiledPage(compiled.page!, ds, []).html;
}

test("a non-enumerating register renders no decorative index, and an enumerating one does", () => {
  const quiet = allRegisters.find(({ register }) => !registerEnumerates(register.layout))!;
  const loud = allRegisters.find(({ register }) => registerEnumerates(register.layout))!;

  const quietHtml = renderFor(quiet.register.id);
  assert.doesNotMatch(quietHtml, /class="asa-v7-article-section-number"/,
    `${quiet.register.id} does not enumerate, so it must not number its article sections`);
  assert.doesNotMatch(quietHtml, /<span aria-hidden="true">0\d<\/span>/,
    `${quiet.register.id} must not number its story index`);

  const loudHtml = renderFor(loud.register.id);
  assert.match(loudHtml, /0\d/, `${loud.register.id} enumerates, so its index must survive`);
});
