/**
 * A component on the page must be a component the author can author.
 *
 * Retrieval scored only what a SECTION ROLE named, and no role names an evidence component, so a
 * `pattern` with no reason scored exactly 10 and the `score <= 10` cut dropped it. Meanwhile the seed
 * places the register's whole blueprint. The two disagreed, and round 10 is the bill: on
 * `chrome-foundry-editorial` the page shipped a seeded DataLedger reading
 *
 *     Index │ Subject
 *       01  │ Public-library essays.
 *       02  │ A lending-data study of one year of borrowing.
 *
 * — an index of the brief's own noun phrases. The author never saw DataLedger in `getCatalog`, and
 * could not even re-variant it, because the setVariant union is built from these same candidates.
 * Both blinded reviewers independently read the result as naming a deliverable that was never shown;
 * Reviewer A's sentence was "no actual lending data anywhere despite that being a named requirement".
 *
 * The first test below is the one that would have caught it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { retrieveCatalogForIntent } from "./retrieval.js";
import { createFallbackIntentPlan } from "./intent.js";
import { authorPageDocument } from "./authoring-session.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { createPageSeedDocument } from "./seed.js";
import { resolveStyleCommitment } from "./registers.js";

const MARKETING =
  "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.";
const EDITORIAL =
  "Publish an editorial journal for Common Hours with public-library essays, a lending-data study of one year of borrowing, and a lead investigation.";

const KINDS = [
  { pageKind: "marketing", prompt: MARKETING },
  { pageKind: "editorial", prompt: EDITORIAL },
] as const;

test("every component a register's blueprint places is retrievable, with the schema needed to author it", () => {
  // Being named in the catalog is not enough: without propsSchema the author cannot fill the node,
  // and without an example it has no idea what belongs there. Both are what the r10 authors lacked.
  const missing: string[] = [];
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      for (const { pageKind, prompt } of KINDS) {
        const blueprint = register.layout.sectionBlueprint[pageKind] ?? [];
        const plan = { ...createFallbackIntentPlan(prompt), pageKind };
        const result = retrieveCatalogForIntent(plan, profile.archetypeId, {
          registerId: register.id,
          blueprintComponents: blueprint,
        });
        for (const component of blueprint) {
          if (!V7_COMPONENT_CATALOG.get(component)) continue;
          const candidate = result.candidates.find((entry) => entry.component === component);
          if (!candidate) {
            missing.push(`${register.id}/${pageKind}: ${component} absent`);
            continue;
          }
          const props = Object.keys((candidate.propsSchema as { properties?: object }).properties ?? {});
          if (props.length === 0) missing.push(`${register.id}/${pageKind}: ${component} has no propsSchema`);
          if (candidate.examples.length === 0) missing.push(`${register.id}/${pageKind}: ${component} has no example`);
        }
      }
    }
  }
  assert.deepEqual(missing, [], `blueprint components the author cannot author:\n${missing.slice(0, 12).join("\n")}`);
});

test("the r10 cell that failed now surfaces its ledger", () => {
  // The specific regression, pinned by name so a future scoring change cannot quietly undo it.
  const profile = ARCHETYPE_PROFILES.find((entry) => entry.archetypeId === "dimensional-chrome")!;
  const register = profile.registers.find((entry) => entry.id === "chrome-foundry")!;
  const blueprint = register.layout.sectionBlueprint.editorial;
  assert.ok(blueprint.includes("DataLedger"), "chrome-foundry no longer seeds a DataLedger; re-pick the cell");

  const plan = { ...createFallbackIntentPlan(EDITORIAL), pageKind: "editorial" as const };
  const before = retrieveCatalogForIntent(plan, profile.archetypeId, { registerId: register.id });
  const after = retrieveCatalogForIntent(plan, profile.archetypeId, {
    registerId: register.id,
    blueprintComponents: blueprint,
  });

  // The ledger now reaches the author by two independent routes — this brief classifies as a metrics
  // deliverable, so a `data` section names it, AND the blueprint places it. Belt and braces is the
  // intent; assert the outcome rather than one mechanism.
  const ledger = after.candidates.find((entry) => entry.component === "DataLedger");
  assert.ok(ledger, "DataLedger is on the page and still not retrievable");
  const props = Object.keys((ledger.propsSchema as { properties?: object }).properties ?? {});
  assert.ok(props.includes("columns") && props.includes("rows"), "the ledger arrived without the props that carry data");
  assert.ok(ledger.variants.length > 1, "the ledger arrived with no variant choice");

  // The blueprint route on its own is what this file exists for, so measure it where the role route
  // cannot help: components this register places that NO section role has ever named. Without the
  // blueprint reason they score 10 and are cut, which is precisely the round-10 failure.
  const roleBlind = blueprint.filter((component) => !before.candidates.some((entry) => entry.component === component));
  assert.ok(
    roleBlind.length > 0,
    "every blueprint component is now role-reachable; this test no longer measures the blueprint route",
  );
  for (const component of roleBlind) {
    assert.ok(
      after.candidates.some((entry) => entry.component === component),
      `${component} is placed on the page and reachable by no route at all`,
    );
  }
});

test("raising the candidate cap only ever adds", () => {
  // The old default of 16 was a silent truncation, not a ceiling: the worst brief scores 23 candidates,
  // so primitives an author needs were being evicted by furniture. Nothing may be lost by removing it.
  for (const profile of ARCHETYPE_PROFILES) {
    for (const { pageKind, prompt } of KINDS) {
      const plan = { ...createFallbackIntentPlan(prompt), pageKind };
      const capped = retrieveCatalogForIntent(plan, profile.archetypeId, { limit: 16 });
      const uncapped = retrieveCatalogForIntent(plan, profile.archetypeId);
      const names = new Set(uncapped.candidates.map((entry) => entry.component));
      for (const entry of capped.candidates) {
        assert.ok(names.has(entry.component), `${profile.archetypeId}/${pageKind} lost ${entry.component}`);
      }
      assert.ok(uncapped.candidates.length >= capped.candidates.length);
    }
  }
});

test("a seeded evidence node is re-variantable, and the prompt says its rows are a placeholder", async () => {
  // End to end through the real runAgent seam: retrieval is worthless if the prompt drops it, and a
  // visible ledger the author is told nothing about is how the r10 pages read as finished.
  const archetypeId = "dimensional-chrome";
  const archetype = getArchetype(archetypeId)!;
  const registerId = "chrome-foundry";
  resolveDesignSystem(archetype, { id: "ds_catalog_visibility", prompt: EDITORIAL });

  let systemPrompt = "";
  let variantTargets: string[] = [];
  await authorPageDocument({
    prompt: EDITORIAL,
    intent: { ...createFallbackIntentPlan(EDITORIAL), pageKind: "editorial" },
    identity: { archetypeId, designSystemId: "ds_catalog_visibility", version: 1 },
    styleIntent: { archetypeId, registerId },
    styleSelectionMode: "lock",
    styleSelectionSource: "bias",
  }, {
    runAgent: async (context) => {
      systemPrompt = context.systemPrompt;
      const setVariant = context.tools.find((tool) => tool.name === "setVariant");
      const schema = setVariant?.parameters as { anyOf?: Array<{ properties?: { nodeId?: { const?: string } } }> };
      variantTargets = (schema?.anyOf ?? [])
        .map((member) => member.properties?.nodeId?.const)
        .filter((id): id is string => typeof id === "string");
      return { summary: "context capture only", toolCalls: [] };
    },
  });

  assert.ok(systemPrompt.length > 0, "no system prompt was captured");
  assert.match(
    systemPrompt,
    /index of your own brief, not data/,
    "the seed-honesty rule is gone; a seeded ledger reads as finished again",
  );
  assert.match(systemPrompt, /"component": "DataLedger"/, "the prompt's catalog block omits the ledger on the page");

  // The seeded ledger itself must be addressable. Before the fix its recipe was unreachable, so it was
  // omitted from this union entirely and the author could not change its grammar even having seen it.
  // Same style the session commits, or the seed resolves a different register and places no ledger.
  const register = ARCHETYPE_PROFILES.find((entry) => entry.archetypeId === archetypeId)!
    .registers.find((entry) => entry.id === registerId)!;
  const seed = createPageSeedDocument(
    { ...createFallbackIntentPlan(EDITORIAL), pageKind: "editorial" },
    { archetypeId, designSystemId: "ds_catalog_visibility", version: 1 },
    resolveStyleCommitment(register, undefined, "bias"),
  );
  const ledgerNode = seed.nodes.find((node) => node.component === "DataLedger")?.id;
  assert.ok(ledgerNode, "the seed no longer places a ledger on this cell; re-pick the fixture");
  assert.ok(
    variantTargets.includes(ledgerNode),
    `the seeded ledger ${ledgerNode} is not re-variantable; targets were ${variantTargets.join(", ")}`,
  );
});
