/**
 * Brief audits — the two round-10 defect classes that were committed before or invisible to
 * authoring: the unsatisfiable brief↔register pairing, and brief facts no page stated.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { auditBriefDeliverables, auditBriefContentCoverage, auditBriefProvenance, auditBriefRegisterFit } from "./brief-audit.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { marketingFixture } from "./fixtures.js";
import { createFallbackIntentPlan } from "./intent.js";
import type { PageDocument, PageNode } from "./contracts.js";

const PHOTO_BRIEF =
  "Create a marketing site for the Meridian Coastal Survey, a public archive of 40,000 photographs of the shoreline taken across two decades.";

test("a photo-archive brief may not be paired with a register that forbids photography", () => {
  const forbidding = { id: "probe-data-register", media: ["data", "geometric", "typographic"] as const };
  const findings = auditBriefRegisterFit(PHOTO_BRIEF, forbidding);
  assert.equal(findings.length, 1);
  assert.equal(findings[0]!.need, "photographic");

  const admitting = { id: "probe-photo-register", media: ["data", "photographic"] as const };
  assert.deepEqual(auditBriefRegisterFit(PHOTO_BRIEF, admitting), []);
});

test("the bare noun counts: a brief asking for a photo series is a photographic brief", () => {
  // r6 paired "a reading-room photo series" with chrome-foundry, which admits no photographic media.
  // The audit exists to refuse exactly that and let it through, because its detector was a list of
  // the literal phrases one earlier board happened to say. All four of that cell's labels failed it.
  const forbidding = { id: "probe-data-register", media: ["data", "geometric", "typographic"] as const };
  const series = "Publish an editorial journal for Common Hours with public-library essays, a reading-room photo series, and a lead investigation.";
  const findings = auditBriefRegisterFit(series, forbidding);
  assert.equal(findings.length, 1);
  assert.equal(findings[0]!.need, "photographic");

  const chromeFoundry = ARCHETYPE_PROFILES.flatMap((profile) => profile.registers).find((register) => register.id === "chrome-foundry")!;
  assert.equal(auditBriefRegisterFit(series, chromeFoundry).length, 1);

  // A brief with no pictorial commitment stays satisfiable — the noun has to actually be there.
  const noPhotography = "Create a marketing site for Halcyon Audio, a repair shop restoring vintage amplifiers, with service tiers, turnaround times, and booking.";
  assert.deepEqual(auditBriefRegisterFit(noPhotography, forbidding), []);
});

test("fog-observatory can now legally serve the brief class it was paired with", () => {
  // Round 10's pairing was unsatisfiable: the register structurally forbade the medium its brief
  // was about. An observatory's photographs are its evidence; the admitted list says so now.
  const fog = ARCHETYPE_PROFILES.flatMap((profile) => profile.registers).find((register) => register.id === "fog-observatory")!;
  assert.deepEqual(auditBriefRegisterFit(PHOTO_BRIEF, fog), []);
});

function documentSaying(...copy: string[]): PageDocument {
  const base = marketingFixture("dimensional-chrome");
  const hero = base.nodes.find((node) => node.component === "Hero")!;
  hero.props.headline = copy.join(" ").slice(0, 200);
  return base;
}

test("every concrete brief token must be stated or declined; stating in copy satisfies directly", () => {
  const brief = "Create a marketing site for Nightshift, a festival with twenty-two artists across three stages over two days.";
  const silent = auditBriefContentCoverage(brief, documentSaying("A festival."));
  const missing = silent.map((finding) => finding.token.toLowerCase());
  assert.ok(missing.includes("nightshift"), `named entity not required: ${missing.join(", ")}`);
  assert.ok(missing.includes("twenty-two"), `number-word not required: ${missing.join(", ")}`);

  const paid = auditBriefContentCoverage(brief, documentSaying(
    "Nightshift brings twenty-two artists to three stages for two days.",
  ));
  assert.deepEqual(paid, [], JSON.stringify(paid));
});

test("a worded count is payable in digits, and a declined obligation settles the debt", () => {
  const brief = "Create a site for Corrick & Bell, a four-partner appellate practice that publishes its win record.";
  const digits = auditBriefContentCoverage(brief, documentSaying("04 partners. One docket. Corrick & Bell."));
  assert.ok(!digits.some((finding) => finding.token === "four"), JSON.stringify(digits));

  const base = documentSaying("A practice.");
  const declined: PageDocument = {
    ...base,
    content: {
      obligations: [
        { id: "ob_name", fact: "The firm is Corrick & Bell", mustInclude: ["Corrick & Bell"], coverage: { declined: "placeholder" } },
        { id: "ob_partners", fact: "Four partners", mustInclude: ["four"], coverage: { declined: "placeholder" } },
      ],
    },
  } as PageDocument;
  assert.deepEqual(auditBriefContentCoverage(brief, declined), []);
});

/**
 * Deliverable audit — the reporting half of the artifact obligation.
 *
 * The compiler enforces at release, but a release failure arrives too late to teach: the replay loop
 * feeds authors only rejection text between attempts, so anything absent from that channel is
 * invisible to the next cycle. That is how round 10's omissions survived two clean replays.
 */
