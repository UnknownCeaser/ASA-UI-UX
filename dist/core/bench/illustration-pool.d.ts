/**
 * Illustration pool (Phase 2) — generate-once, reproject-many for Picasso illustrations.
 *
 * The logo already proves the economics: generate ONE Sanji IR per job and recolor it per variant
 * DETERMINISTICALLY (no LLM). Illustrations couldn't do this because the composer AGENT picks the
 * subject per page, so the generation can't be hoisted to a single pre-job step the way the logo's is.
 *
 * This pool bridges that gap: it is a SUBJECT-KEYED, single-flight cache shared across a fan-out wave's
 * variants (created once per composeVibes job, like the fal budget). The first variant to request a
 * subject pays the one svg-agent `generate` (LLM); every other variant — same subject, or a repeat
 * across the wave — REPROJECTS that cached IR to its own palette via the deterministic recolor path
 * (`recolorLogoIr` → `recolorFromIr`, no key, no tokens). Distinct generations are hard-capped per job
 * (`maxSubjects`); beyond the cap, a new subject reuses an existing pool entry (reprojected) rather than
 * generate — so illustration LLM spend is O(pool) per job instead of O(variants × assets-per-page).
 *
 * Coherence tradeoff (accepted, same as the logo): the base IR is generated from ONE base identity and
 * only its PALETTE is reprojected per variant, so variants share a re-skinned illustration rather than a
 * bespoke per-variant one. `toPicassoBrief`'s non-colour styling is anchored to the base identity.
 */
import type { DesignSystem } from "../design-system/types.js";
import type { BenchClient } from "./client.js";
/** An illustration acquired for a variant: the SVG rendered in the variant's palette + its editable IR. */
export interface AcquiredIllustration {
    /** SVG recolored to the requesting variant's palette (inline-ready). */
    svg: string;
    /** The editable Picasso IR in the variant's palette — persisted as AssetSource.source (reprojectable). */
    source: string;
    /** Token dot-paths the base brief consumed (→ AssetSource.tokensConsumed, the reproject gate). */
    tokensConsumed: string[];
}
export interface IllustrationPool {
    /**
     * Acquire an illustration for `subject`, rendered in `variantDs`'s palette. Generates the base IR once
     * per distinct subject (LLM), then reprojects (deterministic recolor, no LLM) to the variant palette.
     * Beyond the distinct-subject cap, reuses an existing pool entry (reprojected). Resolves null only when
     * the base generation itself failed (the caller drops the asset, as today).
     */
    acquire(subject: string, variantDs: DesignSystem, opts?: {
        transparent?: boolean;
    }): Promise<AcquiredIllustration | null>;
    /** Distinct base illustrations generated so far (for telemetry / the fan-out call-count assertion). */
    generatedCount(): number;
}
export interface IllustrationPoolDeps {
    /** Generates the base IR (generateIllustration) + deterministically recompiles a recolored IR (recolorFromIr). */
    benchClient: BenchClient;
    /** The job's base identity — every base illustration is generated (and palette-anchored) from this DS. */
    baseDs: DesignSystem;
    /** Hard cap on DISTINCT base generations per job. Beyond it, new subjects reuse a pool entry. Default 3. */
    maxSubjects?: number;
}
/**
 * Create a per-job illustration pool. `benchClient` is stateless (spawns subprocesses), so one instance
 * is shared across the wave's variants. The base palette is snapshotted from `baseDs` at construction.
 */
export declare function createIllustrationPool(deps: IllustrationPoolDeps): IllustrationPool;
//# sourceMappingURL=illustration-pool.d.ts.map