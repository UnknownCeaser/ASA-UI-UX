import type { HarvestPromotionEvidence, HarvestPromotionRecord, HarvestedTemplate } from "./types.js";
export interface EvaluateHarvestPromotionOptions {
    evidence?: Partial<HarvestPromotionEvidence>;
    existingFingerprints?: readonly string[];
    now?: () => Date;
}
/**
 * Deterministic promotion policy. Automation can discover candidates and qualify trials; only a
 * recorded reviewer approval can expose a harvested capability to authoring agents.
 */
export declare function evaluateHarvestPromotion(template: HarvestedTemplate, options?: EvaluateHarvestPromotionOptions): HarvestPromotionRecord;
export declare function harvestIsAgentVisible(template: HarvestedTemplate): boolean;
//# sourceMappingURL=promotion.d.ts.map