/**
 * Round 10's reviewers named four missing deliverables and two were spatial — "no floor map, no route
 * map, no live-status display despite those being the explicit deliverables". Nothing in the catalog
 * could render either honestly: SceneField is a generative field with a semantic seed, not a plan.
 * A brief promising a floor plan therefore had no truthful destination, and describing one in prose
 * was the author's only remaining move.
 *
 * `Diagram` is that destination. These tests pin the two properties that make it worth having: it is
 * reachable from every register, and its output is deterministic authored geometry rather than
 * anything generated.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { compilePageDocument } from "./compiler.js";
import { renderToString } from "preact-render-to-string";
import { createPageVNode, renderV7Css } from "./renderer-preact.js";
import { createPageSeedDocument } from "./seed.js";
import { resolveStyleCommitment } from "./registers.js";
import { createFallbackIntentPlan } from "./intent.js";
import { applyAuthoringOperation } from "./authoring-operations.js";
import { auditDiagramLabels, conservativeTextWidth, EDGE_LABEL_SIZE } from "./diagram-layout.js";
import { previewDesignSystem } from "./preview-design-system.js";
import { surfaceOverriddenComponents } from "./mark-legibility.js";
import type { PageNode } from "./contracts.js";

const PROMPT =
  "Create a marketing site for Foldspace, a desk-booking tool with floor maps, team schedules, and a free pilot.";

const FLOORPLAN: PageNode = {
  id: "diagram_floor",
  component: "Diagram",
  componentVersion: 1,
  variant: "schematic",
  props: {
    heading: "Ground floor",
    kind: "floorplan",
    nodes: [
      { id: "n_desks", label: "Desks 1-12", x: 20, y: 30 },
      { id: "n_quiet", label: "Quiet room", x: 70, y: 25 },
      { id: "n_entry", label: "Entry", x: 45, y: 85 },
    ],
    edges: [{ from: "n_entry", to: "n_desks" }, { from: "n_entry", to: "n_quiet" }],
    regions: [{ id: "r_east", label: "East wing", x: 55, y: 10, w: 40, h: 40 }],
  },
};

function documentWithDiagram(archetypeId: string, registerId: string) {
  const profile = ARCHETYPE_PROFILES.find((entry) => entry.archetypeId === archetypeId)!;
  const register = profile.registers.find((entry) => entry.id === registerId)!;
  const seed = createPageSeedDocument(
    createFallbackIntentPlan(PROMPT),
    { archetypeId, designSystemId: `ds_diagram_${archetypeId}`, version: 1 },
    resolveStyleCommitment(register, undefined, "bias"),
  );
  return applyAuthoringOperation(seed, { type: "addNode", node: structuredClone(FLOORPLAN) });
}

test("Diagram is in the catalog and reachable from every one of the 96 registers", () => {
  const definition = V7_COMPONENT_CATALOG.get("Diagram");
  assert.ok(definition, "Diagram is not in the catalog");
  assert.ok(definition.story.examples.length > 0, "Diagram has no example to author from");

  let registers = 0;
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      registers += 1;
      const recipe = register.recipes["Diagram"];
      assert.ok(recipe, `${register.id} has no Diagram recipe`);
      assert.ok(recipe.allowedVariants.includes(recipe.defaultVariant));
    }
  }
  // A spatial deliverable can land on any brief, so a register that cannot draw one would just move
  // the r10 defect rather than remove it.
  assert.equal(registers, 96, "the register count moved; re-check that Diagram still reaches all of them");
});

test("a floor plan compiles and renders as authored geometry", () => {
  const added = documentWithDiagram("swiss-modernist", "basel-severe");
  assert.ok(added.ok, `addNode rejected the diagram: ${added.diagnostics.map((d) => d.message).join("; ")}`);

  const compiled = compilePageDocument(added.document!, { distinctivenessGate: "report" });
  assert.ok(compiled.ok, `compile failed: ${compiled.diagnostics.filter((d) => d.severity === "error").map((d) => d.message).join("; ")}`);

  const html = renderToString(createPageVNode(compiled.page!, []));
  // The authored coordinates must survive to the drawing; a plan whose points were recomputed
  // somewhere in the pipeline is no longer the plan the author authored.
  assert.match(html, /viewBox="0 0 100 100"/, "no diagram canvas rendered");
  assert.match(html, /cx="20"/, "an authored node coordinate did not reach the SVG");
  assert.match(html, /Quiet room/, "a node label is missing from the output");
  assert.match(html, /East wing/, "a region label is missing from the output");
  assert.match(html, /role="img"/, "the drawing is not exposed as an image");
});

test("label placement is byte-identical to the pre-extraction renderer", () => {
  // Written BEFORE placeLabel moved into diagram-layout.ts, with values generated from HEAD. The
  // module must reproduce the renderer's historical placement exactly — the compiler audits the
  // positions the renderer WILL choose, and any drift voids that soundness argument. Together with
  // the determinism test below this makes the extraction provably inert.
  const added = documentWithDiagram("swiss-modernist", "basel-severe");
  const html = renderToString(
    createPageVNode(compilePageDocument(added.document!, { distinctivenessGate: "report" }).page!, []),
  );
  for (const pinned of [
    '<text x="56.5" y="14" class="asa-v7-diagram-region-label">East wing</text>',
    '<text x="20" y="27.4" text-anchor="middle" class="asa-v7-diagram-node-label">Desks 1-12</text>',
    '<text x="70" y="22.4" text-anchor="middle" class="asa-v7-diagram-node-label">Quiet room</text>',
    '<text x="45" y="82.4" text-anchor="middle" class="asa-v7-diagram-node-label">Entry</text>',
  ]) {
    assert.ok(html.includes(pinned), `placement drifted from the pinned output: ${pinned}`);
  }
});

test("the same document always draws the same plan", () => {
  // Determinism is the whole claim: authored geometry, no solver, no randomness.
  const first = documentWithDiagram("swiss-modernist", "basel-severe");
  const second = documentWithDiagram("swiss-modernist", "basel-severe");
  const render = (doc: typeof first) =>
    renderToString(createPageVNode(compilePageDocument(doc.document!, { distinctivenessGate: "report" }).page!, []));
  assert.equal(render(first), render(second));
});

test("an edge naming a node that does not exist is dropped, not drawn to the origin", () => {
  // Drawing it would put a line to the plan's top-left corner, which reads as a real connection.
  const seed = documentWithDiagram("swiss-modernist", "basel-severe").document!;
  const broken = structuredClone(FLOORPLAN);
  (broken.props as { edges: Array<{ from: string; to: string }> }).edges = [{ from: "n_entry", to: "n_missing" }];
  broken.id = "diagram_broken";
  const added = applyAuthoringOperation(seed, { type: "addNode", node: broken });
  assert.ok(added.ok);
  const html = renderToString(
    createPageVNode(compilePageDocument(added.document!, { distinctivenessGate: "report" }).page!, []),
  );
  const dangling = html.match(/<line[^>]*x2="0"[^>]*y2="0"/);
  assert.equal(dangling, null, "a dangling edge was drawn to the origin");
});

test("a plan with fewer than three places is refused", () => {
  // Two points are a caption with a line through it. The artifact obligation gate reads the same
  // number, so the floor lives in the schema rather than only in the check.
  const seed = documentWithDiagram("swiss-modernist", "basel-severe").document!;
  const thin = structuredClone(FLOORPLAN);
  thin.id = "diagram_thin";
  (thin.props as { nodes: unknown[] }).nodes = [
    { id: "n_a", label: "A", x: 10, y: 10 },
    { id: "n_b", label: "B", x: 90, y: 90 },
  ];
  const added = applyAuthoringOperation(seed, { type: "addNode", node: thin });
  assert.equal(added.ok, false, "a two-point diagram was accepted");
});

test("Diagram is never seeded", () => {
  // The seed pre-filling an evidence component from brief phrases is exactly what produced r10's
  // restated-noun ledgers. A diagram's geometry cannot be inferred from a brief at all, so seeding
  // one could only ever fabricate a plan.
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      for (const pageKind of ["marketing", "editorial"] as const) {
        assert.equal(
          (register.layout.sectionBlueprint[pageKind] ?? []).includes("Diagram"),
          false,
          `${register.id}/${pageKind} seeds a Diagram`,
        );
      }
    }
  }
});

test("the places are named for assistive tech without a second layout box", () => {
  // role="img" hides the inner <text> from a screen reader, so the places have to be named some
  // other way. The first attempt was a visually-hidden <ul> — a 1px clipped box whose <li> glyphs
  // rendered outside their own ancestor, which the capture gate refused as glyph-ancestor-clip on
  // the r11 board. <desc> is SVG-native and generates no box at all.
  const added = documentWithDiagram("swiss-modernist", "basel-severe");
  const html = renderToString(
    createPageVNode(compilePageDocument(added.document!, { distinctivenessGate: "report" }).page!, []),
  );
  assert.match(html, /<desc>[^<]*Quiet room[^<]*<\/desc>/, "the places are not named for assistive tech");
  assert.doesNotMatch(html, /asa-v7-diagram-index/, "the clipped index list is back");
});

/**
 * The feasibility gate — r13's capture deaths, moved to authoring time. Both fixtures below are
 * shaped from the real casualties: fog's clustered floor plan (all four candidates collide, the
 * greedy renders the overlap) and mercury's sliver (the estimate clears, real glyphs overlap).
 */
