import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  V7BlindedAssignment,
  V7CalibrationStudyManifest,
  V7StudyItem,
} from "./calibration-study.js";
import { V7_SUPPORTED_HUMAN_RUBRIC_VERSIONS, type V7HumanRubricVersion } from "./calibration-study.js";

export interface V7RegisterCanaryManifest {
  schemaVersion: 1;
  batchId: string;
  state: "awaiting-human-review" | "review-complete";
  mechanicalGate: "passed" | "expected-negative-control";
  externalApiCalls: number;
  policy: {
    releaseWorthyRate: number;
    archetypeFidelity: number;
    signatureLegibility: number;
    hierarchyUsability: number;
    responsiveCoherence: number;
    maximumGenericity: number;
  };
  items: readonly V7StudyItem[];
  assignments: readonly V7BlindedAssignment[];
}

export interface V7ReviewPacket {
  kind: "calibration-study" | "register-canary";
  batchId: string;
  items: readonly V7StudyItem[];
  assignment: V7BlindedAssignment;
}

async function readJsonIfPresent(path: string): Promise<unknown | undefined> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

function isAssignment(value: unknown): value is V7BlindedAssignment {
  if (!value || typeof value !== "object") return false;
  const assignment = value as Partial<V7BlindedAssignment>;
  return assignment.schemaVersion === 1 && typeof assignment.batchId === "string" &&
    typeof assignment.reviewerId === "string" && V7_SUPPORTED_HUMAN_RUBRIC_VERSIONS.includes(assignment.rubricVersion as V7HumanRubricVersion) &&
    (assignment.sequenceVersion === undefined || /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(assignment.sequenceVersion)) &&
    Array.isArray(assignment.items) && assignment.items.every((item) =>
      !!item && typeof item === "object" && typeof item.blindId === "string" &&
      typeof item.itemId === "string" && typeof item.archetypeId === "string" &&
      typeof item.prompt === "string");
}

function assertPacketIntegrity(packet: V7ReviewPacket, requestedBatchId: string, reviewerId: string): V7ReviewPacket {
  if (packet.batchId !== requestedBatchId || packet.assignment.batchId !== requestedBatchId || packet.assignment.reviewerId !== reviewerId) {
    throw new Error("Review manifest/assignment identity mismatch.");
  }
  const itemIds = new Set(packet.items.map((item) => item.itemId));
  if (itemIds.size !== packet.items.length) throw new Error("Review packet contains duplicate item IDs.");
  const blindIds = new Set<string>();
  for (const assigned of packet.assignment.items) {
    if (!/^[a-f0-9]{16}$/.test(assigned.blindId)) throw new Error("Review assignment contains an invalid blind ID.");
    if (!itemIds.has(assigned.itemId)) throw new Error(`Assigned review item ${assigned.itemId} is missing from the manifest.`);
    if (blindIds.has(assigned.blindId)) throw new Error("Review assignment contains duplicate blind IDs.");
    const studyItem = packet.items.find((item) => item.itemId === assigned.itemId);
    if (packet.assignment.rubricVersion >= 3) {
      if (!studyItem?.visualDigest || !/^sha256:[a-f0-9]{64}$/.test(studyItem.visualDigest) || !studyItem.reviewEvidence?.length) {
        throw new Error(`Rubric-v3 review item ${assigned.itemId} lacks content-addressed whole-page evidence.`);
      }
      const viewIds = studyItem.reviewEvidence.map((view) => view.id);
      const evidencePaths = studyItem.reviewEvidence.flatMap((view) => view.images.map((image) => image.path));
      if (new Set(viewIds).size !== viewIds.length || evidencePaths.length === 0 || new Set(evidencePaths).size !== evidencePaths.length ||
          !studyItem.reviewEvidence.some((view) => view.kind === "full-page") ||
          !studyItem.reviewEvidence.some((view) => view.kind === "section") ||
          !studyItem.reviewEvidence.every((view) => view.images.length > 0)) {
        throw new Error(`Rubric-v3 review item ${assigned.itemId} has incomplete or duplicate whole-page evidence.`);
      }
    }
    blindIds.add(assigned.blindId);
  }
  return packet;
}

/** Load either the historical calibration packet or the provider-free register canary packet. */
export async function loadV7ReviewPacket(root: string, batchId: string, reviewerId: string): Promise<V7ReviewPacket> {
  const study = await readJsonIfPresent(join(root, "manifest.json"));
  if (study) {
    const manifest = study as V7CalibrationStudyManifest;
    const assignment = await readJsonIfPresent(join(root, "assignments", `${reviewerId}.json`));
    if (!isAssignment(assignment)) throw new Error(`Missing or invalid assignment for ${reviewerId}.`);
    return assertPacketIntegrity({ kind: "calibration-study", batchId: manifest.batchId, items: manifest.items, assignment }, batchId, reviewerId);
  }

  const canary = await readJsonIfPresent(join(root, "canary-manifest.json")) as V7RegisterCanaryManifest | undefined;
  if (!canary || canary.schemaVersion !== 1 || !Array.isArray(canary.items) || !Array.isArray(canary.assignments)) {
    throw new Error(`No valid review manifest exists under ${root}.`);
  }
  const assignment = canary.assignments.find((candidate) => candidate.reviewerId === reviewerId);
  if (!isAssignment(assignment)) throw new Error(`Missing or invalid assignment for ${reviewerId}.`);
  return assertPacketIntegrity({ kind: "register-canary", batchId: canary.batchId, items: canary.items, assignment }, batchId, reviewerId);
}

export async function loadV7RegisterCanaryManifest(root: string): Promise<V7RegisterCanaryManifest> {
  const value = await readJsonIfPresent(join(root, "canary-manifest.json")) as V7RegisterCanaryManifest | undefined;
  if (!value || value.schemaVersion !== 1 || !Array.isArray(value.items) || !Array.isArray(value.assignments)) {
    throw new Error(`No valid register canary manifest exists under ${root}.`);
  }
  return value;
}
