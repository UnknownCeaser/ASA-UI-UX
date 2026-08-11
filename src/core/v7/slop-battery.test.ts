/**
 * The slop battery's mechanics: each named check fires on its fixture and stays silent on the
 * healthy counterpart. Report-only wiring is the harness's job; what this file pins is that a
 * finding means what its name says.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { auditCssSlop, auditDocumentSlop } from "./slop-battery.js";
import { marketingFixture } from "./fixtures.js";
import { V7_EXPANSION_FAMILY_CSS } from "./register-expression-expansion.js";
import type { PageNode } from "./contracts.js";

function checksOf(findings: ReturnType<typeof auditDocumentSlop>): string[] {
  return findings.map((finding) => finding.check);
}

test("a FeatureGrid whose items all share one glyph is named; varied glyphs are not", () => {
  const document = marketingFixture("dimensional-chrome");
  const grid = document.nodes.find((node) => node.component === "FeatureGrid")!;
  const items = grid.props.items as { glyph?: string }[];
  assert.ok(items.length >= 3, "the fixture grid is too small to exercise the check");
  for (const item of items) item.glyph = "zap";
  assert.ok(checksOf(auditDocumentSlop(document)).includes("same-glyph-feature-grid"));
  items[0]!.glyph = "gauge";
  assert.ok(!checksOf(auditDocumentSlop(document)).includes("same-glyph-feature-grid"));
});

test("marking everything and marking nothing are both named, on boards big enough to mean it", () => {
  const document = marketingFixture("dimensional-chrome");
  document.nodes.push(
    { id: "extra_evidence", component: "Heading", componentVersion: 1, props: { text: "The evidence", level: 2 } },
    { id: "extra_detail", component: "Text", componentVersion: 1, props: { text: "A supporting movement between the claim and the close." } },
  );
  const roots = document.nodes.filter((node) => node.component !== "Navbar" && node.component !== "Footer");
  assert.ok(roots.length >= 5, "fixture too small");
  for (const node of roots) node.marks = { emphasis: "strong" };
  assert.ok(checksOf(auditDocumentSlop(document)).includes("all-sections-marked"));
  for (const node of roots) delete node.marks;
  const bare = checksOf(auditDocumentSlop(document));
  if (roots.length >= 5) assert.ok(bare.includes("no-sections-marked"));
  roots[1]!.marks = { emphasis: "strong" };
  const balanced = checksOf(auditDocumentSlop(document));
  assert.ok(!balanced.includes("all-sections-marked"));
  assert.ok(!balanced.includes("no-sections-marked"));
});

test("verbatim repeated display copy is named across nodes, short phrases are not", () => {
  const document = marketingFixture("dimensional-chrome");
  const hero = document.nodes.find((node) => node.component === "Hero")!;
  const cta = document.nodes.find((node) => node.component === "CTA")!;
  hero.props.headline = "The record that outlives the news cycle";
  cta.props.headline = "The record that outlives the news cycle";
  const findings = auditDocumentSlop(document);
  assert.ok(checksOf(findings).includes("duplicate-display-copy"));
  cta.props.headline = "Start reading tonight";
  assert.ok(!checksOf(auditDocumentSlop(document)).includes("duplicate-display-copy"));
});

test("a heading outline that skips a rung is named", () => {
  const document = marketingFixture("dimensional-chrome");
  const headings: PageNode[] = [
    { id: "h_two", component: "Heading", componentVersion: 1, props: { text: "The system", level: 2 } },
    { id: "h_five", component: "Heading", componentVersion: 1, props: { text: "A detail", level: 5 } },
  ];
  document.nodes.push(...headings);
  const findings = auditDocumentSlop(document);
  assert.ok(checksOf(findings).includes("heading-level-skip"));
  (headings[1]!.props as { level: number }).level = 3;
  assert.ok(!checksOf(auditDocumentSlop(document)).includes("heading-level-skip"));
});

test("pure black paint in css is named with its selector; the corpus count is visible", () => {
  const fixture = `.probe{color:#000}.fine{color:#0a0a0a}.also{background:#000000}`;
  const findings = auditCssSlop(fixture);
  assert.equal(findings.length, 2);
  assert.match(findings[0]!.evidence, /\.probe/);
  // Not a cleanliness pin — report-only checks do not gate the corpus — but the number is worth
  // seeing move: if a register commits to true black, its author can point here and say so.
  const corpus = auditCssSlop(V7_EXPANSION_FAMILY_CSS);
  assert.ok(Array.isArray(corpus));
});
