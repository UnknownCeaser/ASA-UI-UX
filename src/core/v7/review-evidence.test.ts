import assert from "node:assert/strict";
import test from "node:test";
import { createV7BlindedAssignment, isV7HumanLabel, type V7HumanLabel, type V7StudyItem } from "./calibration-study.js";
import { carryForwardV7HumanLabel, computeV7VisualDigest, hasCompleteV7HumanEvidenceCoverage, orderedV7ReviewEvidencePaths } from "./review-evidence.js";

const item: V7StudyItem = {
  itemId: "basel-severe-editorial",
  source: "v7-calibration",
  archetypeId: "swiss-modernist",
  registerId: "basel-severe",
  prompt: "Publish an editorial issue.",
  previewPath: "basel-severe-editorial.html",
  capturePaths: ["narrow.png", "medium.png", "wide.png"],
  reviewEvidence: [{ id: "full-page:wide", label: "Wide full page", kind: "full-page", images: [{ path: "wide-full.png", viewport: "wide" }] }],
  visualDigest: `sha256:${"b".repeat(64)}`,
  digest: `sha256:${"a".repeat(64)}`,
};

test("visual evidence digest is ordered and sensitive to exact capture bytes", () => {
  const captures = [Buffer.from("narrow"), Buffer.from("medium"), Buffer.from("wide")];
  const first = computeV7VisualDigest(captures);
  assert.match(first, /^sha256:[a-f0-9]{64}$/);
  assert.equal(first, computeV7VisualDigest(captures));
  assert.notEqual(first, computeV7VisualDigest([...captures].reverse()));
  assert.notEqual(first, computeV7VisualDigest([captures[0]!, Buffer.from("changed"), captures[2]!]));
});

test("rubric-v3 evidence coverage is exact and includes the whole-page review paths", () => {
  assert.deepEqual(orderedV7ReviewEvidencePaths(item), ["wide-full.png"]);
  const assignment = createV7BlindedAssignment("coverage-batch", "reviewer-a", [item]);
  const label: V7HumanLabel = {
    schemaVersion: 1, batchId: assignment.batchId, reviewerId: assignment.reviewerId,
    blindId: assignment.items[0]!.blindId, rubricVersion: assignment.rubricVersion,
    releaseWorthy: true, archetypeFidelity: 5, signatureLegibility: 5, genericity: 1,
    hierarchyUsability: 5, responsiveCoherence: 5, defects: [], confidence: 5,
    rationale: "Complete page reviewed.", judgedAt: "2026-07-16T12:00:00.000Z",
    evidenceCoverage: { schemaVersion: 1, visualDigest: item.visualDigest!, viewedEvidenceIds: ["full-page:wide"], completedAt: "2026-07-16T12:00:00.000Z" },
  };
  assert.equal(hasCompleteV7HumanEvidenceCoverage(label, item), true);
  assert.equal(hasCompleteV7HumanEvidenceCoverage({ ...label, evidenceCoverage: { ...label.evidenceCoverage!, viewedEvidenceIds: ["viewport:wide"] } }, item), false);
});

test("same-rubric labels carry forward only across identical visual evidence", () => {
  const source = createV7BlindedAssignment("source-batch", "reviewer-a", [item], { sequenceVersion: "rubric-v2-sequence" });
  const target = createV7BlindedAssignment("target-batch", "reviewer-a", [item], { sequenceVersion: "rubric-v2-sequence" });
  const sourceItem = source.items[0]!;
  const label: V7HumanLabel = {
    schemaVersion: 1,
    batchId: source.batchId,
    reviewerId: source.reviewerId,
    blindId: sourceItem.blindId,
    rubricVersion: source.rubricVersion,
    releaseWorthy: true,
    archetypeFidelity: 5,
    signatureLegibility: 4,
    genericity: 2,
    hierarchyUsability: 4,
    responsiveCoherence: 4,
    defects: [],
    confidence: 4,
    rationale: "Stable reviewed evidence.",
    judgedAt: "2026-07-14T12:00:00.000Z",
    evidenceCoverage: { schemaVersion: 1, visualDigest: `sha256:${"b".repeat(64)}`, viewedEvidenceIds: ["full-page:wide"], completedAt: "2026-07-14T12:00:00.000Z" },
  };
  const visualDigest = computeV7VisualDigest([Buffer.from("same")]);
  const carried = carryForwardV7HumanLabel({
    label,
    sourceAssignment: source,
    targetAssignment: target,
    itemId: item.itemId,
    sourceVisualDigest: visualDigest,
    targetVisualDigest: visualDigest,
  });
  assert.equal(isV7HumanLabel(carried), true);
  assert.equal(carried.batchId, target.batchId);
  assert.equal(carried.blindId, target.items[0]!.blindId);
  assert.equal(carried.judgedAt, label.judgedAt);
  assert.deepEqual(carried.carriedForwardFrom, {
    batchId: source.batchId,
    blindId: sourceItem.blindId,
    visualDigest,
    judgedAt: label.judgedAt,
  });
  assert.throws(() => carryForwardV7HumanLabel({
    label,
    sourceAssignment: source,
    targetAssignment: target,
    itemId: item.itemId,
    sourceVisualDigest: visualDigest,
    targetVisualDigest: computeV7VisualDigest([Buffer.from("different")]),
  }), /identical visual evidence/);
});