const CLUSTERED: PageNode = {
  id: "diagram_cluster",
  component: "Diagram",
  componentVersion: 1,
  variant: "schematic",
  props: {
    heading: "Level two",
    kind: "floorplan",
    nodes: [
      { id: "n_pods", label: "Focus pods 1-4", x: 50, y: 50 },
      { id: "n_rooms", label: "Quiet rooms A-D", x: 52, y: 50 },
      { id: "n_bays", label: "Meeting bays 1-9", x: 48, y: 50 },
    ],
  },
};

const SLIVER: PageNode = {
  id: "diagram_sliver",
  component: "Diagram",
  componentVersion: 1,
  variant: "schematic",
  props: {
    heading: "Reading floor",
    kind: "floorplan",
    nodes: [
      { id: "n_desks", label: "Desk banks", x: 30, y: 50 },
      { id: "n_study", label: "Study bays", x: 48, y: 50 },
      { id: "n_entry", label: "Entry", x: 80, y: 90 },
    ],
  },
};

test("the shipped floor plan audits clean, guarding the conservative bound against over-refusal", () => {
  const props = FLOORPLAN.props as { nodes: never[]; edges: never[]; regions: never[] };
  assert.deepEqual(auditDiagramLabels(props.nodes, props.edges ?? [], props.regions ?? []), []);
});

