/**
 * anchor-resolution — a page may not promise a section it does not render.
 *
 * Round 9's board named this defect first on both reviews: nav and CTA links ("Lineup", "The
 * record") that dead-end, because authors wrote hrefs for sections nobody built. The mechanical
 * half is decidable and now gated at capture: every internal anchor must resolve to a real id in
 * the rendered DOM. The semantic half — whether a page SHOULD promise a lineup — stays with the
 * author; no deterministic check can decide what a page owes its visitors, only whether it pays
 * what it wrote down.
 *
 * Real browser, real render: this drives the actual capture pipeline, not a re-implementation.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { marketingFixture } from "./fixtures.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { captureVisualCandidatesOffline } from "./visual-evidence.js";
import type { PageDocument } from "./contracts.js";

function candidateFor(document: PageDocument) {
  const ds = resolveDesignSystem(getArchetype("dimensional-chrome")!, { id: "ds_anchor_gate", prompt: "anchor gate" });
  // diagramLabelGate report: since A4 the compiler refuses infeasible label geometry at release,
  // so the capture-side tests below need the report escape to reach the browser gate at all —
  // which is exactly the layering: the compiler is the first line, capture stays the pixel
  // authority these tests exercise.
  const compiled = compilePageDocument(document, { distinctivenessGate: "report", diagramLabelGate: "report" });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((d) => d.message).join("; "));
  return {
    candidateId: "anchor-gate",
    archetypeId: "dimensional-chrome",
    html: renderCompiledPage(compiled.page!, ds).html,
    staticAssessment: compiled.page!.distinctiveness,
    verifierRubric: [],
  };
}

test("a dead internal anchor is refused at compile, where the author can act on it", () => {
  // The round-9 shape exactly: a link that promises a section nobody built. This used to be caught
  // at capture — post-hoc and fatal to a live run. The first three live grok pages each authored a
  // bare "#" placeholder and died there, so the check moved to compile, where it is a transactional
  // refusal carrying the ids the page actually renders; capture keeps the browser-side backstop.
  const broken = marketingFixture("dimensional-chrome");
  const hero = broken.nodes.find((node) => node.component === "Hero")!;
  hero.props.primaryAction = { label: "See the lineup", href: "#lineup" };
  const compiled = compilePageDocument(broken, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, false);
  const finding = compiled.diagnostics.find((item) => item.code === "V7_CONTENT_ANCHOR_UNRESOLVED");
  assert.ok(finding, compiled.diagnostics.map((item) => item.message).join("; "));
  // The refusal must still hand back the vocabulary, now in both halves: the ids the page renders
  // and the names generated from what its sections say.
  assert.match(finding!.message, /link by section id \(/i);
  assert.match(finding!.message, /hero_main/);

  const bare = marketingFixture("dimensional-chrome");
  bare.nodes.find((node) => node.component === "Hero")!.props.primaryAction = { label: "Sheet 01", href: "#" };
  // A bare "#" is an ABSENCE, not a bad claim: the renderer degrades it to plain text and the
  // compiler warns, because refusing it discarded the copy in the same transactional call and killed
  // two live runs. Only a NAMED target the page does not render is still an error, as asserted above.
  const bareCompiled = compilePageDocument(bare, { distinctivenessGate: "report" });
  assert.equal(bareCompiled.ok, true, "an undecided link must not wedge the document");
  assert.equal(
    bareCompiled.diagnostics.find((item) => item.code === "V7_CONTENT_ANCHOR_UNRESOLVED")?.severity,
    "warning",
  );
});

test("a page whose anchors all resolve compiles and captures", async () => {
  const healthy = marketingFixture("dimensional-chrome");
  const captured = await captureVisualCandidatesOffline([candidateFor(healthy)]);
  assert.equal(captured.length, 1);
  assert.equal(captured[0]!.captures.length, 3);
});

/**
 * SVG text and the gate — the r11 blind spot.
 *
 * Range.getClientRects() returns nothing for SVG text in Chromium, so diagram labels were never
 * collected as glyphs and the one component class that draws its words shipped with no legibility
 * enforcement at all. r11's reviewers found what the gate could not: floor plans overprinting their
 * own room labels. These tests pin both halves of the fix — the renderer slides colliding labels
 * apart, and the gate now sees the ones nothing can save.
 */
