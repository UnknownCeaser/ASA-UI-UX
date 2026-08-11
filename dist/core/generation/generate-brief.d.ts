/**
 * Design Brief Generator — v3 concept layer, Step 5 in the data flow.
 *
 * Generates one DesignBrief per variant using extended thinking (10k token budget).
 * The brief is where creative decisions happen — concept, hierarchy, the one
 * unforgettable visual choice. The HTML agent's job is faithful execution.
 *
 * Brief schema combines:
 *   - ScreenCoder planning agent structure (Region: section inventory, spatial flow)
 *   - SpecifyUI SPEC layers (Style: palette/typography, Layout: hierarchy/reading order)
 *   - ASA Concept layer (point of view, unforgettable decision — not in either paper)
 *
 * Runs in parallel across all variants via Promise.allSettled in pipeline.ts.
 * Uses claude-sonnet-4-6 — extended thinking requires Sonnet+.
 */
import type { DesignBrief, DiversityManifesto, InspirationContext, ProductContext, VariationVector } from "../../types.js";
export declare function generateBrief(vector: VariationVector, manifesto: DiversityManifesto, variantIndex: number, productCtx: ProductContext, inspirationCtx: InspirationContext): Promise<DesignBrief>;
//# sourceMappingURL=generate-brief.d.ts.map