test("clustered geometry is refused at release and warned at authoring, never a dead capture", () => {
  const seed = documentWithDiagram("swiss-modernist", "basel-severe").document!;
  const added = applyAuthoringOperation(seed, { type: "addNode", node: structuredClone(CLUSTERED) });
  // Mutations report: the call lands, the warning rides the result — the author self-corrects
  // in-loop instead of losing the batch (r10) or the cell (r13).
  assert.equal(added.ok, true, added.diagnostics.map((d) => d.message).join("; "));
  const warned = added.diagnostics.find((d) => d.code === "V7_DIAGRAM_LABELS_INFEASIBLE");
  assert.ok(warned, "no feasibility warning at authoring time");
  assert.equal(warned.severity, "warning");
  assert.match(warned.message, /Focus pods 1-4|Quiet rooms A-D|Meeting bays 1-9/);
  assert.match(warned.message, /every position tried/);

  const release = compilePageDocument(added.document!, { distinctivenessGate: "report" });
  assert.equal(release.ok, false, "release accepted an infeasible diagram");
  assert.ok(release.diagnostics.some((d) => d.code === "V7_DIAGRAM_LABELS_INFEASIBLE" && d.severity === "error"));
});

test("the sliver class — estimate clears, conservative collides — is refused at defaults", () => {
  const props = SLIVER.props as { nodes: never[] };
  const findings = auditDiagramLabels(props.nodes, [], []);
  assert.ok(findings.length > 0, "the sliver fixture no longer collides conservatively; recalibrate it");
  assert.ok(findings.every((finding) => !finding.forced), "the sliver fixture is forced, so it tests the wrong gap");

  const seed = documentWithDiagram("swiss-modernist", "basel-severe").document!;
  const added = applyAuthoringOperation(seed, { type: "addNode", node: structuredClone(SLIVER) });
  assert.equal(added.ok, true);
  const release = compilePageDocument(added.document!, { distinctivenessGate: "report" });
  assert.equal(release.ok, false, "release accepted a sliver-class diagram");
});

