import type { V7ArtifactArtistry } from "./artifacts.js";

export type V7PublishBlocker =
  | "REGISTER_MODE_MEASURE"
  | "ARTISTRY_NOT_ACCEPTED"
  | "RENDERED_EVIDENCE_MISSING"
  | "AUTHORED_CANDIDATE_MISSING"
  | "AUTHORED_CANDIDATE_NOT_ACCEPTED";

export interface V7PublishEligibilityInput {
  archetypeId: string;
  artistry: V7ArtifactArtistry;
  registerMode: "canonical" | "measure" | "active";
}

export type V7PublishEligibility =
  | { eligible: true; candidateId: string }
  | { eligible: false; blockers: readonly V7PublishBlocker[] };

/**
 * The governed publication boundary. Persistence has already verified the evidence bundle's digests
 * and cross-references; this check prevents an unassessed or rejected visual result from becoming the
 * active customer-facing design even if a caller reaches the publish endpoint directly.
 */
export function assessV7PublishEligibility(input: V7PublishEligibilityInput): V7PublishEligibility {
  const blockers: V7PublishBlocker[] = [];
  if (input.registerMode === "measure") blockers.push("REGISTER_MODE_MEASURE");
  if (input.artistry.decision !== "accepted") blockers.push("ARTISTRY_NOT_ACCEPTED");
  if (!input.artistry.rendered) blockers.push("RENDERED_EVIDENCE_MISSING");

  const candidates = input.artistry.rendered?.candidates.filter(
    (candidate) => candidate.archetypeId === input.archetypeId,
  ) ?? [];
  if (candidates.length !== 1) blockers.push("AUTHORED_CANDIDATE_MISSING");
  else if (candidates[0]!.status !== "accepted") blockers.push("AUTHORED_CANDIDATE_NOT_ACCEPTED");

  return blockers.length === 0
    ? { eligible: true, candidateId: candidates[0]!.candidateId }
    : { eligible: false, blockers };
}
