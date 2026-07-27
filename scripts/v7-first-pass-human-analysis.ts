import assert from "node:assert/strict";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import {
  analyzeV7RegisterCanary,
  isV7HumanLabel,
  type V7HumanDefect,
  type V7HumanLabel,
  type V7StudyItem,
} from "../src/core/v7/calibration-study.js";
import { orderV7RegisterCalibration, planV7RegisterCalibration } from "../src/core/v7/calibration-runner.js";
import { hasCompleteV7HumanEvidenceCoverage } from "../src/core/v7/review-evidence.js";
import { loadV7RegisterCanaryManifest } from "../src/core/v7/review-packet.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

type Ledger = {
  batchId: string;
  runs: readonly { id: string; status: string }[];
  carriedForward?: readonly { id: string; status: "complete" }[];
};

type HumanConsensus = "accepted" | "rejected" | "disputed";
type MachineDecision = "accepted" | "rejected";

type ResolvedCell = {
  itemId: string;
  sourceCellId: string;
  archetypeId: string;
  registerId: string;
  pageKind: "marketing" | "editorial";
  repeat: number;
  machineDecision: MachineDecision;
  /** True only when every repair audit confirms the human evidence still has the machine-judged pixels. */
  machineComparable: boolean;
  humanConsensus: HumanConsensus;
  reviewerAgreement: boolean;
  releaseWorthyRate: number;
  meanArchetypeFidelity: number;
  meanSignatureLegibility: number;
  meanGenericity: number;
  meanHierarchyUsability: number;
  meanResponsiveCoherence: number;
  defectUnion: readonly V7HumanDefect[];
  defectConsensus: readonly V7HumanDefect[];
  reviews: readonly {
    reviewerId: string;
    releaseWorthy: boolean;
    defects: readonly V7HumanDefect[];
    rationale: string;
    confidence: number;
  }[];
};

function mean(values: readonly number[]): number {
  return Number((values.reduce((total, value) => total + value, 0) / values.length).toFixed(4));
}

function summarize(cells: readonly ResolvedCell[]) {
  const labels = cells.flatMap((cell) => cell.reviews);
  return {
    cells: cells.length,
    reviews: labels.length,
    releaseWorthyRate: mean(labels.map((label) => Number(label.releaseWorthy))),
    meanArchetypeFidelity: mean(cells.map((cell) => cell.meanArchetypeFidelity)),
    meanSignatureLegibility: mean(cells.map((cell) => cell.meanSignatureLegibility)),
    meanGenericity: mean(cells.map((cell) => cell.meanGenericity)),
    meanHierarchyUsability: mean(cells.map((cell) => cell.meanHierarchyUsability)),
    meanResponsiveCoherence: mean(cells.map((cell) => cell.meanResponsiveCoherence)),
    humanConsensus: {
      accepted: cells.filter((cell) => cell.humanConsensus === "accepted").length,
      rejected: cells.filter((cell) => cell.humanConsensus === "rejected").length,
      disputed: cells.filter((cell) => cell.humanConsensus === "disputed").length,
    },
    machineDecision: {
      accepted: cells.filter((cell) => cell.machineDecision === "accepted").length,
      rejected: cells.filter((cell) => cell.machineDecision === "rejected").length,
    },
    machineComparableDecision: {
      accepted: cells.filter((cell) => cell.machineComparable && cell.machineDecision === "accepted").length,
      rejected: cells.filter((cell) => cell.machineComparable && cell.machineDecision === "rejected").length,
      incomparableChangedPixels: cells.filter((cell) => !cell.machineComparable).length,
    },
  };
}

function grouped(cells: readonly ResolvedCell[], key: (cell: ResolvedCell) => string) {
  const groups = new Map<string, ResolvedCell[]>();
  for (const cell of cells) groups.set(key(cell), [...(groups.get(key(cell)) ?? []), cell]);
  return [...groups.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([id, group]) => ({ id, ...summarize(group) }));
}

const sourceBatchId = option("source-batch") ?? "asa-v7-complete-page-first-pass-v1";
const reviewBatchId = option("batch") ?? `${sourceBatchId}-review`;
const sourceRoot = resolve(option("source-root") ?? join("output", "calibration", sourceBatchId));
const reviewRoot = resolve(option("review-root") ?? join(sourceRoot, "human-review-v1"));
const outputPath = resolve(option("output") ?? join(sourceRoot, "human-decision-report.json"));
const repairAuditPaths = (option("repair-audits") ?? "").split(",").filter(Boolean).map((path) => resolve(path));
const machineIncomparableItemIds = new Set<string>();
for (const path of repairAuditPaths) {
  const audit = JSON.parse(await readFile(path, "utf8")) as {
    changedCells?: readonly { itemId?: string }[];
  };
  assert.ok(Array.isArray(audit.changedCells), `${path} does not contain a changedCells audit trail.`);
  for (const cell of audit.changedCells) {
    assert.equal(typeof cell.itemId, "string", `${path} contains a changed cell without an itemId.`);
    machineIncomparableItemIds.add(cell.itemId!);
  }
}