function diagramDocument(
  nodes: Array<{ id: string; label: string; x: number; y: number }>,
  edges: Array<{ from: string; to: string; label?: string }> = [],
  kind = "floorplan",
): PageDocument {
  const document = marketingFixture("dimensional-chrome");
  document.nodes.push({
    id: "diagram_gate",
    component: "Diagram",
    componentVersion: 1,
    variant: kind === "route" ? "wayfinding" : "schematic",
    props: { heading: "Plan under test", kind, nodes, ...(edges.length > 0 ? { edges } : {}) },
  });
  return document;
}

test("clustered places render with labels slid apart, and capture cleanly", async () => {
  // Close enough that naive above-the-point placement collides; the greedy pass must resolve it.
  const captured = await captureVisualCandidatesOffline([candidateFor(diagramDocument([
    { id: "n_a", label: "Meter room", x: 30, y: 30 },
    { id: "n_b", label: "Riser", x: 38, y: 31 },
    { id: "n_c", label: "Stair core", x: 34, y: 36 },
  ]))]);
  assert.equal(captured.length, 1);
  assert.equal(captured[0]!.captures.length, 3);
});

test("labels nothing can separate are refused at capture — the gate can finally see them", async () => {
  // Two places at identical coordinates with long labels: all four candidate positions collide, the
  // renderer keeps the least-bad one, and the gate must refuse what a reader cannot read. Before the
  // SVG fix this captured silently, which is precisely how r11 shipped its overprinted plans.
  await assert.rejects(
    captureVisualCandidatesOffline([candidateFor(diagramDocument([
      { id: "n_a", label: "Primary switchboard room", x: 50, y: 50 },
      { id: "n_b", label: "Secondary switchboard room", x: 50, y: 50 },
      { id: "n_c", label: "Tertiary switchboard room", x: 50, y: 50 },
    ]))]),
    /glyph|overlap|clearance/i,
  );
});

test("r13c's mercury route map draws where the planner placed it", async () => {
  // The geometry that killed r13c's control mercury cell. The audit passed it and the audit was
  // right: the labels do not overlap where the planner put them. The page drew them somewhere else,
  // because `.asa-v7-diagram-node-label{text-anchor:middle}` beat the per-label presentation
  // attribute, so "Saltmere" — planned as `start` at x=24.2 — rendered centred on that coordinate
  // and put its left edge inside "Coast Line". Capture reported the overlap rect to the decimal
  // (81.3..87.7). With the stylesheet no longer overriding the attribute, this must capture clean at
  // every viewport; if it ever rejects again, placement and rendering have diverged a second time.
  const captured = await captureVisualCandidatesOffline([candidateFor(diagramDocument(
    [
      { id: "n_harborgate", label: "Harborgate", x: 4, y: 74 },
      { id: "n_saltmere", label: "Saltmere", x: 22, y: 68 },
      { id: "n_central", label: "Meridian Central", x: 48, y: 52 },
      { id: "n_eastcliff", label: "Eastcliff", x: 72, y: 60 },
      { id: "n_lanternpier", label: "Lantern Pier", x: 94, y: 66 },
      { id: "n_northfield", label: "Northfield", x: 44, y: 6 },
      { id: "n_millbrook", label: "Millbrook", x: 46, y: 28 },
      { id: "n_southdown", label: "Southdown", x: 54, y: 88 },
      { id: "n_ashvale", label: "Ashvale", x: 10, y: 18 },
      { id: "n_ferrymead", label: "Ferrymead", x: 28, y: 34 },
      { id: "n_silverbeck", label: "Silverbeck", x: 70, y: 30 },
      { id: "n_orchardend", label: "Orchard End", x: 90, y: 14 },
    ],
    [
      { from: "n_harborgate", to: "n_saltmere", label: "Coast Line" },
      { from: "n_saltmere", to: "n_central" },
      { from: "n_central", to: "n_eastcliff" },
      { from: "n_eastcliff", to: "n_lanternpier" },
      { from: "n_northfield", to: "n_millbrook", label: "Valley Line" },
      { from: "n_millbrook", to: "n_central" },
      { from: "n_central", to: "n_southdown" },
      { from: "n_ashvale", to: "n_ferrymead", label: "Orchard Line" },
      { from: "n_ferrymead", to: "n_central" },
      { from: "n_central", to: "n_silverbeck" },
      { from: "n_silverbeck", to: "n_orchardend" },
    ],
    "route",
  ))]);
  assert.equal(captured.length, 1);
  assert.equal(captured[0]!.captures.length, 3);
});