function foldspacePlan() {
  return createFallbackIntentPlan("Create a marketing site for Foldspace, a desk-booking tool with floor maps, team schedules, and a free pilot.");
}

function pageWith(nodes: PageNode[] = []): PageDocument {
  const base = marketingFixture("dimensional-chrome");
  base.nodes.push(...nodes);
  return base as PageDocument;
}

const realLedger: PageNode = {
  id: "ledger_real",
  component: "DataLedger",
  componentVersion: 1,
  variant: "manifest",
  props: {
    heading: "Rooms",
    columns: ["Room", "Desks", "Bookable"],
    rows: [["East wing", "12", "Yes"], ["Quiet room", "4", "Yes"], ["Studio", "6", "No"]],
  },
};

test("a promise nothing claims is reported, naming the brief's own words", () => {
  const findings = auditBriefDeliverables(foldspacePlan(), pageWith([]));
  assert.deepEqual(findings.map((f) => [f.phrase, f.reason]), [["floor maps", "undeclared"], ["schedules", "undeclared"]]);
});

test("a promise claimed by a node that merely names it is reported as unbuilt", () => {
  const page = pageWith();
  const hero = page.nodes.find((node) => node.component === "Hero")!;
  hero.props.headline = "Floor maps for every desk.";
  page.content = { obligations: [{
    id: "ob_floor", fact: "The floor maps", kind: "artifact", mustInclude: ["floor maps"], coverage: { nodeId: hero.id },
  }] };
  const findings = auditBriefDeliverables(foldspacePlan(), page);
  assert.equal(findings.find((f) => f.phrase === "floor maps")?.reason, "unbuilt");
});

test("a promise built in a component that renders it is not reported", () => {
  const page = pageWith([realLedger]);
  page.content = { obligations: [{
    id: "ob_floor", fact: "The floor maps", kind: "artifact", mustInclude: ["floor maps"], coverage: { nodeId: realLedger.id },
  }] };
  assert.equal(auditBriefDeliverables(foldspacePlan(), page).some((f) => f.phrase === "floor maps"), false);
});

test("a declined promise is not a finding", () => {
  // Declining with a reason a reviewer can weigh is a legitimate answer to a promise the brief gave
  // no material for. Reporting it anyway would push authors to fabricate, which is worse.
  const page = pageWith();
  page.content = { obligations: [
    { id: "ob_floor", fact: "The floor maps", kind: "artifact", mustInclude: ["floor maps"], coverage: { declined: "The brief supplies no room layout to draw." } },
    { id: "ob_sched", fact: "The schedules", kind: "artifact", mustInclude: ["schedules"], coverage: { declined: "No timetable was provided." } },
  ] };
  assert.deepEqual(auditBriefDeliverables(foldspacePlan(), page), []);
});

