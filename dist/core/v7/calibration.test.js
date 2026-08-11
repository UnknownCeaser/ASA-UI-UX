import { test } from "node:test";
import assert from "node:assert/strict";
import { V7_CALIBRATION_ARCHETYPES, V7_MARKETING_CALIBRATION_CORPUS, v7CalibrationCorpusDigest, v7PromptDigest, validateV7CalibrationCorpus, } from "./calibration-corpus.js";
import { analyzeV7Calibration, v7MetricDistribution } from "./calibration.js";
import { orderV7RegisterCalibration, planV7Calibration, planV7RegisterCalibration, } from "./calibration-runner.js";
import { V7_RENDERED_ARTISTRY_POLICY } from "./artistry-policy.js";
test("v7 calibration corpus is valid, broad, and content-addressed", () => {
    assert.deepEqual(validateV7CalibrationCorpus(V7_MARKETING_CALIBRATION_CORPUS), []);
    assert.equal(V7_MARKETING_CALIBRATION_CORPUS.cases.length, 12);
    assert.match(v7CalibrationCorpusDigest(V7_MARKETING_CALIBRATION_CORPUS), /^sha256:[a-f0-9]{64}$/);
    assert.equal(new Set(V7_MARKETING_CALIBRATION_CORPUS.cases.map((item) => item.category)).size, 12);
});
test("v7 calibration plan deterministically crosses cases, identities, and repeats", () => {
    const plan = planV7Calibration(V7_MARKETING_CALIBRATION_CORPUS, { batchId: "Review 07", repeats: 2 });
    assert.equal(plan.length, 12 * 3 * 2);
    assert.equal(new Set(plan.map((item) => item.legacyDesignId)).size, plan.length);
    assert.ok(plan.every((item) => /^cal_[a-z0-9_-]+$/.test(item.legacyDesignId)));
    assert.deepEqual(plan, planV7Calibration(V7_MARKETING_CALIBRATION_CORPUS, { batchId: "Review 07", repeats: 2 }));
});
test("register calibration is exactly twelve registers by two page families by three repeats", () => {
    const plan = planV7RegisterCalibration("Family 07");
    assert.equal(plan.length, 72);
    assert.equal(new Set(plan.map((item) => item.registerId)).size, 12);
    assert.deepEqual(new Set(plan.map((item) => item.pageKind)), new Set(["marketing", "editorial"]));
    assert.ok(plan.every((item) => item.repeat >= 1 && item.repeat <= 3));
    assert.equal(new Set(plan.map((item) => item.legacyDesignId)).size, 72);
    assert.ok(plan.every((item) => item.authorshipRequirements.length === 1));
    assert.ok(plan.every((item) => item.authorshipRequirements[0].evidencePhrases.length === 1));
});
test("register calibration execution starts with a balanced six-cell tranche", () => {
    const ordered = orderV7RegisterCalibration(planV7RegisterCalibration("Family 07"));
    assert.equal(ordered.length, 72);
    assert.equal(new Set(ordered.map((item) => item.legacyDesignId)).size, 72);
    assert.deepEqual(new Set(ordered.slice(0, 6).map((item) => item.archetypeId)), new Set([
        "swiss-modernist",
        "brutalist-maximalist",
        "art-deco-luxe",
    ]));
    assert.deepEqual(new Set(ordered.slice(0, 6).map((item) => item.pageKind)), new Set(["marketing", "editorial"]));
    assert.ok(ordered.slice(0, 6).every((item) => item.repeat === 1));
    assert.equal(new Set(ordered.slice(0, 6).map((item) => item.registerId)).size, 3);
});
test("metric distributions use interpolated quantiles and ignore missing values", () => {
    assert.deepEqual(v7MetricDistribution([1, 2, 3, 4, null]), {
        count: 4,
        minimum: 1,
        p10: 1.3,
        p25: 1.75,
        median: 2.5,
        p75: 3.25,
        p90: 3.7,
        maximum: 4,
        mean: 2.5,
    });
});
test("calibration remains fail-closed until every cell has repeated judged evidence", () => {
    const empty = analyzeV7Calibration(V7_MARKETING_CALIBRATION_CORPUS, { runs: [], candidates: [] });
    assert.equal(empty.coverage.complete, false);
    assert.equal(empty.policyDecision.status, "insufficient_evidence");
    assert.equal(empty.policyDecision.changeAllowed, false);
    assert.equal(empty.coverage.requiredRuns, 72);
    assert.equal(empty.coverage.missingCells.length, 36);
});
test("complete calibration describes distributions but never authorizes a policy change", () => {
    const runs = [];
    const candidates = [];
    for (const calibrationCase of V7_MARKETING_CALIBRATION_CORPUS.cases) {
        for (const archetypeId of V7_CALIBRATION_ARCHETYPES) {
            for (let repeat = 1; repeat <= 2; repeat += 1) {
                const runId = `${calibrationCase.id}_${archetypeId}_${repeat}`;
                const promptDigest = v7PromptDigest(calibrationCase.prompt);
                runs.push({
                    runId,
                    promptDigest,
                    authoredArchetypeId: archetypeId,
                    outcome: "complete",
                    artistryDecision: "accepted",
                    authorMode: "agent",
                    distinctivenessMode: "gate",
                    latencyMs: 1_000 + repeat,
                    repairCount: repeat - 1,
                    costUsd: 0.05,
                    createdAt: "2026-07-13T00:00:00.000Z",
                });
                candidates.push({
                    runId,
                    promptDigest,
                    authoredArchetypeId: archetypeId,
                    candidateArchetypeId: archetypeId,
                    isAuthoredCandidate: true,
                    status: "accepted",
                    staticScore: 100,
                    verifierScore: 90,
                    signatureLegibilityScore: 85,
                    genericityScore: 10,
                    minimumPairwiseDistance: 0.35,
                    compositionFingerprint: `fp_${runId}`,
                });
            }
        }
    }
    const report = analyzeV7Calibration(V7_MARKETING_CALIBRATION_CORPUS, { runs, candidates });
    assert.equal(report.coverage.complete, true);
    assert.equal(report.policyDecision.status, "baseline_retained");
    assert.equal(report.policyDecision.changeAllowed, false);
    assert.equal(report.policyDecision.requiresHumanLabels, true);
    assert.equal(report.thresholdPassRates.allRenderedMetrics, 1);
    assert.ok(Object.isFrozen(V7_RENDERED_ARTISTRY_POLICY));
    assert.equal(report.policy.minimumPairwiseDistance, 0.2);
});
//# sourceMappingURL=calibration.test.js.map