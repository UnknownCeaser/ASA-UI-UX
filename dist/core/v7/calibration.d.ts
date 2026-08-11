import { type V7CalibrationCorpus } from "./calibration-corpus.js";
import { V7_RENDERED_ARTISTRY_POLICY } from "./artistry-policy.js";
export interface V7CalibrationRunSample {
    runId: string;
    promptDigest: string;
    authoredArchetypeId: string | null;
    outcome: "complete" | "rejected" | "failed" | "skipped";
    artistryDecision: "unassessed" | "accepted" | "rejected" | null;
    authorMode: string;
    distinctivenessMode: string;
    latencyMs: number;
    repairCount: number;
    costUsd: number | null;
    createdAt: string;
}
export interface V7CalibrationCandidateSample {
    runId: string;
    promptDigest: string;
    authoredArchetypeId: string | null;
    candidateArchetypeId: string;
    isAuthoredCandidate: boolean;
    status: "pending_judgement" | "accepted" | "eliminated";
    staticScore: number;
    verifierScore: number | null;
    signatureLegibilityScore: number | null;
    genericityScore: number | null;
    minimumPairwiseDistance: number | null;
    compositionFingerprint: string;
}
export interface V7CalibrationSamples {
    runs: readonly V7CalibrationRunSample[];
    candidates: readonly V7CalibrationCandidateSample[];
}
export interface V7MetricDistribution {
    count: number;
    minimum: number | null;
    p10: number | null;
    p25: number | null;
    median: number | null;
    p75: number | null;
    p90: number | null;
    maximum: number | null;
    mean: number | null;
}
export interface V7CalibrationReport {
    schemaVersion: 1;
    corpus: {
        id: string;
        digest: string;
        caseCount: number;
        archetypes: readonly string[];
        minimumRepeats: number;
    };
    policy: typeof V7_RENDERED_ARTISTRY_POLICY;
    coverage: {
        requiredRuns: number;
        observedRuns: number;
        attemptedCells: number;
        adequatelyRepeatedCells: number;
        requiredCells: number;
        observedCases: number;
        judgedAuthoredCandidates: number;
        failedOrSkippedRuns: number;
        complete: boolean;
        missingCells: string[];
    };
    outcomes: Record<"complete" | "rejected" | "failed" | "skipped", number>;
    authoredCandidateDistributions: {
        staticScore: V7MetricDistribution;
        verifierScore: V7MetricDistribution;
        signatureLegibilityScore: V7MetricDistribution;
        genericityScore: V7MetricDistribution;
        minimumPairwiseDistance: V7MetricDistribution;
        latencyMs: V7MetricDistribution;
        repairCount: V7MetricDistribution;
        costUsd: V7MetricDistribution;
    };
    thresholdPassRates: {
        verifier: number | null;
        signatureLegibility: number | null;
        genericity: number | null;
        pairwiseDistance: number | null;
        allRenderedMetrics: number | null;
    };
    byArchetype: Array<{
        archetypeId: string;
        authoredCandidates: number;
        judgedCandidates: number;
        accepted: number;
        uniqueFingerprints: number;
        verifierScore: V7MetricDistribution;
        signatureLegibilityScore: V7MetricDistribution;
        genericityScore: V7MetricDistribution;
        minimumPairwiseDistance: V7MetricDistribution;
    }>;
    policyDecision: {
        status: "insufficient_evidence" | "baseline_retained";
        changeAllowed: false;
        requiresHumanLabels: true;
        reasons: string[];
    };
}
export declare function v7MetricDistribution(values: readonly (number | null)[]): V7MetricDistribution;
/**
 * Analyze only telemetry whose prompt digest belongs to the fixed corpus. Observed quantiles are
 * descriptive—not threshold proposals. Human quality labels remain mandatory for any policy change.
 */
export declare function analyzeV7Calibration(corpus: V7CalibrationCorpus, samples: V7CalibrationSamples): V7CalibrationReport;
//# sourceMappingURL=calibration.d.ts.map