import { createHash } from "node:crypto";

export const V7_HUMAN_RUBRIC_VERSION = 3 as const;
export const V7_SUPPORTED_HUMAN_RUBRIC_VERSIONS = [1, 2, V7_HUMAN_RUBRIC_VERSION] as const;
export type V7HumanRubricVersion = typeof V7_SUPPORTED_HUMAN_RUBRIC_VERSIONS[number];

export const V7_HUMAN_DEFECTS = [
  "broken-layout",
  "overflow-or-clipping",
  "illegible-text",
  "broken-or-missing-asset",
  "generic-composition",
  "archetype-mismatch",
  "weak-hierarchy",
  "responsive-collapse",
  "interaction-confusion",
] as const;

export type V7HumanDefect = typeof V7_HUMAN_DEFECTS[number];
export type V7StudySource = "v5-control" | "v7-calibration";

export interface V7ReviewEvidenceImage {
  path: string;
  viewport: "narrow" | "medium" | "wide";
}

export interface V7ReviewEvidenceView {
  id: string;
  label: string;
  kind: "viewport" | "full-page" | "section";
  images: readonly V7ReviewEvidenceImage[];
  nodeId?: string;
}

export interface V7StudyItem {
  itemId: string;
  source: V7StudySource;
  archetypeId: string;
  registerId?: string;
  prompt: string;
  previewPath: string;
  capturePaths: readonly string[];
  /** Ordered, complete human-review evidence. Rubric v3 labels require every view to be opened. */
  reviewEvidence?: readonly V7ReviewEvidenceView[];
  runId?: string;
  caseId?: string;
  repeat?: number;
  digest: string;
  /** Ordered viewport-capture digest; unlike HTML digest, unaffected by unrelated global CSS text. */
  visualDigest?: string;
}

export interface V7CalibrationStudyManifest {
  schemaVersion: 1;
  batchId: string;
  createdAt: string;
  state: "prepared" | "canary" | "collecting" | "review" | "complete";
  repository: {
    commit: string;
    dirty: boolean;
    treeDigest: string;
  };
  corpus: {
    id: string;
    digest: string;
    requiredRuns: number;
  };
  catalogDigest: string;
  policy: {
    version: number;
    digest: string;
    thresholds: Record<string, number>;
  };
  models: {
    author: { provider: string; modelId: string; api: string };
    visualJudge: { provider: string; modelId: string; api: string; imageInput: boolean };
  };
  budget: {
    ceilingUsd: number;
    reservePerRunUsd: number;
    spentUsd: number;
    unpricedModels: readonly string[];
  };
  controls: {
    sourceDirectory: string;
    sourceDigest: string;
    selectionKind: "unpaired-diversity-panel";
    limitation: string;
    itemIds: readonly string[];
  };
  protocol: {
    modelScoresHiddenFromHumans: true;
    randomizedOrder: true;
    primaryReviewerCoversEveryV7Run: true;
    overlapReviewCount: 24;
    earlySuccessAllowed: false;
    earlyFailureAllowed: true;
  };
  items: readonly V7StudyItem[];
}

export interface V7BlindedAssignmentItem {
  blindId: string;
  itemId: string;
  archetypeId: string;
  registerId?: string;
  prompt: string;
}

export interface V7BlindedAssignment {
  schemaVersion: 1;
  batchId: string;
  reviewerId: string;
  rubricVersion: V7HumanRubricVersion;
  /** Stable seed that preserves reviewer order across repair batches. */
  sequenceVersion?: string;
  items: readonly V7BlindedAssignmentItem[];
}

export interface V7CarriedForwardLabelProvenance {
  batchId: string;
  blindId: string;
  visualDigest: string;
  judgedAt: string;
}

export interface V7HumanLabel {
  schemaVersion: 1;
  batchId: string;
  reviewerId: string;
  blindId: string;
  rubricVersion: V7HumanRubricVersion;
  releaseWorthy: boolean;
  archetypeFidelity: number;
  signatureLegibility: number;
  genericity: number;
  hierarchyUsability: number;
  responsiveCoherence: number;
  defects: readonly V7HumanDefect[];
  confidence: number;
  rationale: string;
  judgedAt: string;
  evidenceCoverage?: {
    schemaVersion: 1;
    visualDigest: string;
    viewedEvidenceIds: readonly string[];
    completedAt: string;
  };
  carriedForwardFrom?: V7CarriedForwardLabelProvenance;
}

