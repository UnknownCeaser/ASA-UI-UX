import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { JobCostMeter } from "../src/core/generation/cost-meter.js";
import { getAsaModel } from "../src/core/generation/model-config.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import type { PageDocument } from "../src/core/v7/contracts.js";
import { V7_RENDERED_ARTISTRY_POLICY } from "../src/core/v7/artistry-policy.js";
import { getArchetypeRegister } from "../src/core/v7/profiles.js";
import { computeV7VisualDigest } from "../src/core/v7/review-evidence.js";
import type { V7HumanLabel, V7StudyItem } from "../src/core/v7/calibration-study.js";
import {
  evaluateRenderedDistinctiveness,
  type V7CapturedCandidate,
  type V7VisualCandidate,
  type V7VisualJudgement,
  V7_VISUAL_VIEWPORTS,
} from "../src/core/v7/visual-evidence.js";
import { createProductionVisualJudge, V7_VISUAL_JUDGE_RUBRIC_VERSION } from "../src/core/v7/visual-judge.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, child]) => child !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
    .join(",")}}`;
}

function sha256(value: string | Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${canonical(value)}\n`, "utf8");
  await rename(temporary, path);
}

interface CanaryManifest {
  batchId: string;
  mechanicalGate: string;
  items: V7StudyItem[];
  assignments: Array<{ items: Array<{ blindId: string; itemId: string }> }>;
  protocol?: { rubricVersion?: number };
}

interface JudgeAttempt {
  itemId: string;
  status: "complete" | "failed";
  costUsd: number;
  calls: number;
  judgement?: V7VisualJudgement;
  error?: string;
}

interface JudgeLedger {
  schemaVersion: 1;
  rubricVersion: 2;
  sourceBatchId: string;
  ceilingUsd: number;
  reservePerCellUsd: number;
  spentUsd: number;
  model: { provider: string; modelId: string; api: string };
  attempts: JudgeAttempt[];
  unpricedModels: string[];
  notes?: string[];
}

function modelPass(judgement: V7VisualJudgement): boolean {
  return judgement.verifierScore >= V7_RENDERED_ARTISTRY_POLICY.verifierMinimum &&
    judgement.signatureLegibilityScore >= V7_RENDERED_ARTISTRY_POLICY.signatureLegibilityMinimum &&
    judgement.genericityScore <= V7_RENDERED_ARTISTRY_POLICY.genericityMaximum;
}

function normalizedHumanScore(value: number): number {
  return Number((((value - 1) / 4) * 100).toFixed(2));
}

async function labelsByItem(root: string, manifest: CanaryManifest): Promise<Map<string, V7HumanLabel[]>> {
  const blindToItem = new Map(manifest.assignments.flatMap((assignment) =>
    assignment.items.map((item) => [item.blindId, item.itemId] as const)));
  const result = new Map<string, V7HumanLabel[]>();
  const labelsRoot = join(root, "labels");
  for (const reviewer of await readdir(labelsRoot)) {
    for (const filename of (await readdir(join(labelsRoot, reviewer))).filter((name) => name.endsWith(".json"))) {
      const label = JSON.parse(await readFile(join(labelsRoot, reviewer, filename), "utf8")) as V7HumanLabel;
      const itemId = blindToItem.get(label.blindId);
      if (!itemId) throw new Error(`Human label ${label.blindId} is outside the canary manifest.`);
      result.set(itemId, [...(result.get(itemId) ?? []), label]);
    }
  }
  return result;
}

const execute = process.argv.includes("--execute");
const sourceRoot = resolve(option("source") ?? "output/calibration/asa-v7-agentic-visual-canary-v2");
const outputRoot = resolve(option("output") ?? join(sourceRoot, "vision-judge-grok45-v2"));
const panelRoot = resolve(option("panel") ?? "output/calibration/asa-v7-grok45-authoring-panel-v1");
const ceilingUsd = Number(option("max-cost-usd") ?? 2);
const reservePerCellUsd = Number(option("reserve-per-cell-usd") ?? 0.30);
if (!Number.isFinite(ceilingUsd) || ceilingUsd <= 0 || !Number.isFinite(reservePerCellUsd) || reservePerCellUsd <= 0) {
  throw new Error("The judge ceiling and per-cell reserve must be positive numbers.");
}
if (!execute) throw new Error("Paid vision judging requires --execute.");

