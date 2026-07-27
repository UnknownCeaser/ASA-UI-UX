import { createHash } from "node:crypto";
import {
  isV7HumanLabel,
  type V7BlindedAssignment,
  type V7HumanLabel,
} from "./calibration-study.js";
import type { V7StudyItem } from "./calibration-study.js";

const SHA256 = /^sha256:[a-f0-9]{64}$/;

/** Content address the exact ordered capture bytes, independent of unrelated HTML/CSS serialization. */
export function computeV7VisualDigest(captures: readonly Uint8Array[]): string {
  if (captures.length === 0) throw new Error("Visual evidence requires at least one capture.");
  const hash = createHash("sha256");
  captures.forEach((capture, index) => {
    hash.update(`${index}\u0000${capture.byteLength}\u0000`);
    hash.update(capture);
  });
  return `sha256:${hash.digest("hex")}`;
}

/** Stable evidence order used by packet generation, carry-forward, and model calibration. */
export function orderedV7ReviewEvidencePaths(item: Pick<V7StudyItem, "capturePaths" | "reviewEvidence">): readonly string[] {
  if (!item.reviewEvidence) return item.capturePaths;
  const ids = item.reviewEvidence.map((view) => view.id);
  if (ids.length === 0 || new Set(ids).size !== ids.length) throw new Error("Review evidence views must have unique IDs.");
  const paths = item.reviewEvidence.flatMap((view) => view.images.map((image) => image.path));
  if (paths.length === 0 || new Set(paths).size !== paths.length) throw new Error("Review evidence paths must be unique.");
  return paths;
}

export function hasCompleteV7HumanEvidenceCoverage(label: V7HumanLabel, item: V7StudyItem): boolean {
  if (label.rubricVersion < 3) return true;
  if (!label.evidenceCoverage || !item.visualDigest || label.evidenceCoverage.visualDigest !== item.visualDigest || !item.reviewEvidence) return false;
  const required = item.reviewEvidence.map((view) => view.id).sort();
  const viewed = [...label.evidenceCoverage.viewedEvidenceIds].sort();
  return required.length === viewed.length && required.every((id, index) => id === viewed[index]);
}

export function carryForwardV7HumanLabel(input: {
  label: V7HumanLabel;
  sourceAssignment: V7BlindedAssignment;
  targetAssignment: V7BlindedAssignment;
  itemId: string;
  sourceVisualDigest: string;
  targetVisualDigest: string;
}): V7HumanLabel {
  const { label, sourceAssignment, targetAssignment, itemId, sourceVisualDigest, targetVisualDigest } = input;
  if (!isV7HumanLabel(label)) throw new Error("Cannot carry forward an invalid human label.");
  if (!SHA256.test(sourceVisualDigest) || !SHA256.test(targetVisualDigest) || sourceVisualDigest !== targetVisualDigest) {
    throw new Error("Human labels can be carried forward only across identical visual evidence.");
  }
  if (sourceAssignment.reviewerId !== targetAssignment.reviewerId || sourceAssignment.rubricVersion !== targetAssignment.rubricVersion) {
    throw new Error("Human labels can be carried forward only for the same reviewer and rubric.");
  }
  const sourceItem = sourceAssignment.items.find((item) => item.itemId === itemId);
  const targetItem = targetAssignment.items.find((item) => item.itemId === itemId);
  if (!sourceItem || !targetItem || label.batchId !== sourceAssignment.batchId || label.reviewerId !== sourceAssignment.reviewerId || label.blindId !== sourceItem.blindId) {
    throw new Error("Human label does not match its source assignment.");
  }
  return {
    ...label,
    batchId: targetAssignment.batchId,
    reviewerId: targetAssignment.reviewerId,
    blindId: targetItem.blindId,
    rubricVersion: targetAssignment.rubricVersion,
    carriedForwardFrom: {
      batchId: sourceAssignment.batchId,
      blindId: sourceItem.blindId,
      visualDigest: sourceVisualDigest,
      judgedAt: label.judgedAt,
    },
  };
}
