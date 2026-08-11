import { createHash } from "node:crypto";
import type { AuthoringOperation } from "./authoring-operations.js";
import type { PageDocument } from "./contracts.js";

const SHA256_DIGEST = /^sha256:[a-f0-9]{64}$/;

export type V7AuthorshipClassification = "seed-retained" | "agent-authored" | "failed";
export type V7AuthorshipBaselineKind = "generated-seed" | "existing-document";
export type V7AuthoringOperationCategory = "style" | "content" | "structure" | "component" | "asset";

export interface V7AuthorshipRequirement {
  id: string;
  description: string;
  /** Every phrase must be present in the durable PageDocument for this requirement to pass. */
  evidencePhrases: readonly string[];
}

export interface V7AuthorshipEvidence {
  schemaVersion: 1;
  classification: V7AuthorshipClassification;
  baselineKind: V7AuthorshipBaselineKind;
  initialDocumentDigest: string;
  committedBaselineDigest: string;
  finalDocumentDigest: string;
  styleCommitRequired: boolean;
  styleCommitSequence: number | null;
  acceptedOperationCount: number;
  substantiveAcceptedOperationCount: number;
  operationCounts: Record<V7AuthoringOperationCategory, number>;
  promptCoverage: {
    requiredIds: readonly string[];
    baselineSatisfiedIds: readonly string[];
    finalSatisfiedIds: readonly string[];
    addedByAuthorIds: readonly string[];
    ratio: number;
  };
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

export function v7AuthorshipDocumentDigest(document: PageDocument): string {
  return `sha256:${createHash("sha256").update(canonical(document)).digest("hex")}`;
}

function normalizedDocument(document: PageDocument): string {
  return JSON.stringify(document)
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizedPhrase(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function satisfiedRequirementIds(
  document: PageDocument,
  requirements: readonly V7AuthorshipRequirement[],
): string[] {
  const haystack = normalizedDocument(document);
  return requirements.filter((requirement) => requirement.evidencePhrases.length > 0 &&
    requirement.evidencePhrases.every((phrase) => {
      const needle = normalizedPhrase(phrase);
      return needle.length > 0 && haystack.includes(needle);
    })).map((requirement) => requirement.id);
}

function operationCategory(operation: AuthoringOperation): V7AuthoringOperationCategory {
  switch (operation.type) {
    case "setStyleCommitment":
    case "setArtistryIntent":
      return "style";
    case "setProps":
    // The inventory declares what the page's copy owes; it is a content commitment like the copy itself.
    case "setContentInventory":
      return "content";
    case "addNode":
    case "moveNode":
    case "setPlacement":
    // A variant changes how a section is composed internally, not what it says — structure, not content.
    case "setVariant":
    // A mark changes how the box presents itself at rest — also structure, and never copy.
    case "setMarks":
    // Staging groups sections into a volume: the spine's own geometry.
    case "setStage":
    case "setComposition":
      return "structure";
    case "replaceNode":
      return "component";
    case "bindAsset":
      return "asset";
  }
}

export function buildV7AuthorshipEvidence(options: {
  initialDocument: PageDocument;
  committedBaseline: PageDocument;
  finalDocument: PageDocument;
  baselineKind: V7AuthorshipBaselineKind;
  styleCommitRequired: boolean;
  styleCommitSequence: number | null;
  acceptedOperations: readonly AuthoringOperation[];
  requirements?: readonly V7AuthorshipRequirement[];
}): V7AuthorshipEvidence {
  const requirements = [...(options.requirements ?? [])];
  const baselineSatisfiedIds = satisfiedRequirementIds(options.committedBaseline, requirements);
  const finalSatisfiedIds = satisfiedRequirementIds(options.finalDocument, requirements);
  const baselineSatisfied = new Set(baselineSatisfiedIds);
  const operationCounts: Record<V7AuthoringOperationCategory, number> = {
    style: 0,
    content: 0,
    structure: 0,
    component: 0,
    asset: 0,
  };
  for (const operation of options.acceptedOperations) operationCounts[operationCategory(operation)] += 1;
  const substantiveAcceptedOperationCount = options.acceptedOperations
    .filter((operation) => operation.type !== "setStyleCommitment").length;
  const committedBaselineDigest = v7AuthorshipDocumentDigest(options.committedBaseline);
  const finalDocumentDigest = v7AuthorshipDocumentDigest(options.finalDocument);
  const styleCommitSatisfied = !options.styleCommitRequired || options.styleCommitSequence !== null;
  const classification: V7AuthorshipClassification = !styleCommitSatisfied
    ? "failed"
    : substantiveAcceptedOperationCount > 0 && committedBaselineDigest !== finalDocumentDigest
      ? "agent-authored"
      : "seed-retained";
  return {
    schemaVersion: 1,
    classification,
    baselineKind: options.baselineKind,
    initialDocumentDigest: v7AuthorshipDocumentDigest(options.initialDocument),
    committedBaselineDigest,
    finalDocumentDigest,
    styleCommitRequired: options.styleCommitRequired,
    styleCommitSequence: options.styleCommitSequence,
    acceptedOperationCount: options.acceptedOperations.length,
    substantiveAcceptedOperationCount,
    operationCounts,
    promptCoverage: {
      requiredIds: requirements.map((requirement) => requirement.id),
      baselineSatisfiedIds,
      finalSatisfiedIds,
      addedByAuthorIds: finalSatisfiedIds.filter((id) => !baselineSatisfied.has(id)),
      ratio: requirements.length === 0 ? 1 : finalSatisfiedIds.length / requirements.length,
    },
  };
}

export function isV7AuthorshipEvidence(value: unknown, document?: PageDocument): value is V7AuthorshipEvidence {
  if (!value || typeof value !== "object") return false;
  const evidence = value as Partial<V7AuthorshipEvidence>;
  const counts = evidence.operationCounts;
  const coverage = evidence.promptCoverage;
  const countValues = counts && [counts.style, counts.content, counts.structure, counts.component, counts.asset];
  const coverageListsValid = !!coverage &&
    [coverage.requiredIds, coverage.baselineSatisfiedIds, coverage.finalSatisfiedIds, coverage.addedByAuthorIds]
      .every((ids) => Array.isArray(ids) && ids.every((id) => typeof id === "string" && id.length > 0) && new Set(ids).size === ids.length);
  const required = new Set(coverage?.requiredIds ?? []);
  const baseline = new Set(coverage?.baselineSatisfiedIds ?? []);
  const final = new Set(coverage?.finalSatisfiedIds ?? []);
  const expectedAdded = [...final].filter((id) => !baseline.has(id));
  const expectedRatio = required.size === 0 ? 1 : final.size / required.size;
  const coverageConsistent = coverageListsValid &&
    [...baseline, ...final].every((id) => required.has(id)) &&
    JSON.stringify(coverage?.addedByAuthorIds) === JSON.stringify(expectedAdded) &&
    coverage?.ratio === expectedRatio;
  const styleCommitSatisfied = evidence.styleCommitRequired === false || evidence.styleCommitSequence !== null;
  const classificationConsistent = evidence.classification === "failed"
    ? evidence.styleCommitRequired === true && evidence.styleCommitSequence === null
    : evidence.classification === "agent-authored"
      ? styleCommitSatisfied && evidence.substantiveAcceptedOperationCount! > 0 && evidence.committedBaselineDigest !== evidence.finalDocumentDigest
      : styleCommitSatisfied && !(evidence.substantiveAcceptedOperationCount! > 0 && evidence.committedBaselineDigest !== evidence.finalDocumentDigest);
  return evidence.schemaVersion === 1 &&
    ["seed-retained", "agent-authored", "failed"].includes(String(evidence.classification)) &&
    ["generated-seed", "existing-document"].includes(String(evidence.baselineKind)) &&
    [evidence.initialDocumentDigest, evidence.committedBaselineDigest, evidence.finalDocumentDigest]
      .every((digest) => typeof digest === "string" && SHA256_DIGEST.test(digest)) &&
    (document === undefined || evidence.finalDocumentDigest === v7AuthorshipDocumentDigest(document)) &&
    typeof evidence.styleCommitRequired === "boolean" &&
    (evidence.styleCommitSequence === null || (Number.isInteger(evidence.styleCommitSequence) && evidence.styleCommitSequence! >= 1)) &&
    Number.isInteger(evidence.acceptedOperationCount) && evidence.acceptedOperationCount! >= 0 &&
    Number.isInteger(evidence.substantiveAcceptedOperationCount) && evidence.substantiveAcceptedOperationCount! >= 0 &&
    !!countValues && countValues.every((count) => Number.isInteger(count) && count! >= 0) &&
    countValues.reduce((sum, count) => sum + count!, 0) === evidence.acceptedOperationCount &&
    evidence.substantiveAcceptedOperationCount! <= evidence.acceptedOperationCount! &&
    (evidence.styleCommitSequence === null || evidence.styleCommitSequence! <= evidence.acceptedOperationCount!) &&
    (evidence.styleCommitSequence === null || counts!.style >= 1) &&
    coverageConsistent && classificationConsistent;
}