const ledger = JSON.parse(await readFile(join(sourceRoot, "register-spend-ledger.json"), "utf8")) as Ledger;
assert.equal(ledger.batchId, sourceBatchId);
const manifest = await loadV7RegisterCanaryManifest(reviewRoot);
assert.equal(manifest.batchId, reviewBatchId);
assert.equal(manifest.assignments.length, 2, "Decision-grade analysis requires two independent reviewers.");
assert.equal(manifest.items.length, 72);
const plan = orderV7RegisterCalibration(planV7RegisterCalibration(sourceBatchId));
assert.equal(plan.length, manifest.items.length);

const itemById = new Map(manifest.items.map((item) => [item.itemId, item]));
const labelsByItem = new Map<string, V7HumanLabel[]>();
const allLabels: V7HumanLabel[] = [];
for (const assignment of manifest.assignments) {
  assert.equal(assignment.items.length, 72);
  for (const assigned of assignment.items) {
    const path = join(reviewRoot, "labels", assignment.reviewerId, `${assigned.blindId}.json`);
    const label = JSON.parse(await readFile(path, "utf8")) as unknown;
    const studyItem = itemById.get(assigned.itemId);
    assert.ok(studyItem, `Assignment references missing item ${assigned.itemId}.`);
    assert.ok(isV7HumanLabel(label), `Invalid label ${path}.`);
    assert.equal(label.batchId, reviewBatchId);
    assert.equal(label.reviewerId, assignment.reviewerId);
    assert.equal(label.blindId, assigned.blindId);
    assert.equal(label.rubricVersion, 3);
    assert.ok(hasCompleteV7HumanEvidenceCoverage(label, studyItem), `${path} lacks exact rubric-v3 evidence coverage.`);
    labelsByItem.set(assigned.itemId, [...(labelsByItem.get(assigned.itemId) ?? []), label]);
    allLabels.push(label);
  }
}
assert.equal(allLabels.length, 144);
assert.ok([...labelsByItem.values()].every((labels) => labels.length === 2));

const carriedIds = new Set((ledger.carriedForward ?? []).map((item) => item.id));
const machineByCell = new Map<string, MachineDecision>();
for (const run of ledger.runs) {
  if (run.status === "complete") machineByCell.set(run.id, "accepted");
  if (run.status === "rejected") machineByCell.set(run.id, "rejected");
}
for (const id of carriedIds) {
  assert.ok(!machineByCell.has(id), `${id} was both carried and rerun.`);
  machineByCell.set(id, "accepted");
}

const cells: ResolvedCell[] = manifest.items.map((item: V7StudyItem, index) => {
  const planned = plan[index]!;
  assert.equal(item.archetypeId, planned.archetypeId, `Item ${item.itemId} archetype/order mismatch.`);
  assert.equal(item.registerId, planned.registerId, `Item ${item.itemId} register/order mismatch.`);
  assert.equal(item.prompt, planned.prompt, `Item ${item.itemId} prompt/order mismatch.`);
  const labels = labelsByItem.get(item.itemId)!;
  const releases = labels.map((label) => label.releaseWorthy);
  const humanConsensus: HumanConsensus = releases.every(Boolean)
    ? "accepted"
    : releases.every((value) => !value)
      ? "rejected"
      : "disputed";
  const allDefects = [...new Set(labels.flatMap((label) => label.defects))].sort();
  const consensusDefects = allDefects.filter((defect) => labels.every((label) => label.defects.includes(defect)));
  const machineDecision = machineByCell.get(planned.legacyDesignId);
  assert.ok(machineDecision, `Missing machine decision for ${planned.legacyDesignId}.`);
  return {
    itemId: item.itemId,
    sourceCellId: planned.legacyDesignId,
    archetypeId: planned.archetypeId,
    registerId: planned.registerId,
    pageKind: planned.pageKind,
    repeat: planned.repeat,
    machineDecision,
    machineComparable: !machineIncomparableItemIds.has(item.itemId),
    humanConsensus,
    reviewerAgreement: humanConsensus !== "disputed",
    releaseWorthyRate: mean(labels.map((label) => Number(label.releaseWorthy))),
    meanArchetypeFidelity: mean(labels.map((label) => label.archetypeFidelity)),
    meanSignatureLegibility: mean(labels.map((label) => label.signatureLegibility)),
    meanGenericity: mean(labels.map((label) => label.genericity)),
    meanHierarchyUsability: mean(labels.map((label) => label.hierarchyUsability)),
    meanResponsiveCoherence: mean(labels.map((label) => label.responsiveCoherence)),
    defectUnion: allDefects,
    defectConsensus: consensusDefects,
    reviews: labels.map((label) => ({
      reviewerId: label.reviewerId,
      releaseWorthy: label.releaseWorthy,
      defects: label.defects,
      rationale: label.rationale,
      confidence: label.confidence,
    })),
  };
});

