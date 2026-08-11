/**
 * ASA_V7_DELIVERABLES — the content slate's master switch, r13's precondition.
 *
 * r12 died because its control arm was archaeological: frozen r10 documents that no longer compile
 * under HEAD. The prospective design needs a LIVE control arm — the pre-slate engine, recoverable
 * behind one flag — per the r9 doctrine that a knowledge channel has to be removable to be
 * measurable. These tests pin exactly what the flag removes (classifier → sections → splice →
 * audit; blueprint visibility + the 16 cut; the seed-honesty rule) and, by omission, what it
 * deliberately shares between arms (Diagram's catalog entry, artifact floors, provenance, budget,
 * every compile/render/capture gate).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { briefDeliverables, createFallbackIntentPlan, deliverablesSlateEnabled } from "./intent.js";
import { resolveSeedBlueprint } from "./seed.js";
import { resolveStyleCommitment } from "./registers.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { auditBriefDeliverables } from "./brief-audit.js";
import { marketingFixture } from "./fixtures.js";
import { authorPageDocument } from "./authoring-session.js";

const FOLDSPACE = "Create a marketing site for Foldspace, a desk-booking tool with floor maps, team schedules, and a free pilot.";

function withSlateOff<T>(run: () => T): T {
  process.env["ASA_V7_DELIVERABLES"] = "off";
  try {
    return run();
  } finally {
    delete process.env["ASA_V7_DELIVERABLES"];
  }
}

async function withSlateOffAsync<T>(run: () => Promise<T>): Promise<T> {
  process.env["ASA_V7_DELIVERABLES"] = "off";
  try {
    return await run();
  } finally {
    delete process.env["ASA_V7_DELIVERABLES"];
  }
}

test("the switch defaults on, and only the literal value off disables it", () => {
  // Matches ASA_REGISTER_DOSSIERS: an operator who writes "false" or "0" has not asked for the
  // control-arm engine, and a typo must not silently change what an experiment measures.
  assert.equal(deliverablesSlateEnabled(), true);
  for (const value of ["false", "0", "OFF", "no"]) {
    process.env["ASA_V7_DELIVERABLES"] = value;
    try {
      assert.equal(deliverablesSlateEnabled(), true, `"${value}" disabled the slate`);
    } finally {
      delete process.env["ASA_V7_DELIVERABLES"];
    }
  }
  withSlateOff(() => assert.equal(deliverablesSlateEnabled(), false));
});

test("off empties the classifier and restores the pre-slate section spine", () => {
  const on = createFallbackIntentPlan(FOLDSPACE);
  assert.equal(on.sections.filter((section) => section.deliverable).length, 2, "fixture brief no longer classifies under the shipped engine");
  withSlateOff(() => {
    assert.deepEqual(briefDeliverables(FOLDSPACE), []);
    const off = createFallbackIntentPlan(FOLDSPACE);
    assert.deepEqual(off.sections.map((section) => section.role), ["navigation", "hero", "features", "conversion", "footer"]);
    assert.ok(off.sections.every((section) => !section.deliverable));
  });
});

test("off leaves every register's seeded spine byte-identical to its own blueprint", () => {
  // The splice reads deliverables off the plan, so one gate upstream must make it inert everywhere —
  // a control arm whose seeds differ from the pre-slate engine's is not a control arm.
  withSlateOff(() => {
    const plan = createFallbackIntentPlan(FOLDSPACE);
    for (const profile of ARCHETYPE_PROFILES) {
      for (const register of profile.registers) {
        const style = resolveStyleCommitment(register, undefined, "bias");
        const blueprint = resolveSeedBlueprint(plan, { archetypeId: profile.archetypeId, designSystemId: "d", version: 1 }, style);
        assert.deepEqual([...blueprint], [...(register.layout.sectionBlueprint.marketing ?? [])], register.id);
      }
    }
  });
});

test("off silences the deliverable audit, so the control arm's rejection channel carries no treatment", () => {
  // The replay loop feeds authors only rejection text. If the audit still fired on the control arm,
  // both arms would be taught to build deliverables and the round would measure nothing.
  const taught = auditBriefDeliverables(createFallbackIntentPlan(FOLDSPACE), marketingFixture("dimensional-chrome"));
  assert.ok(taught.length > 0, "shipped engine no longer reports the fixture's unbuilt promises");
  withSlateOff(() => {
    const plan = createFallbackIntentPlan(FOLDSPACE);
    assert.deepEqual(auditBriefDeliverables(plan, marketingFixture("dimensional-chrome")), []);
  });
});

test("off restores the pre-slate authoring surface: no blueprint visibility, the 16 cut, no seed-honesty rule", async () => {
  const capturedPrompt = async (): Promise<string> => {
    let systemPrompt = "";
    await authorPageDocument({
      prompt: FOLDSPACE,
      intent: createFallbackIntentPlan(FOLDSPACE),
      identity: { archetypeId: "swiss-modernist", designSystemId: "ds_switch_test", version: 1 },
    }, {
      runAgent: async (context) => {
        systemPrompt = context.systemPrompt;
        return { summary: "context capture only", toolCalls: [] };
      },
    });
    return systemPrompt;
  };
  const candidateCount = (prompt: string): number => prompt.split('"component": "').length - 1;

  const onPrompt = await capturedPrompt();
  // DataLedger is the discriminator, not Diagram: keyword scoring (base 10 + 5 a hit) can float any
  // pattern past the cut in BOTH engines — it did so for Diagram and DataFigure on this very brief —
  // but DataLedger enters only on the data section's role reason, which only the classifier creates.
  assert.ok(onPrompt.includes('"component": "DataLedger"'), "shipped engine lost deliverable-driven visibility");
  assert.ok(onPrompt.includes("A seeded DataLedger"), "shipped engine lost the seed-honesty rule");

  const offPrompt = await withSlateOffAsync(capturedPrompt);
  assert.ok(!offPrompt.includes('"component": "DataLedger"'));
  assert.ok(!offPrompt.includes("A seeded DataLedger"));
  assert.ok(candidateCount(offPrompt) <= 16, `pre-slate cut is 16, control arm retrieved ${candidateCount(offPrompt)}`);
  assert.ok(candidateCount(onPrompt) > 16, "shipped engine is being truncated by the pre-slate cut");
});
