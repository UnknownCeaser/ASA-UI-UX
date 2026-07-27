import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeV7HumanCalibration,
  analyzeV7RegisterCanary,
  assertCalibrationSpendCanStart,
  createV7BlindedAssignment,
  isV7HumanLabel,
  V7_HUMAN_RUBRIC_VERSION,
  type V7HumanLabel,
  type V7StudyItem,
} from "./calibration-study.js";

const items: V7StudyItem[] = ["swiss-modernist", "brutalist-maximalist", "art-deco-luxe"].flatMap((archetypeId) =>
  [1, 2].map((repeat) => ({
    itemId: `${archetypeId}-${repeat}`,
    source: "v7-calibration" as const,
    archetypeId,
    prompt: "A fixed prompt",
    previewPath: `${archetypeId}-${repeat}.html`,
    capturePaths: [`${archetypeId}-${repeat}-wide.png`],
    reviewEvidence: [{ id: "full-page:wide", label: "Wide full page", kind: "full-page" as const, images: [{ path: `${archetypeId}-${repeat}-wide.png`, viewport: "wide" as const }] }],
    visualDigest: `sha256:${"b".repeat(64)}`,
    repeat,
    digest: `sha256:${"a".repeat(64)}`,
  })),
);

test("blinded assignments are deterministic, balanced, and reviewer-specific", () => {
  const first = createV7BlindedAssignment("batch-1", "reviewer-a", items, { v7Limit: 3 });
  const repeated = createV7BlindedAssignment("batch-1", "reviewer-a", items, { v7Limit: 3 });
  const second = createV7BlindedAssignment("batch-1", "reviewer-b", items, { v7Limit: 3 });
  assert.deepEqual(first, repeated);
  assert.equal(first.rubricVersion, V7_HUMAN_RUBRIC_VERSION);
  assert.equal(first.rubricVersion, 3);
  assert.equal(new Set(first.items.map((item) => item.archetypeId)).size, 3);
  assert.notDeepEqual(first.items.map((item) => item.blindId), second.items.map((item) => item.blindId));
  const stableOld = createV7BlindedAssignment("repair-old", "reviewer-a", items, { sequenceVersion: "rubric-v2-sequence" });
  const stableNew = createV7BlindedAssignment("repair-new", "reviewer-a", items, { sequenceVersion: "rubric-v2-sequence" });
  assert.deepEqual(stableOld.items.map((item) => item.itemId), stableNew.items.map((item) => item.itemId));
  assert.notDeepEqual(stableOld.items.map((item) => item.blindId), stableNew.items.map((item) => item.blindId));
  assert.equal(stableNew.sequenceVersion, "rubric-v2-sequence");
});

test("rubric v3 assignments retain historical label compatibility but reject mixed-rubric canaries", () => {
  const assignment = createV7BlindedAssignment("batch-1", "reviewer-a", items, { includeControls: false });
  const assigned = assignment.items[0]!;
  const historical: V7HumanLabel = {
    schemaVersion: 1,
    batchId: "batch-1",
    reviewerId: "reviewer-a",
    blindId: assigned.blindId,
    rubricVersion: 1,
    releaseWorthy: true,
    archetypeFidelity: 4,
    signatureLegibility: 4,
    genericity: 2,
    hierarchyUsability: 4,
    responsiveCoherence: 4,
    defects: [],
    confidence: 4,
    rationale: "Historical rubric evidence remains parseable.",
    judgedAt: "2026-07-13T12:00:00.000Z",
  };
  assert.equal(isV7HumanLabel(historical), true);
  assert.equal(isV7HumanLabel({ ...historical, rubricVersion: 3 }), false);
  assert.throws(
    () => analyzeV7RegisterCanary([assignment], [historical], items),
    /rubric does not match/,
  );
});

