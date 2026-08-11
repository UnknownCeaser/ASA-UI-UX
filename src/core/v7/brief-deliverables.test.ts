/**
 * A brief that promises an artifact must produce a page with somewhere to put it.
 *
 * `SECTION_SETS` is a constant per page kind, so a marketing brief demanding a live lending table got
 * navigation/hero/features/conversion/footer and the promise had nowhere to land. Its content
 * survived only as `facts` — prose in, prose out — which is the upstream half of round 10's
 * named-but-unbuilt defect.
 *
 * The classifier is deliberately narrow, and narrowness is only meaningful if it is measured. These
 * tests pin what fires and what does not across the real calibration corpus, and they include a
 * firewall around the two prompts every browser screenshot is built from: widening the lexicon into
 * those would rewrite 825 snapshots for reasons unrelated to any deliverable.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { briefDeliverables, createFallbackIntentPlan, validateIntentPlan } from "./intent.js";
import { retrieveCatalogForIntent } from "./retrieval.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { resolveSeedBlueprint } from "./seed.js";
import { resolveStyleCommitment } from "./registers.js";

/** Verbatim from `runtime.browser.test.ts`. If these ever classify, the browser suite moves. */
const BROWSER_FIXTURES = [
  "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.",
  "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.",
];

/** The r8/r10 board, with the reviewer complaint each cell drew. */
const BOARD = [
  { name: "Foldspace", prompt: "Create a marketing site for Foldspace, a desk-booking tool with floor maps, team schedules, and a free pilot.", expect: ["spatial", "tabular"] },
  { name: "Meridian Transit", prompt: "Create a marketing site for Meridian Transit, a regional rail operator sharing routes, live service status, and season ticket options.", expect: ["live-status", "spatial"] },
  { name: "Common Hours", prompt: "Publish an editorial journal for Common Hours with public-library essays, a lending-data study of one year of borrowing, and a lead investigation.", expect: ["metrics"] },
  { name: "Halcyon Audio", prompt: "Create a marketing site for Halcyon Audio, a repair shop restoring vintage amplifiers with service tiers and turnaround times.", expect: ["tabular"] },
  // Off-axis: these carry no concrete artifact, and act as the within-board control for r11.
  { name: "Night Shift", prompt: "Publish an editorial journal for Night Shift with worker interviews, a documentary profile, and a closing essay.", expect: [] },
  { name: "Common Field", prompt: BROWSER_FIXTURES[1]!, expect: [] },
  { name: "Trace North", prompt: BROWSER_FIXTURES[0]!, expect: [] },
] as const;

test("the board classifies exactly where the reviewers complained", () => {
  for (const cell of BOARD) {
    const kinds = briefDeliverables(cell.prompt).map((entry) => entry.kind);
    assert.deepEqual(kinds, [...cell.expect], `${cell.name} classified as [${kinds.join(", ")}]`);
  }
});

test("prose deliverables are not mistaken for artifacts", () => {
  // A DataLedger would misrepresent an essay. These are the words most likely to be added to the
  // lexicon by someone chasing recall, and the reason they must not be.
  for (const prose of [
    "Publish an editorial journal with durable public-life reports and a lead investigation.",
    "Publish a journal of essays, stories, and findings from the field.",
    "Create a marketing site with customer stories and a founder's note.",
  ]) {
    assert.deepEqual(briefDeliverables(prose), [], `prose brief classified: ${prose}`);
  }
});

test("the browser-suite fixtures are untouched, section for section", () => {
  // The firewall. Not merely "no deliverable" — the resulting plan's section roles must be identical
  // to the standing spine, because that is what the 825 screenshots were taken against.
  for (const prompt of BROWSER_FIXTURES) {
    assert.deepEqual(briefDeliverables(prompt), [], `a browser fixture now classifies: ${prompt}`);
    const plan = createFallbackIntentPlan(prompt);
    const expected = plan.pageKind === "marketing"
      ? ["navigation", "hero", "features", "conversion", "footer"]
      : ["navigation", "hero", "content", "footer"];
    assert.deepEqual(plan.sections.map((section) => section.role), expected);
  }
});

test("a promised artifact gets a section, and the brief's own words come with it", () => {
  const plan = createFallbackIntentPlan(BOARD[0]!.prompt);
  // Foldspace promises two artifacts on the same axis — floor maps and schedules — and both must
  // survive onto the plan. Collapsing them by role would drop one before anything could check it.
  const added = plan.sections.filter((section) => section.deliverable);
  assert.deepEqual(added.map((section) => section.deliverable!.kind), ["spatial", "tabular"]);
  assert.ok(added.every((section) => section.role === "data"));
  assert.match(added[0]!.purpose, /floor maps/, "the section does not quote the promise");
  assert.equal(added[0]!.deliverable!.phrase, "floor maps", "the promise is not carried in machine-readable form");
  assert.ok(validateIntentPlan(plan).ok, "the appended section does not validate");
  // Ids stay unique and keep the existing convention, so nothing downstream has to learn a new shape.
  assert.equal(new Set(plan.sections.map((s) => s.id)).size, plan.sections.length);
  for (const section of plan.sections) assert.match(section.id, /^section_\d{2}_[a-z]+$/);
});

