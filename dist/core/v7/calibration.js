import { V7_CALIBRATION_ARCHETYPES, v7CalibrationCorpusDigest, v7PromptDigest, } from "./calibration-corpus.js";
import { V7_RENDERED_ARTISTRY_POLICY } from "./artistry-policy.js";
function finite(values) {
    return values.filter((value) => value !== null && Number.isFinite(value)).sort((a, b) => a - b);
}
function percentile(sorted, fraction) {
    if (sorted.length === 0)
        return null;
    const index = (sorted.length - 1) * fraction;
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    if (lower === upper)
        return sorted[lower];
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}
export function v7MetricDistribution(values) {
    const sorted = finite(values);
    const round = (value) => value === null ? null : Number(value.toFixed(4));
    return {
        count: sorted.length,
        minimum: round(sorted[0] ?? null),
        p10: round(percentile(sorted, 0.10)),
        p25: round(percentile(sorted, 0.25)),
        median: round(percentile(sorted, 0.50)),
        p75: round(percentile(sorted, 0.75)),
        p90: round(percentile(sorted, 0.90)),
        maximum: round(sorted.at(-1) ?? null),
        mean: round(sorted.length === 0 ? null : sorted.reduce((sum, value) => sum + value, 0) / sorted.length),
    };
}
function passRate(items, measured, passes) {
    const values = finite(items.map(measured));
    if (values.length === 0)
        return null;
    return Number((values.filter(passes).length / values.length).toFixed(4));
}
/**
 * Analyze only telemetry whose prompt digest belongs to the fixed corpus. Observed quantiles are
 * descriptive—not threshold proposals. Human quality labels remain mandatory for any policy change.
 */
