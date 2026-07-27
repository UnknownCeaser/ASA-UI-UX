export interface V7JudgeCalibrationFixture {
  fixtureId: string;
  evidenceDigest: string;
  archetypeId: string;
  registerId: string;
  pageKind: "marketing" | "editorial";
  expectedReleaseWorthy: boolean;
  humanRubricVersion: 2;
  reviewerIds: readonly string[];
  sourceBatchId: string;
  sourceItemId: string;
  previewPath: string;
  capturePaths: readonly string[];
  signatureMoveId: string;
  evidenceNodeIds: readonly string[];
  verifierRubric: readonly string[];
  humanMeans: {
    archetypeFidelity: number;
    signatureLegibility: number;
    genericity: number;
    hierarchyUsability: number;
    responsiveCoherence: number;
  };
  defects: readonly string[];
}

export interface V7JudgeCalibrationDecision {
  fixtureId: string;
  releaseRecommendation: boolean;
  modelRubricVersion: number;
}

export const V7_JUDGE_CALIBRATION_POLICY = Object.freeze({
  minimumPositiveFixtures: 6,
  minimumNegativeFixtures: 3,
  minimumPositiveRecall: 0.75,
  minimumNegativeRecall: 0.90,
  minimumOverallAgreement: 0.80,
  maximumFalseAcceptRate: 0.10,
  requiredModelRubricVersion: 2,
} as const);

function rate(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Number((numerator / denominator).toFixed(4)) : null;
}

/**
 * Evaluate a bounded judge canary against consensus human labels. This is calibration authority only:
 * it cannot mutate the source-controlled rendered-artistry policy or publish an artifact.
 */
export function analyzeV7JudgeCalibration(
  fixtures: readonly V7JudgeCalibrationFixture[],
  decisions: readonly V7JudgeCalibrationDecision[],
): {
  eligible: boolean;
  passed: boolean;
  fixtures: { total: number; positive: number; negative: number };
  coverage: { archetypes: readonly string[]; negativeArchetypes: readonly string[]; negativeCoverageGaps: readonly string[] };
  missingFixtureIds: readonly string[];
  rubricMismatchFixtureIds: readonly string[];
  confusion: { trueAccept: number; falseAccept: number; falseReject: number; trueReject: number; compared: number };
  positiveRecall: number | null;
  negativeRecall: number | null;
  overallAgreement: number | null;
  falseAcceptRate: number | null;
  criteria: typeof V7_JUDGE_CALIBRATION_POLICY;
} {
  if (new Set(fixtures.map((fixture) => fixture.fixtureId)).size !== fixtures.length) {
    throw new Error("Judge calibration fixture IDs must be unique.");
  }
  if (new Set(fixtures.map((fixture) => fixture.evidenceDigest)).size !== fixtures.length) {
    throw new Error("Judge calibration fixtures must contain unique visual evidence digests.");
  }
  if (new Set(decisions.map((decision) => decision.fixtureId)).size !== decisions.length) {
    throw new Error("Judge calibration decisions must be unique per fixture.");
  }
  const fixtureById = new Map(fixtures.map((fixture) => [fixture.fixtureId, fixture]));
  const unknownDecision = decisions.find((decision) => !fixtureById.has(decision.fixtureId));
  if (unknownDecision) throw new Error(`Judge decision ${unknownDecision.fixtureId} is outside the calibration fixture set.`);
  const decisionById = new Map(decisions.map((decision) => [decision.fixtureId, decision]));
  const missingFixtureIds = fixtures.filter((fixture) => !decisionById.has(fixture.fixtureId)).map((fixture) => fixture.fixtureId).sort();
  const rubricMismatchFixtureIds = decisions
    .filter((decision) => decision.modelRubricVersion !== V7_JUDGE_CALIBRATION_POLICY.requiredModelRubricVersion)
    .map((decision) => decision.fixtureId)
    .sort();
  const confusion = { trueAccept: 0, falseAccept: 0, falseReject: 0, trueReject: 0, compared: 0 };
  for (const fixture of fixtures) {
    const decision = decisionById.get(fixture.fixtureId);
    if (!decision) continue;
    confusion.compared += 1;
    if (fixture.expectedReleaseWorthy && decision.releaseRecommendation) confusion.trueAccept += 1;
    else if (fixture.expectedReleaseWorthy) confusion.falseReject += 1;
    else if (decision.releaseRecommendation) confusion.falseAccept += 1;
    else confusion.trueReject += 1;
  }
  const positives = fixtures.filter((fixture) => fixture.expectedReleaseWorthy).length;
  const negatives = fixtures.length - positives;
  const archetypes = [...new Set(fixtures.map((fixture) => fixture.archetypeId))].sort();
  const negativeArchetypes = [...new Set(fixtures.filter((fixture) => !fixture.expectedReleaseWorthy).map((fixture) => fixture.archetypeId))].sort();
  const negativeCoverageGaps = archetypes.filter((archetype) => !negativeArchetypes.includes(archetype));
  const positiveRecall = rate(confusion.trueAccept, confusion.trueAccept + confusion.falseReject);
  const negativeRecall = rate(confusion.trueReject, confusion.trueReject + confusion.falseAccept);
  const overallAgreement = rate(confusion.trueAccept + confusion.trueReject, confusion.compared);
  const falseAcceptRate = rate(confusion.falseAccept, confusion.falseAccept + confusion.trueReject);
  const eligible = positives >= V7_JUDGE_CALIBRATION_POLICY.minimumPositiveFixtures &&
    negatives >= V7_JUDGE_CALIBRATION_POLICY.minimumNegativeFixtures &&
    negativeCoverageGaps.length === 0 && missingFixtureIds.length === 0 && rubricMismatchFixtureIds.length === 0;
  const passed = eligible && positiveRecall !== null && negativeRecall !== null && overallAgreement !== null && falseAcceptRate !== null &&
    positiveRecall >= V7_JUDGE_CALIBRATION_POLICY.minimumPositiveRecall &&
    negativeRecall >= V7_JUDGE_CALIBRATION_POLICY.minimumNegativeRecall &&
    overallAgreement >= V7_JUDGE_CALIBRATION_POLICY.minimumOverallAgreement &&
    falseAcceptRate <= V7_JUDGE_CALIBRATION_POLICY.maximumFalseAcceptRate;
  return {
    eligible,
    passed,
    fixtures: { total: fixtures.length, positive: positives, negative: negatives },
    coverage: { archetypes, negativeArchetypes, negativeCoverageGaps },
    missingFixtureIds,
    rubricMismatchFixtureIds,
    confusion,
    positiveRecall,
    negativeRecall,
    overallAgreement,
    falseAcceptRate,
    criteria: V7_JUDGE_CALIBRATION_POLICY,
  };
}