test("a brief promising nothing concrete seeds the same sections as before", () => {
  // The no-op guarantee: SECTION_SETS is still the floor.
  const plan = createFallbackIntentPlan("Create a marketing site for Trace North, an observability platform.");
  assert.deepEqual(plan.sections.map((section) => section.role), ["navigation", "hero", "features", "conversion", "footer"]);
});

test("no deliverable section can ever be uncovered", () => {
  // `authorPageDocument` THROWS on an uncovered section. Widening ROLE_COMPONENTS keeps the layout
  // primitives behind the evidence components precisely so this cannot fire, in any register.
  for (const cell of BOARD) {
    const plan = createFallbackIntentPlan(cell.prompt);
    for (const profile of ARCHETYPE_PROFILES) {
      for (const register of profile.registers) {
        const result = retrieveCatalogForIntent(plan, profile.archetypeId, { registerId: register.id });
        assert.deepEqual(result.uncoveredSections, [], `${cell.name} on ${register.id}: uncovered sections`);
      }
    }
  }
});

test("a data section retrieves something that can render data, in every register", () => {
  // Scoped to a register, which is the only way authoring ever calls this: expressive recipes are
  // register-level (EXPRESSIVE_RECIPES is spread in at registers.ts:344), while `profile.recipes`
  // carries just the 14-component universal spine. The unscoped path is used only by the shadow
  // coverage preview, which reports rather than authors.
  const plan = createFallbackIntentPlan(BOARD[2]!.prompt);
  assert.ok(plan.sections.some((section) => section.role === "data"), "no data section to test");
  const evidence = ["DataLedger", "DataFigure", "StatBand", "TelemetryRail", "Diagram"];
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      const result = retrieveCatalogForIntent(plan, profile.archetypeId, { registerId: register.id });
      const names = result.candidates.map((entry) => entry.component);
      assert.ok(
        evidence.some((component) => names.includes(component)),
        `${register.id} retrieved nothing that can render data: ${names.join(", ")}`,
      );
    }
  }
});

test("a promised artifact reaches the seeded spine in every register", () => {
  // Additive: the register's own blueprint survives in full, so signatures are untouched and
  // blueprint-variety's ratchet cannot move.
  const evidence = ["DataLedger", "StatBand", "DataFigure", "TelemetryRail"];
  for (const cell of BOARD.filter((entry) => entry.expect.some((kind) => kind !== "spatial"))) {
    const plan = createFallbackIntentPlan(cell.prompt);
    const kind = plan.pageKind === "editorial" ? "editorial" : "marketing";
    for (const profile of ARCHETYPE_PROFILES) {
      for (const register of profile.registers) {
        const style = resolveStyleCommitment(register, undefined, "bias");
        const blueprint = resolveSeedBlueprint(plan, { archetypeId: profile.archetypeId, designSystemId: "d", version: 1 }, style);
        assert.ok(
          blueprint.some((component) => evidence.includes(component)),
          `${cell.name} on ${register.id}: seeded spine has nowhere to put the artifact`,
        );
        for (const component of register.layout.sectionBlueprint[kind] ?? []) {
          assert.ok(blueprint.includes(component), `${register.id} lost ${component} from its own blueprint`);
        }
      }
    }
  }
});

test("a brief promising nothing leaves the seeded spine byte-identical", () => {
  const plan = createFallbackIntentPlan(BROWSER_FIXTURES[0]!);
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      const style = resolveStyleCommitment(register, undefined, "bias");
      const blueprint = resolveSeedBlueprint(plan, { archetypeId: profile.archetypeId, designSystemId: "d", version: 1 }, style);
      assert.deepEqual([...blueprint], [...(register.layout.sectionBlueprint.marketing ?? [])], register.id);
    }
  }
});

test("a spatial promise seeds nothing, because a plan cannot be inferred from a brief", () => {
  // Diagram is author-placed by design. Seeding one could only fabricate geometry, which is the
  // failure mode this whole slate exists to remove.
  const plan = createFallbackIntentPlan("Create a marketing site for a museum with a floor map of the galleries.");
  assert.equal(plan.sections.filter((s) => s.deliverable?.kind === "spatial").length, 1);
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      const style = resolveStyleCommitment(register, undefined, "bias");
      const blueprint = resolveSeedBlueprint(plan, { archetypeId: profile.archetypeId, designSystemId: "d", version: 1 }, style);
      assert.equal(blueprint.includes("Diagram"), false, `${register.id} seeded a Diagram`);
    }
  }
});

test("createFallbackIntentPlan is still pure and synchronous", () => {
  // Three synchronous callers depend on this, and `standalone-generation.ts` documents the purity
  // assumption. The classifier must not have quietly made planning a side-effecting step.
  assert.notEqual(createFallbackIntentPlan.constructor.name, "AsyncFunction");
  const prompt = BOARD[1]!.prompt;
  assert.deepEqual(createFallbackIntentPlan(prompt), createFallbackIntentPlan(prompt));
});