test("an infeasible diagram still renders best-effort, with every label present", () => {
  const seed = documentWithDiagram("swiss-modernist", "basel-severe").document!;
  const added = applyAuthoringOperation(seed, { type: "addNode", node: structuredClone(CLUSTERED) });
  const compiled = compilePageDocument(added.document!, { distinctivenessGate: "report", diagramLabelGate: "report" });
  assert.ok(compiled.ok);
  const html = renderToString(createPageVNode(compiled.page!, []));
  for (const label of ["Focus pods 1-4", "Quiet rooms A-D", "Meeting bays 1-9"]) {
    assert.ok(html.includes(label), `best-effort render dropped "${label}"`);
  }
});

/**
 * Rendering depth — the human pass dinged the one surviving r13 diagram as needing "a better
 * visual". Every upgrade is a pure function of authored props; the label plan and <desc> are
 * untouched, and the determinism test above continues to hold over the richer output.
 */
test("directed kinds draw arrowheads; spatial kinds do not", () => {
  const route = structuredClone(FLOORPLAN);
  route.id = "diagram_route";
  (route.props as { kind: string }).kind = "route";
  const seed = documentWithDiagram("swiss-modernist", "basel-severe").document!;
  const added = applyAuthoringOperation(seed, { type: "addNode", node: route });
  assert.ok(added.ok);
  const html = renderToString(
    createPageVNode(compilePageDocument(added.document!, { distinctivenessGate: "report" }).page!, []),
  );
  assert.match(html, /<marker id="diagram_route-arrow"/, "a route draws no direction");
  assert.match(html, /marker-end="url\(#diagram_route-arrow\)"/);
  // The floorplan on the same page stays undirected.
  assert.doesNotMatch(html, /marker-end="url\(#diagram_floor-arrow\)"/);
});

test("hubs draw heavier than leaves, and a legend shows its vocabulary as a swatch", () => {
  const seed = documentWithDiagram("swiss-modernist", "basel-severe").document!;
  const withLegend = structuredClone(FLOORPLAN);
  withLegend.id = "diagram_legend";
  (withLegend.props as { legend: unknown[] }).legend = [{ label: "Bookable desks", marker: "D" }];
  const added = applyAuthoringOperation(seed, { type: "addNode", node: withLegend });
  assert.ok(added.ok);
  const html = renderToString(
    createPageVNode(compilePageDocument(added.document!, { distinctivenessGate: "report" }).page!, []),
  );
  // n_entry carries both edges (degree 2 -> r 2.1); n_desks and n_quiet carry one (r 1.75).
  assert.match(html, /cx="45"[^>]*r="2.1"/, "the hub node did not draw heavier");
  assert.match(html, /cx="20"[^>]*r="1.75"/, "a leaf node lost its degree-derived radius");
  assert.match(html, /asa-v7-diagram-legend-swatch/, "the legend lost its swatch");
});

