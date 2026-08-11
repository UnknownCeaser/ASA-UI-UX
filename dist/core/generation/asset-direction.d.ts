/**
 * Asset direction (ASA V5, Wave 4 — cross-asset coherence) — resolves ONE coherent set of premium
 * page treatments per archetype, so every generated page actually exercises the Lens page-effects, the
 * award-craft pack, and the freeze-warp transition (they were plumbed through composeVibe but never
 * switched on by the pipeline). The choices derive from the SAME archetype identity that drives the
 * design system, so the whole page reads as one deliberate direction rather than a random pile of
 * effects: a terminal identity gets a marquee + grain, an ethereal one gets glass + slow reveals, a
 * cinematic one gets the warp-in — never chroma on running body copy, never motion on a minimal stance.
 *
 * Deterministic + pure: same archetype → same direction. Everything stays a11y-safe (the effects/craft
 * carry their own reduced-motion + legibility guards; this only chooses WHICH to enable).
 */
import type { Archetype } from "../archetypes/types.js";
import { type PageEffect } from "../bench/lens.js";
import { type CraftFeature } from "../bench/craft-pack.js";
import type { ScreenFxPreset } from "../bench/screen-fx.js";
export interface AssetDirection {
    /** Opt-in page-scope SVG post-effects (Lens). */
    filterPresets: PageEffect[];
    /** Opt-in interaction-craft (award-craft pack). */
    craftFeatures: CraftFeature[];
    /** Whether the hero/main gets the one-shot freeze-warp entrance. */
    warpIn: boolean;
    /** The director's cinematic hero FINISH (screen-fx). Absent → this identity takes no cinematic finish
     *  (restraint / live-canvas / legibility-critical archetypes deliberately get none). The prompt turns
     *  this into a <finishing_touch> block that nudges the agent to apply it to the hero via add_screen_fx. */
    screenFx?: {
        preset: ScreenFxPreset;
        intensity: number;
    };
}
/**
 * Resolve the coherent premium treatment for an archetype. Base treatments (page-safe grain+vignette,
 * scroll-reveal+smooth-scroll) apply to every page; the distinctive ones are unlocked by the archetype's
 * own permissions/mood so they never fight the identity or the legibility floor.
 */
export declare function resolveAssetDirection(archetype: Archetype): AssetDirection;
//# sourceMappingURL=asset-direction.d.ts.map