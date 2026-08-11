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
import { remapSanjiPalette } from "./recolor.js";
/** Does this asset consume any of the edited colour tokens? Absent `tokensConsumed` = consumes everything. */
function consumesEditedColor(tokensConsumed, editedColorPaths) {
    return !tokensConsumed || tokensConsumed.some((t) => editedColorPaths.includes(t));
}
/**
 * Sanji / Picasso — svg-agent IR with a named palette. Colour-only edits recolor deterministically by
 * remapping the IR palette (`remapSanjiPalette`); a typography/illustration change is baked into the
 * geometry → regenerate.
 */
function makeVectorGenerator(tool) {
    return {
        tool,
        reproject(asset, ctx) {
            if (!asset.source)
                return { status: "skip" }; // forked / manual override — never clobber
            if (ctx.typeOrIllustrationChanged)
                return { status: "regen" };
            if (!ctx.hasColorEdit)
                return { status: "skip" };
            if (!consumesEditedColor(asset.tokensConsumed, ctx.editedColorPaths))
                return { status: "skip" };
            const remapped = remapSanjiPalette(asset.source, ctx.colorEdits);
            return remapped ? { status: "recolor", source: remapped } : { status: "regen" };
        },
    };
}
/**
 * Scopper / ascii — motion engines. Today (parity): any consumed colour change → regenerate, and a
 * motion change → regenerate. Phase 3 may teach Scopper a deterministic palette re-derive (its
 * `MotionDocument` bakes the palette at projection time), which would upgrade "regen" to "recolor" here
 * with no caller change.
 */
function makeMotionGenerator(tool) {
    return {
        tool,
        reproject(asset, ctx) {
            if (!asset.source)
                return { status: "skip" };
            if (ctx.motionChanged)
                return { status: "regen" };
            if (!ctx.hasColorEdit)
                return { status: "skip" };
            if (!consumesEditedColor(asset.tokensConsumed, ctx.editedColorPaths))
                return { status: "skip" };
            return { status: "regen" }; // non-vector engine → not a deterministic palette recolor (yet)
        },
    };
}
export const ASSET_GENERATORS = {
    sanji: makeVectorGenerator("sanji"),
    picasso: makeVectorGenerator("picasso"),
    scopper: makeMotionGenerator("scopper"),
    ascii: makeMotionGenerator("ascii"),
};
/** Look up the generator for a tool. */
export function assetGenerator(tool) {
    return ASSET_GENERATORS[tool];
}
//# sourceMappingURL=registry.js.map