test("human labels validate and analysis reports false accepts and disagreement", () => {
  const a = createV7BlindedAssignment("batch-1", "reviewer-a", items, { v7Limit: 2, includeControls: false });
  const b = createV7BlindedAssignment("batch-1", "reviewer-b", items, { v7Limit: 2, includeControls: false });
  const label = (reviewerId: string, blindId: string, releaseWorthy: boolean): V7HumanLabel => ({
    schemaVersion: 1,
    batchId: "batch-1",
    reviewerId,
    blindId,
    rubricVersion: a.rubricVersion,
    releaseWorthy,
    archetypeFidelity: 4,
    signatureLegibility: 4,
    genericity: 2,
    hierarchyUsability: 4,
    responsiveCoherence: 4,
    defects: releaseWorthy ? [] : ["generic-composition"],
    confidence: 4,
    rationale: "Bounded rationale.",
    judgedAt: "2026-07-13T12:00:00.000Z",
    evidenceCoverage: { schemaVersion: 1, visualDigest: `sha256:${"b".repeat(64)}`, viewedEvidenceIds: ["full-page:wide"], completedAt: "2026-07-13T12:00:00.000Z" },
  });
  const aFirst = a.items[0]!;
  const matchingB = b.items.find((item) => item.itemId === aFirst.itemId)!;
  const labels = [label("reviewer-a", aFirst.blindId, false), label("reviewer-b", matchingB.blindId, false)];
  assert.ok(labels.every(isV7HumanLabel));
  const report = analyzeV7HumanCalibration([a, b], labels, [{ itemId: aFirst.itemId, accepted: true }]);
  assert.equal(report.confusion.falseAccept, 1);
  assert.equal(report.reviewerAgreement.observed, 1);
});

test("spend guard refuses a run whose reserve would cross the ceiling", () => {
  assert.doesNotThrow(() => assertCalibrationSpendCanStart(20, 14.99, 5));
  assert.throws(() => assertCalibrationSpendCanStart(20, 15.01, 5), /stopped before the next run/);
});

test("register canary applies the approved archetype-average thresholds and requires two reviewers", () => {
  const a = createV7BlindedAssignment("batch-1", "reviewer-a", items, { includeControls: false });
  const b = createV7BlindedAssignment("batch-1", "reviewer-b", items, { includeControls: false });
  const labelFor = (reviewerId: string, blindId: string): V7HumanLabel => ({
    schemaVersion: 1, batchId: "batch-1", reviewerId, blindId, rubricVersion: a.rubricVersion,
    releaseWorthy: true, archetypeFidelity: 4, signatureLegibility: 4, genericity: 2,
    hierarchyUsability: 4, responsiveCoherence: 4, defects: [], confidence: 4,
    rationale: "Release-worthy register evidence.", judgedAt: "2026-07-13T12:00:00.000Z",
    evidenceCoverage: { schemaVersion: 1, visualDigest: `sha256:${"b".repeat(64)}`, viewedEvidenceIds: ["full-page:wide"], completedAt: "2026-07-13T12:00:00.000Z" },
  });
  const labels = [a, b].flatMap((assignment) => assignment.items.map((item) => labelFor(assignment.reviewerId, item.blindId)));
  const report = analyzeV7RegisterCanary([a, b], labels, items);
  assert.equal(report.complete, true);
  assert.equal(report.passed, true);
  assert.deepEqual(report.consensusMechanicalDefectItemIds, []);
  assert.equal(report.archetypes.length, 3);
  assert.equal(analyzeV7RegisterCanary([a, b], labels.slice(1), items).passed, false);

  const firstItemId = a.items[0]!.itemId;
  const mechanicallyRejected = labels.map((label) => {
    const assignment = label.reviewerId === "reviewer-a" ? a : b;
    const assigned = assignment.items.find((item) => item.blindId === label.blindId)!;
    return assigned.itemId === firstItemId ? { ...label, defects: ["broken-layout"] as const } : label;
  });
  const mechanicalReport = analyzeV7RegisterCanary([a, b], mechanicallyRejected, items);
  assert.deepEqual(mechanicalReport.consensusMechanicalDefectItemIds, [firstItemId]);
  assert.equal(mechanicalReport.passed, false);
});

