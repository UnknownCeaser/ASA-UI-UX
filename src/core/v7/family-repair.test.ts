/**
 * The repair brief is only worth having if it reaches, mechanically, the diagnosis a human reached
 * by reading two review boards. These tests replay the recorded Dimensional Chrome rounds and assert
 * the brief lands where the hand analysis landed — and, on the passing round, says nothing.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { buildFamilyRepairBrief, V7_FAMILY_AXIS_POLICY } from "./family-repair.js";
import { isV7HumanLabel, type V7HumanLabel } from "./calibration-study.js";
import { loadV7RegisterCanaryManifest } from "./review-packet.js";

async function briefForBatch(batchId: string) {
  const root = join(process.cwd(), "output", batchId);
  const manifest = await loadV7RegisterCanaryManifest(root);
  const labels: V7HumanLabel[] = [];
  for (const assignment of manifest.assignments) {
    for (const item of assignment.items) {
      const path = join(root, "labels", assignment.reviewerId, `${item.blindId}.json`);
      const value = JSON.parse(await readFile(path, "utf8")) as unknown;
      if (isV7HumanLabel(value)) labels.push(value);
    }
  }
  return buildFamilyRepairBrief({ batchId, assignments: manifest.assignments, labels, items: manifest.items });
}

test("policy restates the approved gate thresholds", () => {
  const byAxis = Object.fromEntries(V7_FAMILY_AXIS_POLICY.map((item) => [item.axis, item]));
  assert.equal((byAxis.releaseWorthyRate as { minimum: number }).minimum, 0.75);
  assert.equal((byAxis.archetypeFidelity as { minimum: number }).minimum, 4);
  assert.equal((byAxis.genericity as { maximum: number }).maximum, 2);
});

test("v1 brief reproduces the hand diagnosis: signature short, parallax-atrium worst", async () => {
  const brief = await briefForBatch("v7-family-expansion-dimensional-chrome-v1");
  assert.equal(brief.archetypeId, "dimensional-chrome");
  assert.equal(brief.complete, true);
  const familyAxes = brief.familyShortfalls.map((item) => item.axis);
  // The v1 round failed on exactly these two axes.
  assert.ok(familyAxes.includes("signatureLegibility"), `expected signature shortfall, got ${familyAxes.join(", ")}`);
  assert.ok(familyAxes.includes("genericity"));
  // Both reviewers independently named parallax-atrium the weakest register; the ranking must agree.
  assert.equal(brief.registers[0]?.registerId, "parallax-atrium");
  assert.ok(brief.registers[0]!.totalDeficit > 0);
});

test("v1 brief carries reviewer rationales as evidence for the register it ranks worst", async () => {
  const brief = await briefForBatch("v7-family-expansion-dimensional-chrome-v1");
  const worst = brief.registers[0]!;
  assert.ok(worst.evidence.length >= 2, "expected rationales from both reviewers");
  assert.ok(worst.evidence.every((item) => item.rationale.length > 0));
  assert.equal(new Set(worst.evidence.map((item) => item.reviewerId)).size, 2);
});

test("v3 brief names the shared-skeleton pattern that actually blocked the family", async () => {
  // v3 scored signature 4.81 while genericity stayed at 2.125: individually legible registers over a
  // shared composition. That distinction is what the v4 repair acted on.
  const brief = await briefForBatch("v7-family-expansion-dimensional-chrome-v3");
  const patterns = brief.patterns.map((item) => item.pattern);
  assert.ok(
    patterns.includes("shared-skeleton"),
    `expected shared-skeleton, got: ${patterns.join(", ") || "(none)"}`,
  );
  const detail = brief.patterns.find((item) => item.pattern === "shared-skeleton")?.detail ?? "";
  assert.match(detail, /bones|composition/i);
});

test("the passing v4 round yields an empty brief", async () => {
  const brief = await briefForBatch("v7-family-expansion-dimensional-chrome-v4");
  assert.deepEqual(brief.familyShortfalls, []);
  assert.deepEqual(brief.registers, []);
  assert.deepEqual(brief.patterns, []);
});

test("the brief declares a bounded edit surface that protects the gates and tests", async () => {
  const brief = await briefForBatch("v7-family-expansion-dimensional-chrome-v1");
  assert.ok(brief.allowedEditSurface.some((item) => item.includes("register-expression-expansion")));
  // A repair loop must never be able to pass a family by weakening what judges it.
  for (const guarded of ["calibration-study", "test.ts", "labels"]) {
    assert.ok(
      brief.forbiddenEditSurface.some((item) => item.includes(guarded)),
      `${guarded} must be explicitly out of bounds`,
    );
  }
  for (const allowed of brief.allowedEditSurface) {
    assert.equal(allowed.includes(".test.ts"), false, "no test file may be in the allowed surface");
  }
});

test("a consensus blocking defect is surfaced, and a distinctiveness defect is not treated as blocking", () => {
  const label = (reviewerId: string, blindId: string, defects: V7HumanLabel["defects"]): V7HumanLabel => ({
    schemaVersion: 1,
    batchId: "b",
    reviewerId,
    blindId,
    rubricVersion: 3,
    releaseWorthy: true,
    archetypeFidelity: 5,
    signatureLegibility: 5,
    genericity: 1,
    hierarchyUsability: 5,
    responsiveCoherence: 5,
    defects,
    confidence: 5,
    rationale: "r",
    judgedAt: "2026-07-24T00:00:00.000Z",
  });
  const items = [{
    itemId: "reg-marketing",
    source: "v7-calibration" as const,
    archetypeId: "fam",
    registerId: "reg",
    prompt: "p",
    previewPath: "p.html",
    capturePaths: [],
    digest: `sha256:${"c".repeat(64)}`,
  }];
  const assignments = [
    { schemaVersion: 1 as const, batchId: "b", reviewerId: "a", rubricVersion: 3 as const, items: [{ blindId: "x", itemId: "reg-marketing", archetypeId: "fam", registerId: "reg", prompt: "p" }] },
    { schemaVersion: 1 as const, batchId: "b", reviewerId: "b", rubricVersion: 3 as const, items: [{ blindId: "y", itemId: "reg-marketing", archetypeId: "fam", registerId: "reg", prompt: "p" }] },
  ];
  const blocking = buildFamilyRepairBrief({
    batchId: "b",
    assignments,
    labels: [label("a", "x", ["overflow-or-clipping"]), label("b", "y", ["overflow-or-clipping"])],
    items,
  });
  assert.deepEqual(blocking.registers[0]?.consensusBlockingDefects, ["overflow-or-clipping"]);
  assert.ok(blocking.patterns.some((item) => item.pattern === "blocking-defect"));

  // generic-composition lowers a score; it is never a blocking defect.
  const distinctiveness = buildFamilyRepairBrief({
    batchId: "b",
    assignments,
    labels: [label("a", "x", ["generic-composition"]), label("b", "y", ["generic-composition"])],
    items,
  });
  assert.deepEqual(distinctiveness.registers[0]?.consensusBlockingDefects, []);
  assert.deepEqual(distinctiveness.registers[0]?.distinctivenessDefects, ["generic-composition"]);
  assert.equal(distinctiveness.patterns.some((item) => item.pattern === "blocking-defect"), false);
});
