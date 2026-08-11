/**
 * Content obligations — the anchor-resolution doctrine applied to content.
 *
 * Round 10's boards failed pages for facts the briefs promised and the pages never stated: no
 * dates, no artist names, no win record. Nothing upstream of the blinded reviewers could catch it
 * because the document carried no representation of what the page owed. WHAT is owed stays a
 * judgment — an obligation may be declined with a reason a reviewer can weigh — but a declared
 * obligation is a debt whose payment is decidable: every mustInclude literal must appear in the
 * covering node's own copy.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compilePageDocument } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import { AuthoringSession, createAuthoringTools } from "./authoring-session.js";
import { createFallbackIntentPlan } from "./intent.js";
import { retrieveCatalogForIntent } from "./retrieval.js";
import type { ContentObligation, PageDocument, PageNode } from "./contracts.js";

function documentOwing(coverage: ContentObligation["coverage"], mustInclude: string[]): PageDocument {
  const base = marketingFixture("dimensional-chrome");
  const hero = base.nodes.find((node) => node.component === "Hero")!;
  hero.props.headline = "One lamp, repaired for ten years.";
  return {
    ...base,
    content: {
      obligations: [{ id: "ob_guarantee", fact: "Ten-year repair guarantee", mustInclude, coverage }],
    },
  } as PageDocument;
}

const heroId = (document: PageDocument): string => document.nodes.find((node) => node.component === "Hero")!.id;
const codes = (result: ReturnType<typeof compilePageDocument>) => result.diagnostics.map((item) => item.code);

test("a paid obligation compiles; the same debt unpaid is refused", () => {
  const paid = documentOwing({ nodeId: heroId(marketingFixture("dimensional-chrome")) }, ["ten years"]);
  const paidResult = compilePageDocument(paid, { distinctivenessGate: "report" });
  assert.equal(paidResult.ok, true, paidResult.diagnostics.map((item) => item.message).join("; "));

  const unpaid = documentOwing({ nodeId: heroId(marketingFixture("dimensional-chrome")) }, ["two weeks"]);
  const unpaidResult = compilePageDocument(unpaid, { distinctivenessGate: "report" });
  assert.equal(unpaidResult.ok, false);
  assert.ok(codes(unpaidResult).includes("V7_CONTENT_OBLIGATION_UNPAID"));
});

test("a declined obligation is not a defect — the reason is the reviewer's to weigh", () => {
  const declined = documentOwing({ declined: "The brief names no artists; inventing a lineup would be a fabrication." }, ["artist names"]);
  const result = compilePageDocument(declined, { distinctivenessGate: "report" });
  assert.equal(result.ok, true, result.diagnostics.map((item) => item.message).join("; "));
});

test("an obligation may not name a node that does not exist", () => {
  const orphan = documentOwing({ nodeId: "node_nowhere" }, ["ten years"]);
  const result = compilePageDocument(orphan, { distinctivenessGate: "report" });
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes("V7_CONTENT_OBLIGATION_UNKNOWN_NODE"));
});

test("report mode keeps an unpaid debt visible without wedging incremental authoring", () => {
  // Under enforce, two outstanding debts could never be paid one transactional operation at a
  // time; mutations therefore report, and release compilation enforces.
  const unpaid = documentOwing({ nodeId: heroId(marketingFixture("dimensional-chrome")) }, ["two weeks"]);
  const result = compilePageDocument(unpaid, { distinctivenessGate: "report", contentObligationGate: "report" });
  assert.equal(result.ok, true);
  const warning = result.diagnostics.find((item) => item.code === "V7_CONTENT_OBLIGATION_UNPAID");
  assert.equal(warning?.severity, "warning");
});

test("the authoring surface can declare debts before the copy that pays them exists", async () => {
  const session = new AuthoringSession(marketingFixture());
  const plan = createFallbackIntentPlan("A marketing page for a one-lamp workshop");
  const bundle = createAuthoringTools(session, retrieveCatalogForIntent(plan, "swiss-modernist"), []);
  const inventory = bundle.tools.find((candidate) => candidate.name === "setContentInventory")!;
  const setProps = bundle.tools.find((candidate) => candidate.name === "setProps")!;
  const hero = session.snapshot().nodes.find((node) => node.component === "Hero")!;

  const declared = await inventory.execute("op_1", {
    obligations: [{ id: "ob_lead_time", fact: "Two-week lead time", mustInclude: ["two weeks"], coverage: { nodeId: hero.id } }],
  });
  const declaredText = declared.content[0]?.type === "text" ? declared.content[0].text : "";
  assert.doesNotMatch(declaredText, /V7_OPERATION_REJECTED/, "declaring an unpaid debt must not wedge the session");
  assert.match(declaredText, /V7_CONTENT_OBLIGATION_UNPAID/, "the outstanding debt must be visible to the author");

  const paidOp = await setProps.execute("op_2", { nodeId: hero.id, props: { headline: "Two weeks from order to bench." } });
  assert.doesNotMatch(paidOp.content[0]?.type === "text" ? paidOp.content[0].text : "", /V7_OPERATION_REJECTED/);

  const release = compilePageDocument(session.snapshot(), { distinctivenessGate: "report" });
  assert.equal(release.ok, true, release.diagnostics.map((item) => item.message).join("; "));
});

test("a slot child can pay an obligation, because that is where an authored figure's words are", () => {
  // Two authors in two rounds built a nested figure (a Stack holding a heading, a lede, and images)
  // and pointed coverage at the child carrying the phrase. Coverage asks where the words are, and a
  // caption inside a composed figure is a legitimate place for them.
  const document = marketingFixture("swiss-modernist");
  document.nodes.push({
    id: "figure_main",
    component: "Stack",
    componentVersion: 1,
    props: { gap: "md", align: "start" },
    slots: {
      children: [{
        id: "figure_intro",
        component: "Text",
        componentVersion: 1,
        props: { text: "The documentary photo sequence was shot across two overnight closures." },
      }],
    },
  });
  document.content = { obligations: [{
    id: "ob_sequence",
    fact: "The edition carries a documentary photo sequence",
    mustInclude: ["documentary photo sequence"],
    coverage: { nodeId: "figure_intro" },
  }] };
  const paid = compilePageDocument(document);
  assert.equal(paid.ok, true, JSON.stringify(paid.diagnostics));

  // The container itself holds no copy, so naming it still fails — and says so as an unpaid debt
  // rather than an unknown node, which is the actionable distinction.
  document.content = { obligations: [{
    id: "ob_sequence",
    fact: "The edition carries a documentary photo sequence",
    mustInclude: ["documentary photo sequence"],
    coverage: { nodeId: "figure_main" },
  }] };
  const container = compilePageDocument(document);
  assert.equal(container.ok, false);
  assert.ok(container.diagnostics.some((item) => item.code === "V7_CONTENT_OBLIGATION_UNPAID"));
  assert.ok(!container.diagnostics.some((item) => item.code === "V7_CONTENT_OBLIGATION_UNKNOWN_NODE"));
});

test("a container-covered obligation names the child that actually carries the words", () => {
  // The r13 shape verbatim: coverage on the Stack, literal in the Text child. The rule is
  // deliberate (the pin above); what was missing was a path from the message to the fix — the
  // author had every call accepted and learned only at release that the container never pays.
  const document = marketingFixture("swiss-modernist");
  document.nodes.push({
    id: "figure_main",
    component: "Stack",
    componentVersion: 1,
    props: { gap: "md", align: "start" },
    slots: {
      children: [{
        id: "figure_intro",
        component: "Text",
        componentVersion: 1,
        props: { text: "The documentary photo sequence was shot across two overnight closures." },
      }],
    },
  });
  document.content = { obligations: [{
    id: "ob_sequence",
    fact: "The edition carries a documentary photo sequence",
    mustInclude: ["documentary photo sequence"],
    coverage: { nodeId: "figure_main" },
  }] };
  const result = compilePageDocument(document);
  assert.equal(result.ok, false);
  const unpaid = result.diagnostics.find((item) => item.code === "V7_CONTENT_OBLIGATION_UNPAID");
  assert.ok(unpaid, "no UNPAID diagnostic");
  assert.match(unpaid.message, /container/);
  assert.match(unpaid.message, /figure_intro/, "the message does not name the child that carries the words");

  // When no child carries the words either, the message states the container rule instead of
  // pointing at a child that does not exist.
  document.content = { obligations: [{
    id: "ob_sequence",
    fact: "The edition carries a documentary photo sequence",
    mustInclude: ["a phrase no node states"],
    coverage: { nodeId: "figure_main" },
  }] };
  const missing = compilePageDocument(document);
  const stated = missing.diagnostics.find((item) => item.code === "V7_CONTENT_OBLIGATION_UNPAID");
  assert.ok(stated, "no UNPAID diagnostic for the missing literal");
  assert.match(stated.message, /children's words never count/);
  assert.doesNotMatch(stated.message, /figure_intro/);
});

/**
 * Artifact obligations — the same doctrine applied to a debt the page owes as a THING.
 *
 * Literals cannot carry that bar. Round 10's Common Hours page satisfied its lending-data debt with
 * a two-column table whose second column restated the brief's own sentences, and Reviewer A wrote
 * "no actual lending data anywhere despite that being a named requirement". The mustInclude literals
 * were all present. Naming the deliverable paid for it.
 */