export interface V7ModelDecision {
  itemId: string;
  accepted: boolean;
}

function sha256(value: string): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function deterministicRank(seed: string, value: string): string {
  return sha256(`${seed}\u0000${value}`);
}

/** Stable randomization: assignments can be reproduced without revealing model outcomes. */
export function createV7BlindedAssignment(
  batchId: string,
  reviewerId: string,
  items: readonly V7StudyItem[],
  options: { v7Limit?: number; includeControls?: boolean; sequenceVersion?: string } = {},
): V7BlindedAssignment {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(batchId)) throw new Error("Unsafe calibration batch id.");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(reviewerId)) throw new Error("Unsafe reviewer id.");
  if (options.sequenceVersion && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(options.sequenceVersion)) {
    throw new Error("Unsafe reviewer sequence version.");
  }
  const sequenceSeed = options.sequenceVersion ?? batchId;
  const v7 = items.filter((item) => item.source === "v7-calibration");
  const controls = options.includeControls === false ? [] : items.filter((item) => item.source === "v5-control");
  const limit = options.v7Limit === undefined ? v7.length : Math.max(0, Math.min(v7.length, Math.round(options.v7Limit)));
  const selectedV7: V7StudyItem[] = [];
  const strata = new Map<string, V7StudyItem[]>();
  for (const item of v7) {
    const group = strata.get(item.archetypeId) ?? [];
    group.push(item);
    strata.set(item.archetypeId, group);
  }
  for (const group of strata.values()) {
    group.sort((left, right) => deterministicRank(`${sequenceSeed}:sample`, left.itemId)
      .localeCompare(deterministicRank(`${sequenceSeed}:sample`, right.itemId)));
  }
  const archetypes = [...strata.keys()].sort();
  for (let index = 0; selectedV7.length < limit; index += 1) {
    let added = false;
    for (const archetype of archetypes) {
      const item = strata.get(archetype)?.[index];
      if (item && selectedV7.length < limit) {
        selectedV7.push(item);
        added = true;
      }
    }
    if (!added) break;
  }
  const selected = [...selectedV7, ...controls]
    .sort((left, right) => deterministicRank(`${sequenceSeed}:${reviewerId}:order`, left.itemId)
      .localeCompare(deterministicRank(`${sequenceSeed}:${reviewerId}:order`, right.itemId)));
  return {
    schemaVersion: 1,
    batchId,
    reviewerId,
    rubricVersion: V7_HUMAN_RUBRIC_VERSION,
    ...(options.sequenceVersion ? { sequenceVersion: options.sequenceVersion } : {}),
    items: selected.map((item) => ({
      blindId: createHash("sha256").update(`${batchId}\u0000${reviewerId}\u0000${item.itemId}`).digest("hex").slice(0, 16),
      itemId: item.itemId,
      archetypeId: item.archetypeId,
      ...(item.registerId ? { registerId: item.registerId } : {}),
      prompt: item.prompt,
    })),
  };
}

export interface V7RegisterCanaryArchetypeResult {
  archetypeId: string;
  reviews: number;
  releaseWorthyRate: number;
  meanArchetypeFidelity: number;
  meanSignatureLegibility: number;
  meanGenericity: number;
  meanHierarchyUsability: number;
  meanResponsiveCoherence: number;
  passed: boolean;
}

/**
 * Blocking defect classes, per the rubric-v4 release-severity anchor.
 *
 * `broken-or-missing-asset` is deliberately absent. The standing missing-imagery directive holds that
 * absent illustration/photography is expected in a provider-free corpus and must not be filed at all,
 * so it can never block a release. Including it here was actively harmful, because consensus requires
 * only that *every* reviewer filed *some* mechanical defect — not the same one. One reviewer filing a
 * missing image would combine with another reviewer's genuine finding to manufacture a consensus that
 * neither reviewer actually reached. That is what failed `v7-family-expansion-diorama-steampunk-v2`,
 * whose aggregate axes had all passed.
 */
const V7_CONSENSUS_MECHANICAL_DEFECTS = new Set<V7HumanDefect>([
  "broken-layout",
  "overflow-or-clipping",
  "illegible-text",
  "responsive-collapse",
  "interaction-confusion",
]);