const manifestBytes = await readFile(join(sourceRoot, "canary-manifest.json"));
const manifest = JSON.parse(manifestBytes.toString("utf8")) as CanaryManifest;
assert.equal(manifest.mechanicalGate, "passed", "The source canary has not passed its mechanical gate.");
assert.equal(manifest.items.length, 6, "The vision canary must contain exactly six cells.");
const humanLabels = await labelsByItem(sourceRoot, manifest);
assert.ok(manifest.items.every((item) => humanLabels.get(item.itemId)?.length === 2), "Every cell requires two human labels before model judging.");

const configuredModel = getAsaModel("visual-judge");
if (!(configuredModel.input ?? []).includes("image")) throw new Error("The configured visual judge is not image-capable.");
const modelIdentity = {
  provider: String(configuredModel.provider),
  modelId: configuredModel.id,
  api: String(configuredModel.api),
};
const ledgerPath = join(outputRoot, "vision-spend-ledger.json");
let ledger: JudgeLedger;
try {
  ledger = JSON.parse(await readFile(ledgerPath, "utf8")) as JudgeLedger;
  assert.equal(ledger.sourceBatchId, manifest.batchId);
  assert.equal(ledger.rubricVersion, V7_VISUAL_JUDGE_RUBRIC_VERSION);
  assert.equal(ledger.ceilingUsd, ceilingUsd);
  assert.deepEqual(ledger.model, modelIdentity);
  const zeroCallSuccesses = ledger.attempts.filter((attempt) =>
    attempt.status === "complete" && attempt.costUsd > 0 && attempt.calls === 0);
  if (zeroCallSuccesses.length > 0) {
    for (const attempt of zeroCallSuccesses) attempt.calls = 1;
    ledger.notes = [...(ledger.notes ?? []),
      `Corrected ${zeroCallSuccesses.length} successful minimum call counts after the initial harness retained live CostSnapshot role buckets.`];
  }
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  ledger = {
    schemaVersion: 1,
    rubricVersion: V7_VISUAL_JUDGE_RUBRIC_VERSION,
    sourceBatchId: manifest.batchId,
    ceilingUsd,
    reservePerCellUsd,
    spentUsd: 0,
    model: modelIdentity,
    attempts: [],
    unpricedModels: [],
  };
}
if (ledger.spentUsd > ceilingUsd) throw new Error("The existing ledger already exceeds the authorized ceiling.");

const candidates = new Map<string, V7VisualCandidate>();
const captured = new Map<string, V7CapturedCandidate>();
for (const item of manifest.items) {
  assert.ok(item.registerId && item.runId, `${item.itemId} lacks register/run provenance.`);
  const document = JSON.parse(await readFile(join(panelRoot, "cells", item.runId, "document.json"), "utf8")) as PageDocument;
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((diagnostic) => diagnostic.message).join("; "));
  assert.ok(compiled.page);
  const register = getArchetypeRegister(item.archetypeId, item.registerId);
  assert.ok(register, `Missing governed register ${item.archetypeId}/${item.registerId}.`);
  const html = await readFile(join(sourceRoot, item.previewPath), "utf8");
  const pngs = await Promise.all(item.capturePaths.map((path) => readFile(join(sourceRoot, path))));
  assert.equal(computeV7VisualDigest(pngs), item.visualDigest, `${item.itemId} capture digest mismatch.`);
  candidates.set(item.itemId, {
    candidateId: item.itemId,
    archetypeId: item.archetypeId,
    registerId: item.registerId,
    html,
    staticAssessment: compiled.page.distinctiveness,
    verifierRubric: register.verifierRubric,
  });
  captured.set(item.itemId, {
    candidateId: item.itemId,
    archetypeId: item.archetypeId,
    registerId: item.registerId,
    captures: V7_VISUAL_VIEWPORTS.map((viewport, index) => ({ viewport, png: pngs[index]! })),
  });
}

const meter = new JobCostMeter();
const productionJudge = createProductionVisualJudge({ meter });
const completed = new Map(ledger.attempts
  .filter((attempt): attempt is JudgeAttempt & { judgement: V7VisualJudgement } => attempt.status === "complete" && !!attempt.judgement)
  .map((attempt) => [attempt.itemId, attempt.judgement]));
let diagnosticValidated = completed.size > 0;

