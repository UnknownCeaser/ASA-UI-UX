import { createHash } from "node:crypto";
import { v7MetricDistribution, type V7MetricDistribution } from "./calibration.js";

export type HistoricalEvidenceAuthority =
  | "human-gold"
  | "mechanical-regression"
  | "judge-only"
  | "operational-only"
  | "quarantined-positive";

export interface HistoricalJudgeEvidence {
  provider: string;
  modelId: string;
  rubricVersion: number;
  promptDigest?: string;
  verifierScore: number;
  signatureLegibilityScore: number;
  genericityScore: number;
  minimumPairwiseDistance: number;
  findingCategories: readonly string[];
  findingViewports: readonly string[];
  findings: readonly string[];
}

export interface HistoricalArtifactEvidence {
  artifactPath: string;
  archetypeId: string;
  registerId: string;
  pageKind: "marketing" | "editorial";
  signatureMoveId: string;
  compositionFingerprint: string;
  captureDigest?: string;
  captures: readonly { viewport: string; width: number; height: number; fullPageDigest: string }[];
  documentDigest?: string;
  repairCount: number;
  artistryDecision: "accepted" | "rejected" | "unassessed";
  judge?: HistoricalJudgeEvidence;
}

export interface HistoricalRegisterRunInput {
  batchId: string;
  ledgerPath: string;
  runId: string;
  outcome: "complete" | "rejected" | "failed" | "skipped";
  costUsd: number;
  reason?: string;
  artifact?: HistoricalArtifactEvidence;
}

export interface HistoricalRegisterRun extends HistoricalRegisterRunInput {
  registerId: string | null;
  pageKind: "marketing" | "editorial" | null;
  repeat: number | null;
  failureCategory: string | null;
  authorityClass: Exclude<HistoricalEvidenceAuthority, "human-gold">;
  usableFor: readonly string[];
  currentReleaseAuthority: false;
}

export interface HistoricalHumanObservation {
  batchId: string;
  itemId: string;
  evidenceDigest: string;
  archetypeId?: string;
  registerId?: string;
  pageKind?: "marketing" | "editorial";
  source: string;
  reviewerId: string;
  rubricVersion: number;
  releaseWorthy: boolean;
  archetypeFidelity: number;
  signatureLegibility: number;
  genericity: number;
  hierarchyUsability: number;
  responsiveCoherence: number;
  confidence: number;
  defects: readonly string[];
  rationale: string;
  judgedAt: string;
  modelAccepted?: boolean;
  carriedForwardFrom?: { batchId: string; blindId: string; visualDigest?: string };
}

export interface HistoricalHumanJudgement {
  judgementDigest: string;
  reviewerId: string;
  rubricVersion: number;
  releaseWorthy: boolean;
  archetypeFidelity: number;
  signatureLegibility: number;
  genericity: number;
  hierarchyUsability: number;
  responsiveCoherence: number;
  confidence: number;
  defects: readonly string[];
  rationale: string;
  judgedAt: string;
  observedInBatches: readonly string[];
  carriedForward: boolean;
}

export interface HistoricalHumanBenchmark {
  evidenceDigest: string;
  itemIds: readonly string[];
  sourceTypes: readonly string[];
  archetypeIds: readonly string[];
  registerIds: readonly string[];
  pageKinds: readonly ("marketing" | "editorial")[];
  authorityClass: "human-gold";
  currentReleaseAuthority: false;
  reviewerCount: number;
  consensusReleaseWorthy: boolean | null;
  modelAccepted: boolean | null;
  modelHumanOutcome: "false-accept" | "false-reject" | "true-accept" | "true-reject" | "unpaired" | "disputed";
  judgements: readonly HistoricalHumanJudgement[];
}