test("register canary evaluates the exact family set declared by a partial expansion packet", () => {
  const partialItems = items.filter((item) => item.archetypeId !== "art-deco-luxe");
  const a = createV7BlindedAssignment("expansion-1", "reviewer-a", partialItems, { includeControls: false });
  const b = createV7BlindedAssignment("expansion-1", "reviewer-b", partialItems, { includeControls: false });
  const labelFor = (reviewerId: string, blindId: string): V7HumanLabel => ({
    schemaVersion: 1, batchId: "expansion-1", reviewerId, blindId, rubricVersion: a.rubricVersion,
    releaseWorthy: true, archetypeFidelity: 4, signatureLegibility: 4, genericity: 2,
    hierarchyUsability: 4, responsiveCoherence: 4, defects: [], confidence: 4,
    rationale: "Release-worthy partial-family evidence.", judgedAt: "2026-07-13T12:00:00.000Z",
    evidenceCoverage: { schemaVersion: 1, visualDigest: `sha256:${"b".repeat(64)}`, viewedEvidenceIds: ["full-page:wide"], completedAt: "2026-07-13T12:00:00.000Z" },
  });
  const labels = [a, b].flatMap((assignment) => assignment.items.map((item) => labelFor(assignment.reviewerId, item.blindId)));
  const report = analyzeV7RegisterCanary([a, b], labels, partialItems);
  assert.equal(report.complete, true);
  assert.equal(report.archetypes.length, 2);
  assert.equal(report.passed, true);
});

test("a missing asset never manufactures a consensus mechanical defect", () => {
  // Consensus requires only that EVERY reviewer filed SOME mechanical defect — not the same one. So
  // while `broken-or-missing-asset` was treated as blocking, one reviewer noting absent imagery (which
  // the standing missing-imagery directive says must not be filed at all in a provider-free corpus)
  // combined with another reviewer's genuine finding to manufacture a consensus neither reviewer
  // reached. That is what failed v7-family-expansion-diorama-steampunk-v2 despite every aggregate
  // axis passing.
  const a = createV7BlindedAssignment("batch-asset", "reviewer-a", items, { includeControls: false });
  const b = createV7BlindedAssignment("batch-asset", "reviewer-b", items, { includeControls: false });
  const labelFor = (reviewerId: string, blindId: string, defects: V7HumanLabel["defects"]): V7HumanLabel => ({
    schemaVersion: 1, batchId: "batch-asset", reviewerId, blindId, rubricVersion: a.rubricVersion,
    releaseWorthy: true, archetypeFidelity: 4, signatureLegibility: 4, genericity: 2,
    hierarchyUsability: 4, responsiveCoherence: 4, defects, confidence: 4,
    rationale: "Register evidence.", judgedAt: "2026-07-24T12:00:00.000Z",
    evidenceCoverage: { schemaVersion: 1, visualDigest: `sha256:${"b".repeat(64)}`, viewedEvidenceIds: ["full-page:wide"], completedAt: "2026-07-24T12:00:00.000Z" },
  });
  const targetItemId = a.items[0]!.itemId;
  const labels = [a, b].flatMap((assignment) => assignment.items.map((item) => {
    if (item.itemId !== targetItemId) return labelFor(assignment.reviewerId, item.blindId, []);
    // Reviewer A files a genuine blocking defect; reviewer B files only the never-blocking class.
    return assignment.reviewerId === "reviewer-a"
      ? labelFor(assignment.reviewerId, item.blindId, ["overflow-or-clipping"])
      : labelFor(assignment.reviewerId, item.blindId, ["broken-or-missing-asset"]);
  }));
  const report = analyzeV7RegisterCanary([a, b], labels, items);
  assert.deepEqual(report.consensusMechanicalDefectItemIds, []);

  // A genuine two-reviewer blocking defect must still register.
  const genuine = labels.map((label) => {
    const assignment = label.reviewerId === "reviewer-a" ? a : b;
    const assigned = assignment.items.find((item) => item.blindId === label.blindId)!;
    return assigned.itemId === targetItemId ? { ...label, defects: ["overflow-or-clipping"] as const } : label;
  });
  assert.deepEqual(analyzeV7RegisterCanary([a, b], genuine, items).consensusMechanicalDefectItemIds, [targetItemId]);
});