function documentOwingArtifact(node: PageNode, mustInclude: string[], provenance?: "brief" | "illustrative"): PageDocument {
  const base = marketingFixture("dimensional-chrome");
  base.nodes.push(node);
  return {
    ...base,
    content: {
      obligations: [{
        id: "ob_lending",
        fact: "A year of lending figures",
        kind: "artifact",
        mustInclude,
        coverage: { nodeId: node.id },
        // Since the r13 flip an undeclared artifact refuses at release, so fixtures probing OTHER
        // rules declare; the provenance tests below pass nothing on purpose.
        ...(provenance ? { provenance } : {}),
      }],
    },
  } as PageDocument;
}

const ledger = (id: string, columns: string[], rows: string[][]): PageNode => ({
  id,
  component: "DataLedger",
  componentVersion: 1,
  variant: "manifest",
  props: { heading: "Lending", columns, rows },
});

test("an artifact debt is not paid by copy that names it", () => {
  // The r10 defect as a unit test: the literal is right there in the headline, and the page still
  // owes a table it never built.
  const base = marketingFixture("dimensional-chrome");
  const hero = base.nodes.find((node) => node.component === "Hero")!;
  hero.props.headline = "A year of lending figures.";
  const document = {
    ...base,
    content: {
      obligations: [{
        id: "ob_lending",
        fact: "A year of lending figures",
        kind: "artifact",
        mustInclude: ["lending figures"],
        coverage: { nodeId: hero.id },
      }],
    },
  } as PageDocument;
  const result = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes("V7_CONTENT_OBLIGATION_UNBUILT"));
  // And specifically NOT unpaid — the literals were satisfied. The two bars are independent.
  assert.equal(codes(result).includes("V7_CONTENT_OBLIGATION_UNPAID"), false);
});