export interface HistoricalEvidenceIndex {
  schemaVersion: 1;
  sourceDigest: string;
  summary: {
    registerRuns: number;
    totalSpendUsd: number;
    outcomes: Readonly<Record<HistoricalRegisterRunInput["outcome"], number>>;
    authorityClasses: Readonly<Record<HistoricalEvidenceAuthority, number>>;
    costUsd: V7MetricDistribution;
    rawHumanObservations: number;
    uniqueHumanJudgements: number;
    humanBenchmarks: number;
    humanReleaseWorthy: number;
    humanRejected: number;
    humanDisputed: number;
    pairedModelHumanItems: number;
    modelFalseAccepts: number;
    modelFalseRejects: number;
    artifacts: number;
    judgedArtifacts: number;
    judgeModels: readonly { provider: string; modelId: string; rubricVersion: number; runs: number }[];
    failureCategories: readonly { category: string; runs: number }[];
  };
  batches: readonly {
    batchId: string;
    runs: number;
    spendUsd: number;
    outcomes: Readonly<Record<HistoricalRegisterRunInput["outcome"], number>>;
  }[];
  registerRuns: readonly HistoricalRegisterRun[];
  humanBenchmarks: readonly HistoricalHumanBenchmark[];
  limits: readonly string[];
}

const MECHANICAL_FAILURE = /(overflow|clip(?:ped|s|ping)?|collid(?:e|es|ed|ing)|exceeds? (?:its )?(?:horizontal )?content box|escapes? its governed .* frame|missing .* root|no rendered box|glyphs? are clipped|critical text)/i;

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, child]) => child !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
    .join(",")}}`;
}

function digest(value: unknown): string {
  return `sha256:${createHash("sha256").update(canonical(value)).digest("hex")}`;
}

export function parseHistoricalRegisterRunId(runId: string): {
  registerId: string | null;
  pageKind: "marketing" | "editorial" | null;
  repeat: number | null;
} {
  const match = runId.match(/_([a-z0-9-]+)_(marketing|editorial)_r(\d+)$/i);
  return match
    ? { registerId: match[1]!.toLowerCase(), pageKind: match[2]!.toLowerCase() as "marketing" | "editorial", repeat: Number(match[3]) }
    : { registerId: null, pageKind: null, repeat: null };
}

export function classifyHistoricalRegisterRun(input: HistoricalRegisterRunInput): {
  authorityClass: HistoricalRegisterRun["authorityClass"];
  usableFor: readonly string[];
} {
  if (input.outcome === "complete") {
    return {
      authorityClass: "quarantined-positive",
      usableFor: ["composition-inspiration", "cost-baseline", "judge-behavior"],
    };
  }
  if (input.outcome === "rejected") {
    return {
      authorityClass: "judge-only",
      usableFor: ["negative-visual-benchmark", "finding-mining", "cost-baseline"],
    };
  }
  if (MECHANICAL_FAILURE.test(input.reason ?? "")) {
    return {
      authorityClass: "mechanical-regression",
      usableFor: ["browser-regression", "responsive-regression", "failure-taxonomy", "cost-baseline"],
    };
  }
  return {
    authorityClass: "operational-only",
    usableFor: ["provider-reliability", "authoring-budget", "cost-baseline"],
  };
}

export function historicalFailureCategory(input: HistoricalRegisterRunInput): string | null {
  const reason = input.reason ?? "";
  if (input.outcome === "complete") return null;
  if (input.outcome === "rejected") return "visual-gate-rejection";
  if (/credits or licenses|doesn't have any credits/i.test(reason)) return "provider-credit";
  if (/connection error/i.test(reason)) return "provider-connection";
  if (/schema authoring exceeded/i.test(reason)) return "authoring-tool-budget";
  if (/exceeds? (?:its )?(?:horizontal )?content box|critical text/i.test(reason)) return "critical-text-box";
  if (/clip/i.test(reason)) return "clipping";
  if (/collid/i.test(reason)) return "collision";
  if (/escapes? its governed .* frame/i.test(reason)) return "frame-escape";
  if (/overflow/i.test(reason)) return "overflow";
  return "other-operational";
}

export function normalizeHistoricalRegisterRun(input: HistoricalRegisterRunInput): HistoricalRegisterRun {
  const parsed = parseHistoricalRegisterRunId(input.runId);
  const classification = classifyHistoricalRegisterRun(input);
  return {
    ...input,
    ...parsed,
    failureCategory: historicalFailureCategory(input),
    ...classification,
    currentReleaseAuthority: false,
  };
}

function judgementIdentity(observation: HistoricalHumanObservation): string {
  return digest({
    evidenceDigest: observation.evidenceDigest,
    reviewerId: observation.reviewerId,
    rubricVersion: observation.rubricVersion,
    releaseWorthy: observation.releaseWorthy,
    archetypeFidelity: observation.archetypeFidelity,
    signatureLegibility: observation.signatureLegibility,
    genericity: observation.genericity,
    hierarchyUsability: observation.hierarchyUsability,
    responsiveCoherence: observation.responsiveCoherence,
    confidence: observation.confidence,
    defects: observation.defects,
    rationale: observation.rationale,
    judgedAt: observation.judgedAt,
  });
}

function uniqueSorted(values: readonly (string | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))].sort();
}

export function aggregateHistoricalHumanEvidence(
  observations: readonly HistoricalHumanObservation[],
): HistoricalHumanBenchmark[] {
  const byEvidence = new Map<string, HistoricalHumanObservation[]>();
  for (const observation of observations) {
    const group = byEvidence.get(observation.evidenceDigest) ?? [];
    group.push(observation);
    byEvidence.set(observation.evidenceDigest, group);
  }
  return [...byEvidence.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([evidenceDigest, group]) => {
    const byJudgement = new Map<string, HistoricalHumanObservation[]>();
    for (const observation of group) {
      const key = judgementIdentity(observation);
      const copies = byJudgement.get(key) ?? [];
      copies.push(observation);
      byJudgement.set(key, copies);
    }
    const judgements = [...byJudgement.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([judgementDigest, copies]) => {
      const first = copies[0]!;
      return {
        judgementDigest,
        reviewerId: first.reviewerId,
        rubricVersion: first.rubricVersion,
        releaseWorthy: first.releaseWorthy,
        archetypeFidelity: first.archetypeFidelity,
        signatureLegibility: first.signatureLegibility,
        genericity: first.genericity,
        hierarchyUsability: first.hierarchyUsability,
        responsiveCoherence: first.responsiveCoherence,
        confidence: first.confidence,
        defects: [...first.defects],
        rationale: first.rationale,
        judgedAt: first.judgedAt,
        observedInBatches: uniqueSorted(copies.map((item) => item.batchId)),
        carriedForward: copies.some((item) => !!item.carriedForwardFrom) || copies.length > 1,
      } satisfies HistoricalHumanJudgement;
    });
    const releaseValues = new Set(judgements.map((item) => item.releaseWorthy));
    const consensusReleaseWorthy = releaseValues.size === 1 ? judgements[0]!.releaseWorthy : null;
    const modelValues = new Set(group.map((item) => item.modelAccepted).filter((value): value is boolean => value !== undefined));
    const modelAccepted = modelValues.size === 1 ? [...modelValues][0]! : null;
    const modelHumanOutcome = consensusReleaseWorthy === null
      ? "disputed" as const
      : modelAccepted === null
        ? "unpaired" as const
        : modelAccepted && consensusReleaseWorthy
          ? "true-accept" as const
          : modelAccepted && !consensusReleaseWorthy
            ? "false-accept" as const
            : !modelAccepted && consensusReleaseWorthy
              ? "false-reject" as const
              : "true-reject" as const;
    return {
      evidenceDigest,
      itemIds: uniqueSorted(group.map((item) => item.itemId)),
      sourceTypes: uniqueSorted(group.map((item) => item.source)),
      archetypeIds: uniqueSorted(group.map((item) => item.archetypeId)),
      registerIds: uniqueSorted(group.map((item) => item.registerId)),
      pageKinds: uniqueSorted(group.map((item) => item.pageKind)) as ("marketing" | "editorial")[],
      authorityClass: "human-gold",
      currentReleaseAuthority: false,
      reviewerCount: new Set(judgements.map((item) => item.reviewerId)).size,
      consensusReleaseWorthy,
      modelAccepted,
      modelHumanOutcome,
      judgements,
    };
  });
}

function emptyOutcomes(): Record<HistoricalRegisterRunInput["outcome"], number> {
  return { complete: 0, rejected: 0, failed: 0, skipped: 0 };
}

export function buildHistoricalEvidenceIndex(
  rawRuns: readonly HistoricalRegisterRunInput[],
  humanObservations: readonly HistoricalHumanObservation[],
): HistoricalEvidenceIndex {
  const registerRuns = rawRuns.map(normalizeHistoricalRegisterRun).sort((left, right) =>
    left.batchId.localeCompare(right.batchId) || left.runId.localeCompare(right.runId) || left.outcome.localeCompare(right.outcome)
  );
  const humanBenchmarks = aggregateHistoricalHumanEvidence(humanObservations);
  const outcomes = emptyOutcomes();
  const authorityClasses: Record<HistoricalEvidenceAuthority, number> = {
    "human-gold": humanBenchmarks.length,
    "mechanical-regression": 0,
    "judge-only": 0,
    "operational-only": 0,
    "quarantined-positive": 0,
  };
  for (const run of registerRuns) {
    outcomes[run.outcome] += 1;
    authorityClasses[run.authorityClass] += 1;
  }
  const batches = uniqueSorted(registerRuns.map((item) => item.batchId)).map((batchId) => {
    const subset = registerRuns.filter((item) => item.batchId === batchId);
    const batchOutcomes = emptyOutcomes();
    subset.forEach((item) => { batchOutcomes[item.outcome] += 1; });
    return {
      batchId,
      runs: subset.length,
      spendUsd: Number(subset.reduce((sum, item) => sum + item.costUsd, 0).toFixed(8)),
      outcomes: batchOutcomes,
    };
  });
  const uniqueJudgements = new Set(humanBenchmarks.flatMap((item) => item.judgements.map((judgement) => judgement.judgementDigest))).size;
  const judgeCounts = new Map<string, { provider: string; modelId: string; rubricVersion: number; runs: number }>();
  const failureCounts = new Map<string, number>();
  for (const run of registerRuns) {
    if (run.failureCategory) failureCounts.set(run.failureCategory, (failureCounts.get(run.failureCategory) ?? 0) + 1);
    const judge = run.artifact?.judge;
    if (!judge) continue;
    const key = `${judge.provider}\u0000${judge.modelId}\u0000${judge.rubricVersion}`;
    const value = judgeCounts.get(key) ?? { provider: judge.provider, modelId: judge.modelId, rubricVersion: judge.rubricVersion, runs: 0 };
    value.runs += 1;
    judgeCounts.set(key, value);
  }
  const payload = { registerRuns, humanBenchmarks };
  return {
    schemaVersion: 1,
    sourceDigest: digest(payload),
    summary: {
      registerRuns: registerRuns.length,
      totalSpendUsd: Number(registerRuns.reduce((sum, item) => sum + item.costUsd, 0).toFixed(8)),
      outcomes,
      authorityClasses,
      costUsd: v7MetricDistribution(registerRuns.map((item) => item.costUsd)),
      rawHumanObservations: humanObservations.length,
      uniqueHumanJudgements: uniqueJudgements,
      humanBenchmarks: humanBenchmarks.length,
      humanReleaseWorthy: humanBenchmarks.filter((item) => item.consensusReleaseWorthy === true).length,
      humanRejected: humanBenchmarks.filter((item) => item.consensusReleaseWorthy === false).length,
      humanDisputed: humanBenchmarks.filter((item) => item.consensusReleaseWorthy === null).length,
      pairedModelHumanItems: humanBenchmarks.filter((item) => item.modelAccepted !== null).length,
      modelFalseAccepts: humanBenchmarks.filter((item) => item.modelHumanOutcome === "false-accept").length,
      modelFalseRejects: humanBenchmarks.filter((item) => item.modelHumanOutcome === "false-reject").length,
      artifacts: registerRuns.filter((item) => !!item.artifact).length,
      judgedArtifacts: registerRuns.filter((item) => !!item.artifact?.judge).length,
      judgeModels: [...judgeCounts.values()].sort((left, right) => left.provider.localeCompare(right.provider) || left.modelId.localeCompare(right.modelId)),
      failureCategories: [...failureCounts.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])).map(([category, runs]) => ({ category, runs })),
    },
    batches,
    registerRuns,
    humanBenchmarks,
    limits: [
      "Historical evidence never grants current release authority; repaired captures require fresh labels.",
      "Scores from different models, prompts, rubrics, or code digests must not be pooled as a causal comparison.",
      "Mechanical and provider failures are not aesthetic judgements.",
      "Model-accepted historical runs remain quarantined until current gates and independent human review pass.",
      "Carry-forward labels count once per evidence digest and reviewer judgement, not once per copied file.",
    ],
  };
}