test("a brief promising nothing concrete produces no findings at all", () => {
  const plan = createFallbackIntentPlan("Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.");
  assert.deepEqual(auditBriefDeliverables(plan, pageWith([])), []);
});

/**
 * Provenance — the direction coverage never looked: page → brief.
 *
 * r11's pages paid their artifact debts with invented monthly loan counts and fares priced from
 * nowhere, and a blinded reviewer praised the result as "real". Coverage could not see it, because
 * coverage asks whether the brief reached the page, never whether the page's numbers came from the
 * brief.
 */
const FOLDSPACE_BRIEF = "Create a marketing site for Foldspace, a desk-booking tool with floor maps, team schedules, and a free pilot.";

function ledgerPage(provenance?: "brief" | "illustrative"): PageDocument {
  const page = pageWith([{
    id: "ledger_fares",
    component: "DataLedger",
    componentVersion: 1,
    variant: "pricing",
    props: {
      heading: "Desks",
      columns: ["Bank", "Desks", "Monthly"],
      rows: [["East", "12", "$240"], ["West", "18", "$310"], ["Quiet", "24", "$180"]],
    },
  }]);
  page.content = { obligations: [{
    id: "ob_desks", fact: "Desk pricing", kind: "artifact", mustInclude: ["Desks"],
    coverage: { nodeId: "ledger_fares" }, ...(provenance ? { provenance } : {}),
  }] };
  return page;
}

test("invented numbers under a brief claim are refuted, token by token", () => {
  const findings = auditBriefProvenance(FOLDSPACE_BRIEF, ledgerPage("brief"));
  assert.equal(findings.length, 1);
  assert.equal(findings[0]!.reason, "claimed-brief");
  assert.ok(findings[0]!.tokens.includes("12") && findings[0]!.tokens.includes("$240".slice(1)) || findings[0]!.tokens.includes("240"), JSON.stringify(findings[0]!.tokens));
});

test("undeclared invented numbers are reported as a declaration demand", () => {
  const findings = auditBriefProvenance(FOLDSPACE_BRIEF, ledgerPage());
  assert.equal(findings.length, 1);
  assert.equal(findings[0]!.reason, "undeclared");
});

test("declared-illustrative substance is exempt — FPO data, declared, is the honest form", () => {
  assert.deepEqual(auditBriefProvenance(FOLDSPACE_BRIEF, ledgerPage("illustrative")), []);
});

test("numbers the brief itself supplies are traced and pass", () => {
  const brief = "Create a marketing site for Foldspace, a desk-booking tool with 54 desks across 3 banks, floor maps, and a free pilot.";
  const page = pageWith([{
    id: "ledger_real",
    component: "DataLedger",
    componentVersion: 1,
    variant: "manifest",
    props: { heading: "Capacity", columns: ["What", "Count", "Where"], rows: [["Desks", "54", "All banks"], ["Banks", "3", "Level 3"], ["Pilot", "Free", "Now"]] },
  }]);
  page.content = { obligations: [{
    id: "ob_cap", fact: "Capacity", kind: "artifact", mustInclude: ["Desks"],
    coverage: { nodeId: "ledger_real" }, provenance: "brief",
  }] };
  assert.deepEqual(auditBriefProvenance(brief, page), []);
});

test("scaffold ordinals are not treated as claims", () => {
  const page = pageWith([{
    id: "ledger_index",
    component: "DataLedger",
    componentVersion: 1,
    variant: "manifest",
    props: { heading: "Index", columns: ["No", "Subject", "Kind"], rows: [["01", "Essays", "Prose"], ["02", "Study", "Data"], ["03", "Lead", "Prose"]] },
  }]);
  page.content = { obligations: [{
    id: "ob_idx", fact: "Contents", kind: "artifact", mustInclude: ["Index"], coverage: { nodeId: "ledger_index" }, provenance: "brief",
  }] };
  assert.deepEqual(auditBriefProvenance(FOLDSPACE_BRIEF, page), []);
});