test("wayfinding renders interchanges and edge casing; blueprint hatches its regions", () => {
  const seed = documentWithDiagram("swiss-modernist", "basel-severe").document!;
  const wayfinding = structuredClone(FLOORPLAN);
  wayfinding.id = "diagram_way";
  wayfinding.variant = "wayfinding";
  const withWay = applyAuthoringOperation(seed, { type: "addNode", node: wayfinding });
  assert.ok(withWay.ok);
  const wayHtml = renderToString(
    createPageVNode(compilePageDocument(withWay.document!, { distinctivenessGate: "report" }).page!, []),
  );
  assert.match(wayHtml, /asa-v7-diagram-edge-casing/, "wayfinding edges lost their casing");
  assert.match(wayHtml, /asa-v7-diagram-node-ring/, "the degree-2 interchange lost its ring");

  const blueprint = structuredClone(FLOORPLAN);
  blueprint.id = "diagram_blue";
  blueprint.variant = "blueprint";
  const withBlue = applyAuthoringOperation(seed, { type: "addNode", node: blueprint });
  assert.ok(withBlue.ok);
  const blueHtml = renderToString(
    createPageVNode(compilePageDocument(withBlue.document!, { distinctivenessGate: "report" }).page!, []),
  );
  assert.match(blueHtml, /<pattern id="diagram_blue-hatch"/, "blueprint regions lost their hatch");
  assert.match(blueHtml, /fill="url\(#diagram_blue-hatch\)"/);
});

test("r13b's mercury route map — the sliver that slipped the flat bound — is refused now", () => {
  // The authored geometry that passed the 0.72 audit and then overlapped "MR1" against "Zone A" at
  // capture, read back from the author's own plan (output/v7-r13b-author/9ae0747b25b7/plan.json).
  // It was previously transcribed with approximate regions, and measured advances showed that
  // reconstruction to be feasible in every governed face — the fixture had stopped describing the
  // failure it was named for. These are the three nested zones the page actually declared.
  const nodes = [
    { id: "st_halcyon", label: "Halcyon", x: 8, y: 22 }, { id: "st_ashfen", label: "Ashfen", x: 12, y: 64 },
    { id: "st_kilnbrook", label: "Kilnbrook", x: 30, y: 78 }, { id: "st_westgate", label: "Westgate", x: 28, y: 38 },
    { id: "st_central", label: "Meridian Central", x: 50, y: 50 }, { id: "st_marchgate", label: "Marchgate", x: 50, y: 12 },
    { id: "st_saltmoor", label: "Saltmoor", x: 68, y: 28 }, { id: "st_estuary", label: "Estuary Quay", x: 88, y: 16 },
    { id: "st_lowfield", label: "Lowfield", x: 68, y: 76 }, { id: "st_vane", label: "Vane Harbour", x: 90, y: 62 },
  ];
  const edges = [
    { from: "st_halcyon", to: "st_westgate", label: "MR1" }, { from: "st_westgate", to: "st_central", label: "MR1" },
    { from: "st_central", to: "st_saltmoor", label: "MR2" }, { from: "st_saltmoor", to: "st_estuary", label: "MR2" },
    { from: "st_central", to: "st_marchgate", label: "MR3" }, { from: "st_kilnbrook", to: "st_central", label: "MR4" },
    { from: "st_saltmoor", to: "st_vane", label: "MR5" }, { from: "st_central", to: "st_lowfield", label: "MR6" },
    { from: "st_lowfield", to: "st_vane", label: "MR6" }, { from: "st_ashfen", to: "st_kilnbrook", label: "MR7" },
  ];
  const regions = [
    { id: "rg_zone_c", label: "Zone C", x: 4, y: 6, w: 92, h: 88 },
    { id: "rg_zone_b", label: "Zone B", x: 20, y: 24, w: 60, h: 52 },
    { id: "rg_zone_a", label: "Zone A", x: 39, y: 40, w: 22, h: 20 },
  ];
  // Refused with no design system (the widest governed face) and in Futura, which is what that page
  // rendered in — the collider named is the pair capture reported.
  for (const family of [undefined, `"Futura","Century Gothic",sans-serif`]) {
    const findings = auditDiagramLabels(nodes as never, edges as never, regions as never, family);
    assert.equal(findings.length, 1, `the r13b mercury geometry audits clean in ${family ?? "the widest face"}`);
    assert.equal(findings[0]!.text, "MR1");
    assert.equal(findings[0]!.collidesWith, "Zone A");
    assert.ok(findings[0]!.width > 0, "the finding must carry the width the label actually needs");
  }
});

