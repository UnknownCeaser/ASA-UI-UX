/**
 * Variation Matrix Sampler
 *
 * Samples N unique VariationVectors from the inspiration context.
 * Diversity constraint: no duplicate style rows within the same batch.
 * If there are fewer unique styles than requested, styles are recycled
 * but only after all unique styles have been used once.
 *
 * @deprecated v4 replaces the CSV-driven variation matrix with archetype
 * selection (see core/archetypes/select.ts). The pipeline no longer calls
 * buildVariationMatrix; this file is retained for one release to keep type
 * re-exports (VariationVector, DesignDials) stable for legacy SSE event
 * consumers. Delete in v4.1 alongside the v3 SSE event types in types.ts.
 */
import type { InspirationContext, VariationVector } from "../../types.js";
/**
 * Returns N variation vectors, each with a unique style row (until styles run out).
 *
 * Color, typography, and layout are sampled independently per vector —
 * diversity across those axes emerges from random selection over the
 * inspiration pool (typically 5–8 rows each).
 */
/** @deprecated Replaced by `selectArchetypes()` in v4. Delete in v4.1. */
export declare function buildVariationMatrix(ctx: InspirationContext, count: number): VariationVector[];
//# sourceMappingURL=matrix.d.ts.map