test("the engine's own placeholder ledger cannot settle an artifact debt", () => {
  // The anti-gaming assertion. This is the exact shape the seed generates — two columns, an index of
  // the brief's phrases — and the literal appears in it, so the statement bar would pass.
  const placeholder = ledger("ledger_seedish", ["Index", "Subject"], [
    ["01", "Public-library essays."],
    ["02", "A lending-data study of one year of borrowing."],
    ["03", "A lead investigation."],
    ["04", "Common Hours."],
  ]);
  const result = compilePageDocument(
    documentOwingArtifact(placeholder, ["lending-data"]),
    { distinctivenessGate: "report" },
  );
  assert.equal(result.ok, false, "the seed's own placeholder settled an artifact debt");
  const unbuilt = result.diagnostics.find((item) => item.code === "V7_CONTENT_OBLIGATION_UNBUILT");
  assert.ok(unbuilt, "no UNBUILT diagnostic");
  assert.match(unbuilt.message, /2-column/, "the diagnostic does not name what is short");
});

test("a real table settles it", () => {
  const real = ledger("ledger_real", ["Month", "Borrowed", "Returned late"], [
    ["January", "1,204", "38"],
    ["February", "1,111", "29"],
    ["March", "1,388", "41"],
  ]);
  const result = compilePageDocument(documentOwingArtifact(real, ["Borrowed"], "illustrative"), { distinctivenessGate: "report" });
  assert.ok(result.ok, `a real table was refused: ${result.diagnostics.filter((d) => d.severity === "error").map((d) => d.message).join("; ")}`);
});