/** Apply the approved archetype-average policy to a blinded two-reviewer register canary. */
export function analyzeV7RegisterCanary(
  assignments: readonly V7BlindedAssignment[],
  labels: readonly V7HumanLabel[],
  items: readonly V7StudyItem[],
): {
  complete: boolean;
  missingItemIds: readonly string[];
  consensusMechanicalDefectItemIds: readonly string[];
  archetypes: readonly V7RegisterCanaryArchetypeResult[];
  passed: boolean;
} {
  const itemById = new Map(items.filter((item) => item.source === "v7-calibration").map((item) => [item.itemId, item]));
  const itemByBlind = new Map<string, V7StudyItem>();
  for (const assignment of assignments) {
    for (const assigned of assignment.items) {
      const item = itemById.get(assigned.itemId);
      if (item) itemByBlind.set(`${assignment.reviewerId}\u0000${assigned.blindId}`, item);
    }
  }
  const labelsByItem = new Map<string, V7HumanLabel[]>();
  for (const label of labels) {
    if (!isV7HumanLabel(label)) throw new Error("Invalid human canary label.");
    const assignment = assignments.find((candidate) => candidate.reviewerId === label.reviewerId);
    if (!assignment || assignment.rubricVersion !== label.rubricVersion) throw new Error("Human label rubric does not match its assignment.");
    const item = itemByBlind.get(`${label.reviewerId}\u0000${label.blindId}`);
    if (!item) throw new Error(`Canary label ${label.reviewerId}/${label.blindId} has no assignment.`);
    if (label.rubricVersion >= 3) {
      const required = item.reviewEvidence?.map((view) => view.id).sort() ?? [];
      const viewed = [...(label.evidenceCoverage?.viewedEvidenceIds ?? [])].sort();
      if (!item.visualDigest || label.evidenceCoverage?.visualDigest !== item.visualDigest || required.length === 0 ||
          required.length !== viewed.length || !required.every((id, index) => id === viewed[index])) {
        throw new Error(`Canary label ${label.reviewerId}/${label.blindId} lacks complete whole-page evidence coverage.`);
      }
    }
    const bucket = labelsByItem.get(item.itemId) ?? [];
    if (bucket.some((candidate) => candidate.reviewerId === label.reviewerId)) throw new Error(`Duplicate canary label for ${label.reviewerId}/${item.itemId}.`);
    bucket.push(label);
    labelsByItem.set(item.itemId, bucket);
  }
  const missingItemIds = [...itemById.keys()].filter((itemId) => new Set((labelsByItem.get(itemId) ?? []).map((label) => label.reviewerId)).size < 2).sort();
  const consensusMechanicalDefectItemIds = [...itemById.keys()].filter((itemId) => {
    const itemLabels = labelsByItem.get(itemId) ?? [];
    return itemLabels.length >= 2 && itemLabels.every((label) =>
      label.defects.some((defect) => V7_CONSENSUS_MECHANICAL_DEFECTS.has(defect))
    );
  }).sort();
  const mean = (values: readonly number[]): number => Number((values.reduce((total, value) => total + value, 0) / Math.max(1, values.length)).toFixed(4));
  const archetypes = [...new Set([...itemById.values()].map((item) => item.archetypeId))].sort().map((archetypeId) => {
    const itemIds = [...itemById.values()].filter((item) => item.archetypeId === archetypeId).map((item) => item.itemId);
    const reviews = itemIds.flatMap((itemId) => labelsByItem.get(itemId) ?? []);
    const releaseWorthyRate = mean(reviews.map((label) => label.releaseWorthy ? 1 : 0));
    const meanArchetypeFidelity = mean(reviews.map((label) => label.archetypeFidelity));
    const meanSignatureLegibility = mean(reviews.map((label) => label.signatureLegibility));
    const meanGenericity = mean(reviews.map((label) => label.genericity));
    const meanHierarchyUsability = mean(reviews.map((label) => label.hierarchyUsability));
    const meanResponsiveCoherence = mean(reviews.map((label) => label.responsiveCoherence));
    return {
      archetypeId,
      reviews: reviews.length,
      releaseWorthyRate,
      meanArchetypeFidelity,
      meanSignatureLegibility,
      meanGenericity,
      meanHierarchyUsability,
      meanResponsiveCoherence,
      passed: reviews.length > 0 && releaseWorthyRate >= 0.75 && meanArchetypeFidelity >= 4 &&
        meanSignatureLegibility >= 4 && meanHierarchyUsability >= 3.5 &&
        meanResponsiveCoherence >= 3.5 && meanGenericity <= 2,
    };
  });
  const complete = missingItemIds.length === 0;
  const expectedArchetypeCount = new Set([...itemById.values()].map((item) => item.archetypeId)).size;
  return {
    complete,
    missingItemIds,
    consensusMechanicalDefectItemIds,
    archetypes,
    passed: complete && consensusMechanicalDefectItemIds.length === 0 &&
      expectedArchetypeCount > 0 && archetypes.length === expectedArchetypeCount && archetypes.every((item) => item.passed),
  };
}

