import {
  V7_CALIBRATION_ARCHETYPES,
  type V7CalibrationArchetypeId,
  type V7CalibrationCorpus,
} from "./calibration-corpus.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import type { V7AuthorshipRequirement } from "./authorship.js";

export interface V7CalibrationPlanItem {
  caseId: string;
  prompt: string;
  archetypeId: V7CalibrationArchetypeId;
  repeat: number;
  legacyDesignId: string;
}

export interface V7CalibrationPlanOptions {
  batchId: string;
  repeats?: number;
  caseIds?: readonly string[];
  archetypeIds?: readonly V7CalibrationArchetypeId[];
  limit?: number;
}

export interface V7RegisterCalibrationPlanItem {
  caseId: string;
  prompt: string;
  pageKind: "marketing" | "editorial";
  archetypeId: V7CalibrationArchetypeId;
  registerId: string;
  repeat: number;
  legacyDesignId: string;
  authorshipRequirements: readonly V7AuthorshipRequirement[];
}

function safePart(value: string, maximum: number): string {
  return value.toLowerCase().replace(/[^a-z0-9_-]/g, "_").replace(/_+/g, "_").slice(0, maximum);
}

/** Deterministic case × identity × repeat matrix; execution is deliberately kept outside this pure plan. */
export function planV7Calibration(
  corpus: V7CalibrationCorpus,
  options: V7CalibrationPlanOptions,
): V7CalibrationPlanItem[] {
  const repeats = options.repeats ?? corpus.minimumRepeats;
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) throw new Error("Calibration repeats must be 1..10.");
  const caseFilter = options.caseIds ? new Set(options.caseIds) : null;
  const archetypes = options.archetypeIds ?? V7_CALIBRATION_ARCHETYPES;
  if (archetypes.length === 0 || archetypes.some((id) => !V7_CALIBRATION_ARCHETYPES.includes(id))) {
    throw new Error("Calibration archetypes must be supported v7 identities.");
  }
  const cases = corpus.cases.filter((item) => !caseFilter || caseFilter.has(item.id));
  if (caseFilter && cases.length !== caseFilter.size) throw new Error("Calibration case filter contains an unknown case id.");
  const batch = safePart(options.batchId, 20);
  if (!batch) throw new Error("Calibration batch id is empty after normalization.");
  const plan: V7CalibrationPlanItem[] = [];
  for (const item of cases) {
    for (const archetypeId of archetypes) {
      for (let repeat = 1; repeat <= repeats; repeat += 1) {
        plan.push({
          caseId: item.id,
          prompt: item.prompt,
          archetypeId,
          repeat,
          legacyDesignId: `cal_${batch}_${safePart(item.id, 32)}_${safePart(archetypeId, 24)}_r${repeat}`,
        });
      }
    }
  }
  const limit = options.limit === undefined ? plan.length : Math.max(1, Math.min(plan.length, Math.round(options.limit)));
  return plan.slice(0, limit);
}

/** Historical decision-grade baseline: original 12 registers × 2 page families × 3 repeats. */
export function planV7RegisterCalibration(batchId: string, repeats = 3): V7RegisterCalibrationPlanItem[] {
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) throw new Error("Calibration repeats must be 1..10.");
  const batch = safePart(batchId, 20);
  if (!batch) throw new Error("Calibration batch id is empty after normalization.");
  const cases = [
    {
      caseId: "family-marketing",
      pageKind: "marketing" as const,
      prompt: "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.",
      authorshipRequirements: [{
        id: "causal-comparison-proof",
        description: "Add this claim to the authored page; the deterministic seed intentionally does not contain it.",
        evidencePhrases: ["Every incident comparison keeps its causal trace attached"],
      }],
    },
    {
      caseId: "family-editorial",
      pageKind: "editorial" as const,
      prompt: "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.",
      authorshipRequirements: [{
        id: "record-consequence-proof",
        description: "Add this editorial claim to the authored page; the deterministic seed intentionally does not contain it.",
        evidencePhrases: ["Every public record stays connected to its lived consequence"],
      }],
    },
  ];
  const baselineProfiles = ARCHETYPE_PROFILES.filter((profile) =>
    V7_CALIBRATION_ARCHETYPES.includes(profile.archetypeId as V7CalibrationArchetypeId)
  );
  return baselineProfiles.flatMap((profile) => profile.registers.flatMap((register) => cases.flatMap((item) =>
    Array.from({ length: repeats }, (_, index) => ({
      ...item,
      archetypeId: profile.archetypeId as V7CalibrationArchetypeId,
      registerId: register.id,
      repeat: index + 1,
      legacyDesignId: `cal_${batch}_${safePart(register.id, 28)}_${item.pageKind}_r${index + 1}`,
    }))
  )));
}

/**
 * Execute the family matrix in balanced tranches. The first six cells cover all three
 * archetypes and both page kinds before a second register or repeat is charged. This
 * ordering changes neither cell identity nor the decision-grade 72-cell matrix.
 */
export function orderV7RegisterCalibration(
  plan: readonly V7RegisterCalibrationPlanItem[],
): V7RegisterCalibrationPlanItem[] {
  const archetypeRank = new Map(ARCHETYPE_PROFILES.map((profile, index) => [profile.archetypeId, index]));
  const registerRank = new Map(ARCHETYPE_PROFILES.flatMap((profile) =>
    profile.registers.map((register, index) => [`${profile.archetypeId}\u0000${register.id}`, index] as const)
  ));
  const pageKindRank = new Map<string, number>([["marketing", 0], ["editorial", 1]]);
  return [...plan].sort((left, right) =>
    left.repeat - right.repeat ||
    (registerRank.get(`${left.archetypeId}\u0000${left.registerId}`) ?? Number.MAX_SAFE_INTEGER) -
      (registerRank.get(`${right.archetypeId}\u0000${right.registerId}`) ?? Number.MAX_SAFE_INTEGER) ||
    (archetypeRank.get(left.archetypeId) ?? Number.MAX_SAFE_INTEGER) -
      (archetypeRank.get(right.archetypeId) ?? Number.MAX_SAFE_INTEGER) ||
    (pageKindRank.get(left.pageKind) ?? Number.MAX_SAFE_INTEGER) -
      (pageKindRank.get(right.pageKind) ?? Number.MAX_SAFE_INTEGER) ||
    left.legacyDesignId.localeCompare(right.legacyDesignId)
  );
}
