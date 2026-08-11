export interface AsaMcpCandidatePerformanceSample {
  wallTimeMs: number;
  candidateCount: number;
  concurrent: boolean;
  usage: null | { inputTokens: number; outputTokens: number; costUsd?: number };
}

export interface AsaMcpPerformanceEvidence {
  schemaVersion: 1;
  deployment: {
    name: string;
    kind: "production" | "staging-production-like";
    serverVersion: string;
    client: "claude-code" | "codex-cli" | "gemini-cli" | "manual-mcp";
    clientVersion: string;
    configArtifactRef: string;
    configDigest: string;
  };
  traceArtifactRef: string;
  traceDigest: string;
  warmPreviewMs: number[];
  coldPreviewMs: number[];
  singleCandidateMs: number[];
  candidateSets: AsaMcpCandidatePerformanceSample[];
}

const positiveFinite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const nonNegativeInteger = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

function percentile(values: readonly number[], fraction: number): number {
  const ordered = [...values].sort((left, right) => left - right);
  return ordered[Math.max(0, Math.ceil(ordered.length * fraction) - 1)]!;
}

export function assessAsaMcpPerformance(evidence: AsaMcpPerformanceEvidence) {
  const blockers: string[] = [];
  if (!evidence || typeof evidence !== "object") return { passed: false, blockers: ["EVIDENCE_INVALID"], metrics: null };
  if (evidence.schemaVersion !== 1 || !evidence.deployment ||
      !["production", "staging-production-like"].includes(evidence.deployment.kind) ||
      !["claude-code", "codex-cli", "gemini-cli", "manual-mcp"].includes(evidence.deployment.client) ||
      ![evidence.deployment.name, evidence.deployment.serverVersion, evidence.deployment.clientVersion].every((value) => typeof value === "string" && value.trim().length > 0) ||
      typeof evidence.deployment.configArtifactRef !== "string" || evidence.deployment.configArtifactRef.length === 0 ||
      !/^sha256:[a-f0-9]{64}$/.test(evidence.deployment.configDigest) ||
      typeof evidence.traceArtifactRef !== "string" || evidence.traceArtifactRef.length === 0 ||
      !/^sha256:[a-f0-9]{64}$/.test(evidence.traceDigest)) blockers.push("DEPLOYMENT_PROVENANCE_INVALID");
  if (!Array.isArray(evidence.warmPreviewMs) || evidence.warmPreviewMs.length < 30 || !evidence.warmPreviewMs.every(positiveFinite)) blockers.push("WARM_PREVIEW_SAMPLES_INVALID");
  if (!Array.isArray(evidence.coldPreviewMs) || evidence.coldPreviewMs.length < 10 || !evidence.coldPreviewMs.every(positiveFinite)) blockers.push("COLD_PREVIEW_SAMPLES_INVALID");
  if (!Array.isArray(evidence.singleCandidateMs) || evidence.singleCandidateMs.length < 20 || !evidence.singleCandidateMs.every(positiveFinite)) blockers.push("SINGLE_CANDIDATE_SAMPLES_INVALID");
  if (!Array.isArray(evidence.candidateSets) || evidence.candidateSets.length < 10 || evidence.candidateSets.some((sample) =>
    !sample || typeof sample !== "object" || !positiveFinite(sample.wallTimeMs) || sample.candidateCount !== 3 || sample.concurrent !== true ||
    (sample.usage !== null && (!nonNegativeInteger(sample.usage.inputTokens) || !nonNegativeInteger(sample.usage.outputTokens) ||
      (sample.usage.costUsd !== undefined && (typeof sample.usage.costUsd !== "number" || !Number.isFinite(sample.usage.costUsd) || sample.usage.costUsd < 0)))))) {
    blockers.push("CANDIDATE_SET_SAMPLES_INVALID");
  }
  const samplesValid = blockers.every((blocker) => !blocker.endsWith("SAMPLES_INVALID"));
  const metrics = samplesValid ? {
    warmPreviewP95Ms: percentile(evidence.warmPreviewMs, 0.95),
    coldPreviewP95Ms: percentile(evidence.coldPreviewMs, 0.95),
    singleCandidateMedianMs: percentile(evidence.singleCandidateMs, 0.5),
    candidateSetP95Ms: percentile(evidence.candidateSets.map((sample) => sample.wallTimeMs), 0.95),
    candidateSetRatio: percentile(evidence.candidateSets.map((sample) => sample.wallTimeMs), 0.95) / percentile(evidence.singleCandidateMs, 0.5),
    pricedCandidateSets: evidence.candidateSets.filter((sample) => sample.usage?.costUsd !== undefined).length,
    unpricedCandidateSets: evidence.candidateSets.filter((sample) => sample.usage?.costUsd === undefined).length,
  } : null;
  if (metrics?.warmPreviewP95Ms && metrics.warmPreviewP95Ms > 3_000) blockers.push("WARM_PREVIEW_P95_ABOVE_3_SECONDS");
  if (metrics?.coldPreviewP95Ms && metrics.coldPreviewP95Ms > 8_000) blockers.push("COLD_PREVIEW_P95_ABOVE_8_SECONDS");
  if (metrics?.candidateSetRatio && metrics.candidateSetRatio > 2.5) blockers.push("CANDIDATE_SET_ABOVE_2_5X_SINGLE_MEDIAN");
  return { passed: blockers.length === 0, blockers, metrics };
}
