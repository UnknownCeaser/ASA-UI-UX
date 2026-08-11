import { type V7CalibrationArchetypeId, type V7CalibrationCorpus } from "./calibration-corpus.js";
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
/** Deterministic case × identity × repeat matrix; execution is deliberately kept outside this pure plan. */
export declare function planV7Calibration(corpus: V7CalibrationCorpus, options: V7CalibrationPlanOptions): V7CalibrationPlanItem[];
/** Historical decision-grade baseline: original 12 registers × 2 page families × 3 repeats. */
export declare function planV7RegisterCalibration(batchId: string, repeats?: number): V7RegisterCalibrationPlanItem[];
/**
 * Execute the family matrix in balanced tranches. The first six cells cover all three
 * archetypes and both page kinds before a second register or repeat is charged. This
 * ordering changes neither cell identity nor the decision-grade 72-cell matrix.
 */
export declare function orderV7RegisterCalibration(plan: readonly V7RegisterCalibrationPlanItem[]): V7RegisterCalibrationPlanItem[];
//# sourceMappingURL=calibration-runner.d.ts.map