function score(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5;
}

export function isV7HumanLabel(value: unknown): value is V7HumanLabel {
  if (!value || typeof value !== "object") return false;
  const label = value as Partial<V7HumanLabel>;
  const provenance = label.carriedForwardFrom;
  const validProvenance = provenance === undefined || (!!provenance && typeof provenance === "object" &&
    typeof provenance.batchId === "string" && typeof provenance.blindId === "string" &&
    /^sha256:[a-f0-9]{64}$/.test(provenance.visualDigest) &&
    typeof provenance.judgedAt === "string" && !Number.isNaN(Date.parse(provenance.judgedAt))
  );
  const coverage = label.evidenceCoverage;
  const validCoverage = coverage === undefined || (!!coverage && typeof coverage === "object" &&
    coverage.schemaVersion === 1 && /^sha256:[a-f0-9]{64}$/.test(coverage.visualDigest) &&
    Array.isArray(coverage.viewedEvidenceIds) && coverage.viewedEvidenceIds.length > 0 &&
    new Set(coverage.viewedEvidenceIds).size === coverage.viewedEvidenceIds.length &&
    coverage.viewedEvidenceIds.every((id) => typeof id === "string" && /^[a-z0-9][a-z0-9:_-]{0,127}$/.test(id)) &&
    typeof coverage.completedAt === "string" && !Number.isNaN(Date.parse(coverage.completedAt))
  );
  return label.schemaVersion === 1 && V7_SUPPORTED_HUMAN_RUBRIC_VERSIONS.includes(label.rubricVersion as V7HumanRubricVersion) &&
    typeof label.batchId === "string" && typeof label.reviewerId === "string" && typeof label.blindId === "string" &&
    typeof label.releaseWorthy === "boolean" && score(label.archetypeFidelity) && score(label.signatureLegibility) &&
    score(label.genericity) && score(label.hierarchyUsability) && score(label.responsiveCoherence) && score(label.confidence) &&
    Array.isArray(label.defects) && new Set(label.defects).size === label.defects.length &&
    label.defects.every((defect) => V7_HUMAN_DEFECTS.includes(defect)) &&
    typeof label.rationale === "string" && label.rationale.length <= 2_000 &&
    typeof label.judgedAt === "string" && !Number.isNaN(Date.parse(label.judgedAt)) && validProvenance && validCoverage &&
    (Number(label.rubricVersion) < 3 || coverage !== undefined);
}

function cohenKappa(pairs: readonly [boolean, boolean][]): number | null {
  if (pairs.length === 0) return null;
  const observed = pairs.filter(([left, right]) => left === right).length / pairs.length;
  const leftYes = pairs.filter(([left]) => left).length / pairs.length;
  const rightYes = pairs.filter(([, right]) => right).length / pairs.length;
  const expected = leftYes * rightYes + (1 - leftYes) * (1 - rightYes);
  if (expected === 1) return observed === 1 ? 1 : null;
  return Number(((observed - expected) / (1 - expected)).toFixed(4));
}