test("report mode keeps an unbuilt artifact visible without wedging authoring", () => {
  // Same split the unpaid bar uses: a debt declared before the thing exists must not make the next
  // operation impossible, but release still enforces.
  const placeholder = ledger("ledger_thin", ["Index", "Subject"], [["01", "Lending."], ["02", "More."]]);
  const result = compilePageDocument(
    documentOwingArtifact(placeholder, ["Lending"]),
    { distinctivenessGate: "report", contentObligationGate: "report" },
  );
  assert.ok(result.ok);
  const unbuilt = result.diagnostics.find((item) => item.code === "V7_CONTENT_OBLIGATION_UNBUILT");
  assert.equal(unbuilt?.severity, "warning");
});

test("an obligation with no kind behaves exactly as it did before", () => {
  // The compatibility guarantee for every persisted document: absent means statement.
  const document = documentOwing({ nodeId: heroId(marketingFixture("dimensional-chrome")) }, ["ten years"]);
  const withHero = { ...document };
  withHero.content = { obligations: [{ ...document.content!.obligations[0]!, coverage: { nodeId: heroId(withHero) } }] };
  const result = compilePageDocument(withHero, { distinctivenessGate: "report" });
  assert.ok(result.ok, "a statement obligation on a Hero stopped compiling");
  assert.equal(codes(result).includes("V7_CONTENT_OBLIGATION_UNBUILT"), false);
});

test("a Diagram settles a spatial debt only once it plots a plan", () => {
  const thin: PageNode = {
    id: "diagram_thin",
    component: "Diagram",
    componentVersion: 1,
    variant: "schematic",
    props: {
      heading: "Ground floor",
      kind: "floorplan",
      nodes: [
        { id: "n_a", label: "Desks", x: 20, y: 30 },
        { id: "n_b", label: "Entry", x: 45, y: 85 },
        { id: "n_c", label: "Quiet room", x: 70, y: 25 },
      ],
    },
  };
  assert.ok(compilePageDocument(documentOwingArtifact(thin, ["Desks"], "illustrative"), { distinctivenessGate: "report" }).ok);
});

test("an artifact debt with no provenance reports during authoring and refuses at release", () => {
  // Flipped onto the gate after r13: every fresh author on both arms declared provenance
  // unprompted, and the retrospective rounds the old warning-only stance protected are dead per
  // r12. Mutations still report — incremental authoring must never wedge on a debt the author is
  // one call away from declaring.
  const real = ledger("ledger_prov", ["Month", "Borrowed", "Returned"], [
    ["January", "1,204", "38"], ["February", "1,111", "29"], ["March", "1,388", "41"],
  ]);
  const reported = compilePageDocument(documentOwingArtifact(real, ["Borrowed"]), { distinctivenessGate: "report", contentObligationGate: "report" });
  assert.ok(reported.ok, "report mode must keep an undeclared artifact obligation compiling");
  assert.equal(reported.diagnostics.find((item) => item.code === "V7_CONTENT_PROVENANCE_UNDECLARED")?.severity, "warning");

  const released = compilePageDocument(documentOwingArtifact(real, ["Borrowed"]), { distinctivenessGate: "report" });
  assert.equal(released.ok, false, "release must refuse an undeclared artifact obligation");
  assert.equal(released.diagnostics.find((item) => item.code === "V7_CONTENT_PROVENANCE_UNDECLARED")?.severity, "error");
});

test("declared-illustrative substance is stamped into the compiled page and its manifest", () => {
  const real = ledger("ledger_fpo", ["Month", "Borrowed", "Returned"], [
    ["January", "1,204", "38"], ["February", "1,111", "29"], ["March", "1,388", "41"],
  ]);
  const document = documentOwingArtifact(real, ["Borrowed"]);
  document.content = { obligations: [{ ...document.content!.obligations[0]!, provenance: "illustrative" }] };
  const result = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.ok(result.ok);
  assert.deepEqual(result.page!.illustrativeNodeIds, ["ledger_fpo"]);
  const flat = (nodes: readonly { id: string; provenance?: string; slots: Record<string, readonly never[]> }[]): { id: string; provenance?: string }[] =>
    nodes.flatMap((node) => [node, ...flat(Object.values(node.slots).flat() as never)]);
  assert.equal(flat(result.page!.nodes as never).find((node) => node.id === "ledger_fpo")?.provenance, "illustrative");
  assert.equal(result.diagnostics.some((item) => item.code === "V7_CONTENT_PROVENANCE_UNDECLARED"), false);
});
