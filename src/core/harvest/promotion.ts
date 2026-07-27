import type {
  HarvestPromotionEvidence,
  HarvestPromotionRecord,
  HarvestedTemplate,
} from "./types.js";

const DEFAULT_EVIDENCE: HarvestPromotionEvidence = {
  license: "unknown",
  sourceAccepted: false,
  independentSourceDesignIds: [],
  accessibility: "not-run",
  responsive: "not-run",
};

export interface EvaluateHarvestPromotionOptions {
  evidence?: Partial<HarvestPromotionEvidence>;
  existingFingerprints?: readonly string[];
  now?: () => Date;
}

function normalizedEvidence(
  template: HarvestedTemplate,
  supplied: Partial<HarvestPromotionEvidence> = {},
): HarvestPromotionEvidence {
  const ids = supplied.independentSourceDesignIds ?? (template.sourceDesignId ? [template.sourceDesignId] : []);
  return {
    ...DEFAULT_EVIDENCE,
    ...supplied,
    independentSourceDesignIds: [...new Set(ids.filter(Boolean))],
  };
}

/**
 * Deterministic promotion policy. Automation can discover candidates and qualify trials; only a
 * recorded reviewer approval can expose a harvested capability to authoring agents.
 */
export function evaluateHarvestPromotion(
  template: HarvestedTemplate,
  options: EvaluateHarvestPromotionOptions = {},
): HarvestPromotionRecord {
  const evidence = normalizedEvidence(template, options.evidence);
  const findings: string[] = [];
  let score = 0;
  let unsafe = false;

  if (template.sourceDesignId) score += 10;
  else findings.push("Missing source-design provenance.");
  if (template.archetypeId) score += 10;
  else findings.push("Missing archetype provenance.");
  if (/^[a-z0-9]+$/i.test(template.fingerprint)) score += 10;
  else findings.push("Missing or malformed layout fingerprint.");

  const roles = new Set(template.sections.map((section) => section.role));
  if (roles.size >= 4) score += 15;
  else findings.push("Fewer than four distinct semantic section roles.");
  if (roles.has("hero") && (roles.has("feature-grid") || roles.has("gallery") || roles.has("data"))) score += 10;
  else findings.push("No signature hero-to-content composition is evident.");

  const components = new Set(template.sections.flatMap((section) => section.components));
  if (components.size >= 2) score += 10;
  else findings.push("Component vocabulary is too narrow to generalize.");

  const structuralBytes = `${template.css}\n${template.sections.map((section) => section.html).join("\n")}`;
  if (/<script\b|javascript:/i.test(structuralBytes)) {
    unsafe = true;
    findings.push("Executable behavior is forbidden in promoted harvest IR.");
  } else {
    score += 10;
  }
  if (/var\(--asa-/i.test(structuralBytes)) score += 15;
  else findings.push("No ASA token bindings were detected.");

  const duplicate = (options.existingFingerprints ?? []).includes(template.fingerprint);
  if (!duplicate) score += 10;
  else findings.push("Layout fingerprint already exists in the evaluated catalog.");

  const qualifiedEvidence = evidence.license !== "unknown" && evidence.sourceAccepted &&
    evidence.independentSourceDesignIds.length >= 2 && evidence.accessibility === "pass" &&
    evidence.responsive === "pass" && evidence.visualGatePassed === true &&
    (evidence.visualDistinctivenessScore ?? 0) >= 75;
  const reviewerApproved = !!evidence.reviewerApproval?.reviewer.trim() &&
    !Number.isNaN(Date.parse(evidence.reviewerApproval?.approvedAt ?? ""));

  let state: HarvestPromotionRecord["state"] = "quarantined";
  if (!unsafe && score >= 65) state = "candidate";
  if (state === "candidate" && score >= 80 && qualifiedEvidence) state = "trial";
  if (state === "trial" && reviewerApproved) state = "approved";

  if (state === "candidate" && !qualifiedEvidence) {
    findings.push("Trial requires accepted/licensed provenance, two independent sources, browser gates, and a passing visual distinctiveness gate >= 75.");
  }
  if (state === "trial" && !reviewerApproved) findings.push("Agent visibility requires an attributable reviewer approval.");

  return {
    version: 1,
    state,
    score,
    evaluatedAt: (options.now ?? (() => new Date()))().toISOString(),
    findings,
    evidence,
  };
}

export function harvestIsAgentVisible(template: HarvestedTemplate): boolean {
  return template.promotion?.state === "approved";
}
