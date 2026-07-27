import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateHistoricalHumanEvidence,
  buildHistoricalEvidenceIndex,
  classifyHistoricalRegisterRun,
  parseHistoricalRegisterRunId,
  type HistoricalHumanObservation,
  type HistoricalRegisterRunInput,
} from "./historical-evidence.js";

function run(overrides: Partial<HistoricalRegisterRunInput> = {}): HistoricalRegisterRunInput {
  return {
    batchId: "asa-v7-register-calibration-v3",
    ledgerPath: "output/calibration/v3/register-spend-ledger.json",
    runId: "cal_batch_basel-severe_marketing_r2",
    outcome: "rejected",
    costUsd: 0.18,
    reason: "Failed the rendered distinctiveness gate.",
    ...overrides,
  };
}

function observation(overrides: Partial<HistoricalHumanObservation> = {}): HistoricalHumanObservation {
  return {
    batchId: "v7-register-canary-v4-5-final",
    itemId: "basel-severe-marketing",
    evidenceDigest: "sha256:evidence",
    archetypeId: "swiss-modernist",
    registerId: "basel-severe",
    pageKind: "marketing",
    source: "v7-calibration",
    reviewerId: "reviewer-a",
    rubricVersion: 2,
    releaseWorthy: false,
    archetypeFidelity: 4,
    signatureLegibility: 3,
    genericity: 3,
    hierarchyUsability: 4,
    responsiveCoherence: 3,
    confidence: 4,
    defects: ["mobile signature collapses"],
    rationale: "Recognizable but too generic on narrow.",
    judgedAt: "2026-07-14T20:00:00.000Z",
    modelAccepted: true,
    ...overrides,
  };
}

test("historical run ids recover register, page family, and repeat", () => {
  assert.deepEqual(parseHistoricalRegisterRunId("cal_any_swiss-gone-feral_editorial_r3"), {
    registerId: "swiss-gone-feral",
    pageKind: "editorial",
    repeat: 3,
  });
  assert.deepEqual(parseHistoricalRegisterRunId("malformed"), { registerId: null, pageKind: null, repeat: null });
});

test("historical authority classification separates mechanics, operations, judgements, and positives", () => {
  assert.equal(classifyHistoricalRegisterRun(run({ outcome: "complete" })).authorityClass, "quarantined-positive");
  assert.equal(classifyHistoricalRegisterRun(run()).authorityClass, "judge-only");
  assert.equal(classifyHistoricalRegisterRun(run({ outcome: "failed", reason: "display lines collide by 11.9px" })).authorityClass, "mechanical-regression");
  assert.equal(classifyHistoricalRegisterRun(run({ outcome: "failed", reason: "provider: Connection error" })).authorityClass, "operational-only");
  assert.equal(classifyHistoricalRegisterRun(run({ outcome: "failed", reason: "Schema authoring exceeded its 8-call budget." })).authorityClass, "operational-only");
});

test("carried-forward labels count once per visual evidence and reviewer judgement", () => {
  const original = observation();
  const carried = observation({
    batchId: "v7-register-canary-v4-6-final",
    carriedForwardFrom: { batchId: original.batchId, blindId: "blind-old", visualDigest: original.evidenceDigest },
  });
  const benchmarks = aggregateHistoricalHumanEvidence([original, carried]);
  assert.equal(benchmarks.length, 1);
  assert.equal(benchmarks[0]!.judgements.length, 1);
  assert.deepEqual(benchmarks[0]!.judgements[0]!.observedInBatches, ["v7-register-canary-v4-5-final", "v7-register-canary-v4-6-final"]);
  assert.equal(benchmarks[0]!.judgements[0]!.carriedForward, true);
  assert.equal(benchmarks[0]!.modelHumanOutcome, "false-accept");
});

test("independent reviewer disagreement remains disputed rather than averaged into acceptance", () => {
  const benchmarks = aggregateHistoricalHumanEvidence([
    observation(),
    observation({ reviewerId: "reviewer-b", releaseWorthy: true, rationale: "Release-worthy.", judgedAt: "2026-07-14T21:00:00.000Z" }),
  ]);
  assert.equal(benchmarks[0]!.reviewerCount, 2);
  assert.equal(benchmarks[0]!.consensusReleaseWorthy, null);
  assert.equal(benchmarks[0]!.modelHumanOutcome, "disputed");
});

test("historical index is deterministic and never grants current release authority", () => {
  const inputs = [
    run({ outcome: "complete", runId: "cal_batch_gatsby-maximal_editorial_r1", costUsd: 0.1 }),
    run({ outcome: "failed", runId: "cal_batch_terminal_marketing_r1", costUsd: 0.02, reason: "critical text clips horizontally" }),
    run(),
  ];
  const observations = [observation(), observation({ reviewerId: "reviewer-b", modelAccepted: true })];
  const first = buildHistoricalEvidenceIndex(inputs, observations);
  const second = buildHistoricalEvidenceIndex([...inputs].reverse(), [...observations].reverse());
  assert.equal(first.sourceDigest, second.sourceDigest);
  assert.equal(first.summary.authorityClasses["quarantined-positive"], 1);
  assert.equal(first.summary.authorityClasses["mechanical-regression"], 1);
  assert.equal(first.summary.authorityClasses["judge-only"], 1);
  assert.ok(first.registerRuns.every((item) => item.currentReleaseAuthority === false));
  assert.ok(first.humanBenchmarks.every((item) => item.currentReleaseAuthority === false));
});