test("label widths come from the face the page renders in, not a per-character guess", () => {
  // The r13c mercury pair. Both faces measure well under the retired 0.72/0.9 class guess, which is
  // why that guess could not have been the thing under-bounding anything — see the CORRECTION in
  // docs/calibration/rounds/r13c-preregistration.md.
  const futura = conservativeTextWidth("Coast Line", EDGE_LABEL_SIZE, `"Futura","Century Gothic",sans-serif`);
  const georgia = conservativeTextWidth("Coast Line", EDGE_LABEL_SIZE, `"Georgia","Times New Roman",serif`);
  const classGuess = "Coast Line".length * EDGE_LABEL_SIZE * 0.72;
  assert.ok(futura !== georgia, "two different faces produced identical widths; the table is not being read");
  assert.ok(futura < classGuess && georgia < classGuess, "the retired class guess was the wider bound; these are measured");
  // Quoting style and spacing differ between a CSS value and the generated key; both must resolve.
  assert.equal(
    conservativeTextWidth("Coast Line", EDGE_LABEL_SIZE, "Futura, Century Gothic, sans-serif"),
    futura,
    "an unquoted, spaced font-family value did not resolve to the same table row",
  );
  // An unknown face falls back to the widest governed advances, never to something narrower.
  const unknown = conservativeTextWidth("Coast Line", EDGE_LABEL_SIZE, `"Nothing Installed",cursive`);
  assert.ok(unknown >= futura && unknown >= georgia, "an unknown face must bound at least as widely as a known one");
});

test("nothing in the stylesheet overrides a diagram label's own text-anchor", () => {
  // r13c's mercury cell died because `.asa-v7-diagram-node-label{text-anchor:middle}` beat the
  // presentation attribute the renderer sets per label, so a label planned to the RIGHT of its node
  // rendered centred on it — half its width inside the box the planner had reserved for something
  // else. The planner's placement is only meaningful if the page honours it.
  const css = renderV7Css(previewDesignSystem("dimensional-chrome"));
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rule[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (!/asa-v7-diagram-(node|edge)-label/.test(selector)) continue;
    assert.ok(
      !/(^|;)\s*text-anchor\s*:/.test(rule[2]!),
      `${selector} declares text-anchor; the renderer owns it per label`,
    );
  }
});

test("a surface mark on a register-restyled ground draws the pair-split warning", () => {
  // The r13b parallax-CTA mechanism: marks {surface} on a component whose ground the committed
  // register's own CSS repaints. Warning in BOTH gate modes — the capture gate stays the pixel
  // authority; this is the author's early signal to trust the register's ground instead.
  const known = surfaceOverriddenComponents("parallax-atrium", "dimensional-chrome");
  assert.ok(known.has("CTA"), "the index no longer sees parallax-atrium restyling its CTA ground");

  const profile = ARCHETYPE_PROFILES.find((entry) => entry.archetypeId === "dimensional-chrome")!;
  const register = profile.registers.find((entry) => entry.id === "parallax-atrium")!;
  const seed = createPageSeedDocument(
    createFallbackIntentPlan(PROMPT),
    { archetypeId: "dimensional-chrome", designSystemId: "ds_mark_guard", version: 1 },
    resolveStyleCommitment(register, undefined, "bias"),
  );
  const cta = seed.nodes.find((node) => node.component === "CTA")!;
  cta.marks = { surface: "inverted" };
  const compiled = compilePageDocument(seed, { distinctivenessGate: "report" });
  const warning = compiled.diagnostics.find((item) => item.code === "V7_MARK_SURFACE_OVERRIDDEN");
  assert.ok(warning, "the pair-split warning did not fire on the r13b mechanism");
  assert.equal(warning.severity, "warning");
  assert.match(warning.message, /parallax-atrium/);
});