const persistLedger = async (): Promise<void> => {
  const snapshot = meter.snapshot();
  ledger.spentUsd = Number(ledger.attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0).toFixed(8));
  ledger.unpricedModels = [...new Set([...ledger.unpricedModels, ...snapshot.unpriced])];
  await writeJson(ledgerPath, ledger);
};

const guardedJudge = async (input: Parameters<typeof productionJudge>[0]): Promise<V7VisualJudgement> => {
  const prior = completed.get(input.candidate.candidateId);
  if (prior) return prior;
  const remainingBeforeCall = ceilingUsd - ledger.spentUsd;
  if (remainingBeforeCall + 1e-9 < reservePerCellUsd) {
    throw new Error(`Spend guard stopped before ${input.candidate.candidateId}: $${ledger.spentUsd.toFixed(4)} spent with a $${reservePerCellUsd.toFixed(2)} reserve against the $${ceilingUsd.toFixed(2)} ceiling.`);
  }
  const before = meter.snapshot();
  const callsBefore = before.roles.reduce((sum, role) => sum + role.calls, 0);
  try {
    const judgement = await productionJudge(input);
    const after = meter.snapshot();
    const costUsd = Number((after.totalUsd - before.totalUsd).toFixed(8));
    // CostSnapshot role entries are live meter buckets, so capture the primitive call count before
    // invoking the provider rather than subtracting the later-mutated role objects.
    const calls = after.roles.reduce((sum, role) => sum + role.calls, 0) - callsBefore;
    ledger.attempts.push({ itemId: input.candidate.candidateId, status: "complete", costUsd, calls, judgement });
    completed.set(input.candidate.candidateId, judgement);
    await persistLedger();
    if (ledger.spentUsd > ceilingUsd + 1e-9) throw new Error(`The vision judge exceeded the $${ceilingUsd.toFixed(2)} ceiling.`);
    if (!diagnosticValidated) {
      if (calls < 1 || ledger.unpricedModels.length > 0 || costUsd <= 0) {
        throw new Error("The diagnostic cell did not return valid priced usage.");
      }
      const projected = costUsd * manifest.items.length;
      if (projected > ceilingUsd) {
        throw new Error(`The diagnostic cell cost $${costUsd.toFixed(4)}, projecting $${projected.toFixed(4)} for six cells above the ceiling.`);
      }
      diagnosticValidated = true;
    }
    return judgement;
  } catch (error) {
    const after = meter.snapshot();
    const costUsd = Number((after.totalUsd - before.totalUsd).toFixed(8));
    const calls = after.roles.reduce((sum, role) => sum + role.calls, 0) - callsBefore;
    if (!ledger.attempts.some((attempt) => attempt.itemId === input.candidate.candidateId && attempt.status === "complete")) {
      ledger.attempts.push({
        itemId: input.candidate.candidateId,
        status: "failed",
        costUsd,
        calls,
        error: error instanceof Error ? error.message : String(error),
      });
      await persistLedger();
    }
    throw error;
  }
};

const reports = [];
let failure: string | undefined;
try {
  for (const pageKind of ["marketing", "editorial"] as const) {
    const groupItems = manifest.items
      .filter((item) => item.caseId === `family-${pageKind}`)
      .sort((left, right) => left.itemId.localeCompare(right.itemId));
    assert.equal(groupItems.length, 3, `Expected three ${pageKind} cells.`);
    const groupCandidates = groupItems.map((item) => candidates.get(item.itemId)!);
    reports.push(await evaluateRenderedDistinctiveness(groupCandidates, {
      capture: async () => groupItems.map((item) => captured.get(item.itemId)!),
      judge: guardedJudge,
    }));
  }
} catch (error) {
  failure = error instanceof Error ? error.message : String(error);
}