const officialGate = analyzeV7RegisterCanary(manifest.assignments, allLabels, manifest.items);
const agreements = cells.filter((cell) => cell.reviewerAgreement).length;
const reviewerAPositive = cells.filter((cell) => cell.reviews.find((review) => review.reviewerId === "reviewer-a")?.releaseWorthy).length;
const reviewerBPositive = cells.filter((cell) => cell.reviews.find((review) => review.reviewerId === "reviewer-b")?.releaseWorthy).length;
const observedAgreement = agreements / cells.length;
const expectedAgreement = (reviewerAPositive / cells.length) * (reviewerBPositive / cells.length) +
  ((cells.length - reviewerAPositive) / cells.length) * ((cells.length - reviewerBPositive) / cells.length);
const kappa = expectedAgreement === 1 ? 1 : (observedAgreement - expectedAgreement) / (1 - expectedAgreement);

const defectCounts = [...new Set(cells.flatMap((cell) => cell.defectUnion))].sort().map((defect) => ({
  defect,
  reviewerMentions: allLabels.filter((label) => label.defects.includes(defect)).length,
  itemUnionCount: cells.filter((cell) => cell.defectUnion.includes(defect)).length,
  itemConsensusCount: cells.filter((cell) => cell.defectConsensus.includes(defect)).length,
})).sort((left, right) => right.reviewerMentions - left.reviewerMentions || left.defect.localeCompare(right.defect));

const report = {
  schemaVersion: 1,
  sourceBatchId,
  reviewBatchId,
  analyzedAt: new Date().toISOString(),
  evidence: {
    rubricVersion: 3,
    reviewers: manifest.assignments.map((assignment) => assignment.reviewerId),
    requiredLabels: 144,
    receivedLabels: allLabels.length,
    exactCoverageLabels: allLabels.length,
  },
  officialGate,
  overall: summarize(cells),
  reviewerAgreement: {
    agreedCells: agreements,
    disputedCells: cells.length - agreements,
    observedRate: Number(observedAgreement.toFixed(4)),
    cohensKappa: Number(kappa.toFixed(4)),
  },
  modelComparison: {
    comparisonBasis: repairAuditPaths.length === 0 ? "unrepaired-machine-pixels" : "exact-machine-judged-pixels-only",
    repairAuditPaths,
    comparableCells: cells.filter((cell) => cell.machineComparable).map((cell) => cell.itemId),
    incomparableChangedPixelCells: cells.filter((cell) => !cell.machineComparable).map((cell) => cell.itemId),
    machineAcceptedHumanConsensusRejected: cells.filter((cell) => cell.machineComparable && cell.machineDecision === "accepted" && cell.humanConsensus === "rejected").map((cell) => cell.itemId),
    machineRejectedHumanConsensusAccepted: cells.filter((cell) => cell.machineComparable && cell.machineDecision === "rejected" && cell.humanConsensus === "accepted").map((cell) => cell.itemId),
    machineAcceptedHumanDisputed: cells.filter((cell) => cell.machineComparable && cell.machineDecision === "accepted" && cell.humanConsensus === "disputed").map((cell) => cell.itemId),
    machineRejectedHumanDisputed: cells.filter((cell) => cell.machineComparable && cell.machineDecision === "rejected" && cell.humanConsensus === "disputed").map((cell) => cell.itemId),
    incomparableMachineAccepted: cells.filter((cell) => !cell.machineComparable && cell.machineDecision === "accepted").map((cell) => cell.itemId),
    incomparableMachineRejected: cells.filter((cell) => !cell.machineComparable && cell.machineDecision === "rejected").map((cell) => cell.itemId),
  },
  defectCounts,
  byArchetype: grouped(cells, (cell) => cell.archetypeId),
  byRegister: grouped(cells, (cell) => cell.registerId),
  byPageKind: grouped(cells, (cell) => cell.pageKind),
  byRepeat: grouped(cells, (cell) => `r${cell.repeat}`),
  cells,
};

await mkdir(dirname(outputPath), { recursive: true });
const temporary = `${outputPath}.tmp`;
await writeFile(temporary, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await rename(temporary, outputPath);
console.log(JSON.stringify({
  outputPath,
  passed: officialGate.passed,
  overall: report.overall,
  reviewerAgreement: report.reviewerAgreement,
  modelComparison: Object.fromEntries(Object.entries(report.modelComparison).map(([key, value]) =>
    [key, Array.isArray(value) ? value.length : value])),
  defectCounts: report.defectCounts,
  byRegister: report.byRegister,
}, null, 2));
