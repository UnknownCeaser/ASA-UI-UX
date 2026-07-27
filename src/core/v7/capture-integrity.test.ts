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
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((d) => d.message).join("; "));
  return {
    candidateId: "anchor-gate",
    archetypeId: "dimensional-chrome",
    html: renderCompiledPage(compiled.page!, ds).html,
    staticAssessment: compiled.page!.distinctiveness,
    verifierRubric: [],
  };
}

test("a dead internal anchor fails capture; the same page with resolving anchors passes", async () => {
  const broken = marketingFixture("dimensional-chrome");
  const hero = broken.nodes.find((node) => node.component === "Hero")!;
  // The round-9 shape exactly: a link that promises a section nobody built.
  hero.props.primaryAction = { label: "See the lineup", href: "#lineup" };
  await assert.rejects(
    () => captureVisualCandidatesOffline([candidateFor(broken)]),
    /promises "#lineup" but no such section renders/,
  );

  const healthy = marketingFixture("dimensional-chrome");
  const captured = await captureVisualCandidatesOffline([candidateFor(healthy)]);
  assert.equal(captured.length, 1);
  assert.equal(captured[0]!.captures.length, 3);
});
