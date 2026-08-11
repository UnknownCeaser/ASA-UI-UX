/**
 * Diversity Manifesto Generator — v3 concept layer, Step 4 in the data flow.
 *
 * Runs a single LLM call that sees ALL variation vectors before any HTML agent
 * starts. Writes one identity line per variant so each agent knows what it's
 * being different from — the equivalent of a creative director briefing a team.
 *
 * Uses claude-haiku-4-5: manifesto generation is fast creative synthesis, not
 * deep design reasoning. Extended thinking is reserved for generate-brief.ts.
 */
import type { DiversityManifesto, ProductContext, VariationVector } from "../../types.js";
export declare function generateManifesto(vectors: VariationVector[], productCtx: ProductContext): Promise<DiversityManifesto>;
//# sourceMappingURL=generate-manifesto.d.ts.map