const resultById = new Map(reports.flatMap((report) => report.candidates).map((item) => [item.candidateId, item]));
const comparisons = manifest.items.flatMap((item) => {
  const judgement = completed.get(item.itemId);
  if (!judgement) return [];
  const labels = humanLabels.get(item.itemId)!;
  const mean = (select: (label: V7HumanLabel) => number): number => labels.reduce((sum, label) => sum + select(label), 0) / labels.length;
  const humanRelease = labels.every((label) => label.releaseWorthy);
  const modelRelease = judgement.releaseRecommendation ?? modelPass(judgement);
  return [{
    itemId: item.itemId,
    archetypeId: item.archetypeId,
    registerId: item.registerId,
    pageKind: item.caseId?.replace("family-", ""),
    human: {
      reviewers: labels.length,
      releaseWorthy: humanRelease,
      verifierScore: normalizedHumanScore(mean((label) => label.archetypeFidelity)),
      signatureLegibilityScore: normalizedHumanScore(mean((label) => label.signatureLegibility)),
      genericityScore: normalizedHumanScore(mean((label) => label.genericity)),
    },
    model: {
      releaseWorthy: modelRelease,
      verifierScore: judgement.verifierScore,
      signatureLegibilityScore: judgement.signatureLegibilityScore,
      genericityScore: judgement.genericityScore,
      hierarchyUsabilityScore: judgement.hierarchyUsabilityScore,
      responsiveCoherenceScore: judgement.responsiveCoherenceScore,
      decisionKind: judgement.releaseRecommendation === undefined ? "legacy-policy-thresholds" : "rubric-v2-recommendation",
      findings: judgement.findings,
    },
    releaseAgreement: humanRelease === modelRelease,
    phase3Status: resultById.get(item.itemId)?.status ?? "not-evaluated",
  }];
});
const complete = completed.size === manifest.items.length && !failure;
const modelScoreMeans = comparisons.length > 0 ? {
  verifier: Number((comparisons.reduce((sum, item) => sum + item.model.verifierScore, 0) / comparisons.length).toFixed(4)),
  signatureLegibility: Number((comparisons.reduce((sum, item) => sum + item.model.signatureLegibilityScore, 0) / comparisons.length).toFixed(4)),
  genericity: Number((comparisons.reduce((sum, item) => sum + item.model.genericityScore, 0) / comparisons.length).toFixed(4)),
} : null;
const thresholdPassCounts = {
  verifier: comparisons.filter((item) => item.model.verifierScore >= V7_RENDERED_ARTISTRY_POLICY.verifierMinimum).length,
  signatureLegibility: comparisons.filter((item) => item.model.signatureLegibilityScore >= V7_RENDERED_ARTISTRY_POLICY.signatureLegibilityMinimum).length,
  genericity: comparisons.filter((item) => item.model.genericityScore <= V7_RENDERED_ARTISTRY_POLICY.genericityMaximum).length,
};
const findingCounts = comparisons.flatMap((item) => item.model.findings).reduce<Record<string, number>>((counts, finding) => {
  counts[finding.category] = (counts[finding.category] ?? 0) + 1;
  return counts;
}, {});
const report = {
  schemaVersion: 1,
  sourceBatchId: manifest.batchId,
  sourceManifestDigest: sha256(manifestBytes),
  state: complete ? "complete" : "stopped",
  completedCells: completed.size,
  requiredCells: manifest.items.length,
  ceilingUsd,
  spentUsd: ledger.spentUsd,
  diagnosticValidated,
  model: modelIdentity,
  rubricComparison: {
    humanRubricVersion: manifest.protocol?.rubricVersion ?? null,
    modelRubricVersion: V7_VISUAL_JUDGE_RUBRIC_VERSION,
    primarySignal: "release-decision-agreement",
    descriptiveScoreMapping: "human 1-5 normalized with (score - 1) / 4 * 100",
  },
  mechanicalGate: manifest.mechanicalGate,
  humanLabels: 12,
  comparisons,
  modelScoreMeans,
  thresholdPassCounts,
  findingCounts,
  humanReleaseWorthyRate: comparisons.length > 0
    ? Number((comparisons.filter((item) => item.human.releaseWorthy).length / comparisons.length).toFixed(4))
    : null,
  releaseAgreementRate: comparisons.length > 0
    ? Number((comparisons.filter((item) => item.releaseAgreement).length / comparisons.length).toFixed(4))
    : null,
  modelReleaseWorthyRate: comparisons.length > 0
    ? Number((comparisons.filter((item) => item.model.releaseWorthy).length / comparisons.length).toFixed(4))
    : null,
  ...(failure ? { failure } : {}),
  generatedAt: new Date().toISOString(),
};
await writeJson(join(outputRoot, "vision-judge-report.json"), report);
await persistLedger();
console.log(JSON.stringify(report, null, 2));
if (!complete) process.exitCode = 1;