export function analyzeV7HumanCalibration(
  assignments: readonly V7BlindedAssignment[],
  labels: readonly V7HumanLabel[],
  modelDecisions: readonly V7ModelDecision[],
): {
  labelledItems: number;
  disputedItems: string[];
  confusion: { trueAccept: number; falseAccept: number; falseReject: number; trueReject: number; compared: number };
  falseAcceptRate: number | null;
  modelAcceptPrecision: number | null;
  reviewerAgreement: { overlappingItems: number; observed: number | null; kappa: number | null };
} {
  const itemByBlind = new Map<string, string>();
  for (const assignment of assignments) {
    for (const item of assignment.items) itemByBlind.set(`${assignment.reviewerId}\u0000${item.blindId}`, item.itemId);
  }
  const votes = new Map<string, Array<{ reviewerId: string; releaseWorthy: boolean }>>();
  for (const label of labels) {
    if (!isV7HumanLabel(label)) throw new Error("Invalid human calibration label.");
    const itemId = itemByBlind.get(`${label.reviewerId}\u0000${label.blindId}`);
    if (!itemId) throw new Error(`Label ${label.reviewerId}/${label.blindId} has no assignment.`);
    const bucket = votes.get(itemId) ?? [];
    if (bucket.some((vote) => vote.reviewerId === label.reviewerId)) throw new Error(`Duplicate label for ${label.reviewerId}/${itemId}.`);
    bucket.push({ reviewerId: label.reviewerId, releaseWorthy: label.releaseWorthy });
    votes.set(itemId, bucket);
  }
  const consensus = new Map<string, boolean>();
  const disputedItems: string[] = [];
  for (const [itemId, itemVotes] of votes) {
    const yes = itemVotes.filter((vote) => vote.releaseWorthy).length;
    const no = itemVotes.length - yes;
    if (yes === no) disputedItems.push(itemId);
    else consensus.set(itemId, yes > no);
  }
  const decisions = new Map(modelDecisions.map((decision) => [decision.itemId, decision.accepted]));
  const confusion = { trueAccept: 0, falseAccept: 0, falseReject: 0, trueReject: 0, compared: 0 };
  for (const [itemId, humanAccepted] of consensus) {
    const modelAccepted = decisions.get(itemId);
    if (modelAccepted === undefined) continue;
    confusion.compared += 1;
    if (modelAccepted && humanAccepted) confusion.trueAccept += 1;
    else if (modelAccepted) confusion.falseAccept += 1;
    else if (humanAccepted) confusion.falseReject += 1;
    else confusion.trueReject += 1;
  }
  const modelAccepts = confusion.trueAccept + confusion.falseAccept;
  const humanRejects = confusion.falseAccept + confusion.trueReject;
  const reviewerPair = [...votes.values()]
    .filter((itemVotes) => itemVotes.length === 2)
    .map((itemVotes) => [itemVotes[0]!.releaseWorthy, itemVotes[1]!.releaseWorthy] as [boolean, boolean]);
  return {
    labelledItems: votes.size,
    disputedItems: disputedItems.sort(),
    confusion,
    falseAcceptRate: humanRejects === 0 ? null : Number((confusion.falseAccept / humanRejects).toFixed(4)),
    modelAcceptPrecision: modelAccepts === 0 ? null : Number((confusion.trueAccept / modelAccepts).toFixed(4)),
    reviewerAgreement: {
      overlappingItems: reviewerPair.length,
      observed: reviewerPair.length === 0 ? null : Number((reviewerPair.filter(([left, right]) => left === right).length / reviewerPair.length).toFixed(4)),
      kappa: cohenKappa(reviewerPair),
    },
  };
}

export function assertCalibrationSpendCanStart(ceilingUsd: number, spentUsd: number, reservePerRunUsd: number): void {
  if (!Number.isFinite(ceilingUsd) || ceilingUsd <= 0) throw new Error("Calibration ceiling must be positive.");
  if (!Number.isFinite(spentUsd) || spentUsd < 0) throw new Error("Calibration spend cannot be negative.");
  if (!Number.isFinite(reservePerRunUsd) || reservePerRunUsd <= 0 || reservePerRunUsd > ceilingUsd) {
    throw new Error("Calibration per-run reserve must be positive and no greater than the ceiling.");
  }
  if (spentUsd + reservePerRunUsd > ceilingUsd) {
    throw new Error(`Calibration spend guard stopped before the next run: $${spentUsd.toFixed(4)} spent with a $${reservePerRunUsd.toFixed(2)} reserve against the $${ceilingUsd.toFixed(2)} ceiling.`);
  }
}