export function analyzeV7Calibration(corpus, samples) {
    const caseByDigest = new Map(corpus.cases.map((item) => [v7PromptDigest(item.prompt), item]));
    const runs = samples.runs.filter((sample) => caseByDigest.has(sample.promptDigest));
    const candidates = samples.candidates.filter((sample) => caseByDigest.has(sample.promptDigest));
    const authored = candidates.filter((sample) => sample.isAuthoredCandidate);
    const judged = authored.filter((sample) => sample.verifierScore !== null && sample.signatureLegibilityScore !== null &&
        sample.genericityScore !== null && sample.minimumPairwiseDistance !== null);
    const countsByCell = new Map();
    for (const run of runs) {
        if (!run.authoredArchetypeId || !V7_CALIBRATION_ARCHETYPES.includes(run.authoredArchetypeId))
            continue;
        const calibrationCase = caseByDigest.get(run.promptDigest);
        const key = `${calibrationCase.id}/${run.authoredArchetypeId}`;
        countsByCell.set(key, (countsByCell.get(key) ?? 0) + 1);
    }
    const judgedCountsByCell = new Map();
    for (const candidate of judged) {
        if (!candidate.authoredArchetypeId || !V7_CALIBRATION_ARCHETYPES.includes(candidate.authoredArchetypeId))
            continue;
        const calibrationCase = caseByDigest.get(candidate.promptDigest);
        const key = `${calibrationCase.id}/${candidate.authoredArchetypeId}`;
        judgedCountsByCell.set(key, (judgedCountsByCell.get(key) ?? 0) + 1);
    }
    const requiredCells = corpus.cases.flatMap((item) => V7_CALIBRATION_ARCHETYPES.map((archetypeId) => `${item.id}/${archetypeId}`));
    const missingCells = requiredCells.filter((key) => (judgedCountsByCell.get(key) ?? 0) < corpus.minimumRepeats);
    const observedCases = new Set(runs.map((run) => caseByDigest.get(run.promptDigest)?.id).filter(Boolean)).size;
    const requiredRuns = requiredCells.length * corpus.minimumRepeats;
    const adequatelyRepeatedCells = requiredCells.length - missingCells.length;
    const coverageComplete = missingCells.length === 0 && judged.length >= requiredRuns;
    const policy = V7_RENDERED_ARTISTRY_POLICY;
    const outcomes = { complete: 0, rejected: 0, failed: 0, skipped: 0 };
    for (const run of runs)
        outcomes[run.outcome] += 1;
    const allRendered = judged.filter((sample) => sample.verifierScore >= policy.verifierMinimum &&
        sample.signatureLegibilityScore >= policy.signatureLegibilityMinimum &&
        sample.genericityScore <= policy.genericityMaximum &&
        sample.minimumPairwiseDistance >= policy.minimumPairwiseDistance);
    const reasons = coverageComplete
        ? [
            "The minimum corpus coverage is present; observed distributions are suitable for review.",
            "Telemetry has no independent human quality labels, so it cannot justify moving a release threshold.",
            "The source-controlled baseline remains enforced until a separately reviewed policy revision.",
        ]
        : [
            `Calibration needs ${requiredRuns} judged authored runs across ${requiredCells.length} case/archetype cells; ${judged.length} judged authored candidates are present.`,
            `${missingCells.length} case/archetype cells have fewer than ${corpus.minimumRepeats} attempts.`,
            "Incomplete telemetry cannot be used to weaken or strengthen the release policy.",
        ];
    return {
        schemaVersion: 1,
        corpus: {
            id: corpus.id,
            digest: v7CalibrationCorpusDigest(corpus),
            caseCount: corpus.cases.length,
            archetypes: V7_CALIBRATION_ARCHETYPES,
            minimumRepeats: corpus.minimumRepeats,
        },
        policy,
        coverage: {
            requiredRuns,
            observedRuns: runs.length,
            attemptedCells: countsByCell.size,
            adequatelyRepeatedCells,
            requiredCells: requiredCells.length,
            observedCases,
            judgedAuthoredCandidates: judged.length,
            failedOrSkippedRuns: outcomes.failed + outcomes.skipped,
            complete: coverageComplete,
            missingCells,
        },
        outcomes,
        authoredCandidateDistributions: {
            staticScore: v7MetricDistribution(authored.map((item) => item.staticScore)),
            verifierScore: v7MetricDistribution(authored.map((item) => item.verifierScore)),
            signatureLegibilityScore: v7MetricDistribution(authored.map((item) => item.signatureLegibilityScore)),
            genericityScore: v7MetricDistribution(authored.map((item) => item.genericityScore)),
            minimumPairwiseDistance: v7MetricDistribution(authored.map((item) => item.minimumPairwiseDistance)),
            latencyMs: v7MetricDistribution(runs.map((item) => item.latencyMs)),
            repairCount: v7MetricDistribution(runs.map((item) => item.repairCount)),
            costUsd: v7MetricDistribution(runs.map((item) => item.costUsd)),
        },
        thresholdPassRates: {
            verifier: passRate(authored, (item) => item.verifierScore, (value) => value >= policy.verifierMinimum),
            signatureLegibility: passRate(authored, (item) => item.signatureLegibilityScore, (value) => value >= policy.signatureLegibilityMinimum),
            genericity: passRate(authored, (item) => item.genericityScore, (value) => value <= policy.genericityMaximum),
            pairwiseDistance: passRate(authored, (item) => item.minimumPairwiseDistance, (value) => value >= policy.minimumPairwiseDistance),
            allRenderedMetrics: judged.length === 0 ? null : Number((allRendered.length / judged.length).toFixed(4)),
        },
        byArchetype: V7_CALIBRATION_ARCHETYPES.map((archetypeId) => {
            const subset = authored.filter((item) => item.candidateArchetypeId === archetypeId);
            const judgedSubset = subset.filter((item) => item.verifierScore !== null);
            return {
                archetypeId,
                authoredCandidates: subset.length,
                judgedCandidates: judgedSubset.length,
                accepted: subset.filter((item) => item.status === "accepted").length,
                uniqueFingerprints: new Set(subset.map((item) => item.compositionFingerprint)).size,
                verifierScore: v7MetricDistribution(subset.map((item) => item.verifierScore)),
                signatureLegibilityScore: v7MetricDistribution(subset.map((item) => item.signatureLegibilityScore)),
                genericityScore: v7MetricDistribution(subset.map((item) => item.genericityScore)),
                minimumPairwiseDistance: v7MetricDistribution(subset.map((item) => item.minimumPairwiseDistance)),
            };
        }),
        policyDecision: {
            status: coverageComplete ? "baseline_retained" : "insufficient_evidence",
            changeAllowed: false,
            requiresHumanLabels: true,
            reasons,
        },
    };
}
//# sourceMappingURL=calibration.js.map