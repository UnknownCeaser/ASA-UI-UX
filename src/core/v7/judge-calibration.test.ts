import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeV7JudgeCalibration,
  type V7JudgeCalibrationDecision,
  type V7JudgeCalibrationFixture,
} from "./judge-calibration.js";

const archetypes = ["swiss-modernist", "brutalist-maximalist", "art-deco-luxe"];
const fixtures: V7JudgeCalibrationFixture[] = [
  ...Array.from({ length: 6 }, (_, index) => ({
    fixtureId: `positive-${index}`,
    evidenceDigest: `sha256:${String(index).padStart(64, "a")}`,
    archetypeId: archetypes[index % archetypes.length]!,
    registerId: "register",
    pageKind: index % 2 ? "editorial" as const : "marketing" as const,
    expectedReleaseWorthy: true,
    humanRubricVersion: 2 as const,
    reviewerIds: ["reviewer-a", "reviewer-b"],
    sourceBatchId: "positive-batch",
    sourceItemId: `positive-${index}`,
    previewPath: "page.html",
    capturePaths: ["narrow.png", "medium.png", "wide.png"],
    signatureMoveId: "marketing-signature",
    evidenceNodeIds: ["nav_main", "hero_main", "features_main"],
    verifierRubric: ["The signature remains legible."],
    humanMeans: { archetypeFidelity: 5, signatureLegibility: 4, genericity: 2, hierarchyUsability: 4, responsiveCoherence: 4 },
    defects: [],
  })),
  ...Array.from({ length: 3 }, (_, index) => ({
    fixtureId: `negative-${index}`,
    evidenceDigest: `sha256:${String(index + 6).padStart(64, "b")}`,
    archetypeId: archetypes[index]!,
    registerId: "register",
    pageKind: "marketing" as const,
    expectedReleaseWorthy: false,
    humanRubricVersion: 2 as const,
    reviewerIds: ["reviewer-a", "reviewer-b"],
    sourceBatchId: "negative-batch",
    sourceItemId: `negative-${index}`,
    previewPath: "page.html",
    capturePaths: ["narrow.png", "medium.png", "wide.png"],
    signatureMoveId: "marketing-signature",
    evidenceNodeIds: ["nav_main", "hero_main", "features_main"],
    verifierRubric: ["The signature remains legible."],
    humanMeans: { archetypeFidelity: 4, signatureLegibility: 4, genericity: 2, hierarchyUsability: 2, responsiveCoherence: 2 },
    defects: ["overflow-or-clipping"],
  })),
];

function decisions(overrides: Partial<Record<string, boolean>> = {}, rubricVersion = 2): V7JudgeCalibrationDecision[] {
  return fixtures.map((fixture) => ({
    fixtureId: fixture.fixtureId,
    releaseRecommendation: overrides[fixture.fixtureId] ?? fixture.expectedReleaseWorthy,
    modelRubricVersion: rubricVersion,
  }));
}

test("rubric-v2 calibration passes a complete positive/negative agreement panel", () => {
  const report = analyzeV7JudgeCalibration(fixtures, decisions());
  assert.equal(report.eligible, true);
  assert.equal(report.passed, true);
  assert.deepEqual(report.confusion, { trueAccept: 6, falseAccept: 0, falseReject: 0, trueReject: 3, compared: 9 });
  assert.deepEqual(report.coverage.negativeCoverageGaps, []);
});

test("legacy rubric decisions are descriptive but ineligible for promotion", () => {
  const report = analyzeV7JudgeCalibration(fixtures, decisions({}, 1));
  assert.equal(report.eligible, false);
  assert.equal(report.passed, false);
  assert.equal(report.rubricMismatchFixtureIds.length, fixtures.length);
});

test("a false accept fails the bounded negative panel", () => {
  const report = analyzeV7JudgeCalibration(fixtures, decisions({ "negative-0": true }));
  assert.equal(report.eligible, true);
  assert.equal(report.passed, false);
  assert.equal(report.confusion.falseAccept, 1);
  assert.equal(report.negativeRecall, 0.6667);
});

test("duplicate evidence and out-of-panel decisions fail closed", () => {
  assert.throws(() => analyzeV7JudgeCalibration([...fixtures, { ...fixtures[0]!, fixtureId: "duplicate" }], []), /unique visual evidence/);
  assert.throws(() => analyzeV7JudgeCalibration(fixtures, [{ fixtureId: "outside", releaseRecommendation: true, modelRubricVersion: 2 }]), /outside/);
});
