/**
 * ASA v4 — Archetype Selection
 *
 * Step 1 of the new pipeline. A single fast LLM call scores all nine archetypes
 * against the user's prompt and returns the top-N (default 4) that will be
 * composed into vibes. This is the v4 equivalent of v3's diversity-manifesto
 * call — the difference is that archetype identities are pre-curated and
 * grounded, so there's no room for the LLM to hallucinate drift-toward-same
 * "contrasting" directions.
 *
 * Uses the archetype-select role + pi-ai's tool-call surface so the provider
 * returns a schema-validated arguments object. On any failure path we fall back
 * to a deterministic picker so the pipeline never stalls.
 */
import type { JobCostMeter } from "../generation/cost-meter.js";
import type { Archetype, ArchetypeScore } from "./types.js";
/** Ensure any archetype whose distinctive vocabulary the prompt hits is GUARANTEED into the top-N (a named
 *  aesthetic outranks the LLM's 1-10). Mutates in place. Exported (as applyMotionAffinity for back-compat). */
export declare function applyMotionAffinity(selections: ArchetypeScore[], prompt: string): void;
export interface SelectArchetypesResult {
    /** Ordered top-N — highest score first */
    selections: ArchetypeScore[];
    /** Resolved archetype objects in the same order as selections */
    archetypes: Archetype[];
    /** True if we had to fall back to the deterministic picker */
    fallbackUsed: boolean;
}
/**
 * Score all nine archetypes against the prompt, return the top N.
 * Never throws — on any failure path the fallback picker guarantees a result.
 */
export declare function selectArchetypes(prompt: string, topN?: number, meter?: JobCostMeter): Promise<SelectArchetypesResult>;
/** Clear the memo cache (tests; or an operator forcing fresh selection). */
export declare function clearSelectionCache(): void;
//# sourceMappingURL=select.d.ts.map