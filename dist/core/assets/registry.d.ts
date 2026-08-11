/**
 * AssetGenerator protocol + registry — the unifying seam the bench asset producers had implicitly
 * converged on (spec → project → render → reproject), made explicit and polymorphic.
 *
 * This slice (Phase 0) lands the `reproject` stage: a single per-tool method that decides, for a token
 * edit, whether an asset can be deterministically recolored, must be regenerated (LLM), or is untouched.
 * It reproduces the exact per-asset-type outcomes the workbench re-propagation loop hardcodes today
 * (`workbench/repropagate.ts`), so Phase 3 can replace that branchy loop with `registry[tool].reproject`
 * behavior-for-behavior. `render`/`project` (generate-once) join the interface when Phase 2 hoists asset
 * generation to per-job.
 *
 * `find_image` is a stock-URL provider, not a generator (no spec, no reproject), so it is deliberately
 * NOT a member of this registry.
 */
import type { AssetSource } from "../design-system/types.js";
import { type ColorTokenEdit } from "./recolor.js";
export type AssetTool = AssetSource["tool"];
/** The outcome of trying to re-derive an asset for a token edit. */
export type ReprojectOutcome = {
    status: "recolor";
    source: string;
} | {
    status: "regen";
} | {
    status: "skip";
};
/** Everything a generator needs to decide a reproject, precomputed once per edit by the caller. */
export interface ReprojectContext {
    /** Colour token edits (old→new hex), for a deterministic palette remap. */
    colorEdits: ColorTokenEdit[];
    /** Dot-paths of the edited colours, e.g. ["color.accent"], for the consumes gate. */
    editedColorPaths: string[];
    /** Whether any colour changed at all. */
    hasColorEdit: boolean;
    /** A change a VECTOR engine bakes in (fonts / illustration style) → can't recolor deterministically. */
    typeOrIllustrationChanged: boolean;
    /** A change a MOTION engine bakes in → can't recolor deterministically. */
    motionChanged: boolean;
}
/** The re-derivable subset of an asset a generator's `reproject` reads. */
export type ReprojectableAsset = Pick<AssetSource, "source" | "tokensConsumed">;
export interface AssetGenerator {
    readonly tool: AssetTool;
    /**
     * Deterministically re-derive this asset's source for a token edit, or signal regen/skip. PURE — the
     * recolor RENDER (svg-agent recompile, scopper re-render) is the caller's job; this only produces the
     * new editable source (or decides it can't).
     */
    reproject(asset: ReprojectableAsset, ctx: ReprojectContext): ReprojectOutcome;
}
export declare const ASSET_GENERATORS: Record<AssetTool, AssetGenerator>;
/** Look up the generator for a tool. */
export declare function assetGenerator(tool: AssetTool): AssetGenerator;
//# sourceMappingURL=registry.d.ts.map