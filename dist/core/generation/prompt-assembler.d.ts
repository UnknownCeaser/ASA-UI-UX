/**
 * Prompt Assembler — constructs the LLM system + user prompts.
 *
 * This file currently holds TWO generations of prompt builder:
 *
 *   1. v3 (legacy, deprecated) — assembleSystemPrompt / assembleUserPrompt
 *      - CSV-variation-driven, production-polish oriented
 *      - Kept only until Phase E removes its caller in pipeline.ts
 *
 *   2. v4 (current) — assembleArchetypeSystemPrompt / assembleArchetypeUserPrompt
 *      - Archetype-first, rule-breaking creative web
 *      - Used by core/generation/vibe-composer.ts (Phase D)
 *
 * The v4 assembler intentionally drops v3's anti-bias, Emil animation, WCAG,
 * realistic-placeholder, and aesthetic-direction blocks. Those were the
 * creativity ceiling. The craft floor (keyboard, reduced-motion, semantic
 * HTML, valid markup) is retained in every archetype.
 */
import type { DesignBrief, DiversityManifesto, InspirationContext, ProductContext, StylePreset, VariationVector } from "../../types.js";
import type { Archetype } from "../archetypes/types.js";
import type { ScreenFxPreset } from "../bench/screen-fx.js";
import type { DesignSystem } from "../design-system/index.js";
import type { PageEffect } from "../bench/lens.js";
import type { CraftFeature } from "../bench/craft-pack.js";
import { type ArchetypeMode } from "./archetype-mode.js";
export declare function assembleSystemPrompt(productCtx: ProductContext, inspiration: InspirationContext, vector: VariationVector, variantIndex: number, stylePreset?: StylePreset, brief?: DesignBrief, manifesto?: DiversityManifesto): string;
export declare function assembleUserPrompt(prompt: string, variantIndex: number): string;
/** Options for the design-system block. `binding` = this page joins an already-committed
 *  multi-page system (Phase 3), so the brief becomes FIXED art-direction and the page must read
 *  as a sibling, not a redesign. `brandLogoUrl` = a bespoke logo already exists for the system. */
export interface DesignSystemBlockOptions {
    binding?: boolean;
    brandLogoUrl?: string;
    /** When true, the composer has the bench subagent tools (illustration/cinemagraph/ascii) available. */
    benchTools?: boolean;
    /**
     * W0+W1 — the opt-in page-scope SVG effects wired into the starter skeleton. When present, the
     * agent is taught the `.asa-fx-<name>` class convention (with legibility + reduced-motion guards)
     * so it can apply effects by adding a class to a container. Empty/absent → no <page_filters> block.
     */
    pageEffects?: PageEffect[];
    /**
     * Award-craft pack — the opt-in interaction-craft wired into the skeleton (CSS + one idempotent
     * IIFE). When present, the agent is taught the `.asa-<feature>` class conventions (with the
     * reduced-motion + keep-the-skeleton-script guards). Empty/absent → no <award_craft> block.
     */
    craftFeatures?: CraftFeature[];
    /** Freeze-warp — the one-shot warp-in transition is wired into the skeleton; teach the agent the
     *  `class="asa-warp-in"` opt-in. Absent/false → no <freeze_warp> block. */
    warpIn?: boolean;
    /** The director-chosen cinematic hero finish (screen-fx). When present AND bench tools are available,
     *  a <finishing_touch> block names the exact preset so the agent applies it to the hero via
     *  add_screen_fx. Absent → no finishing block (the finish is off for this identity). */
    screenFx?: {
        preset: ScreenFxPreset;
        intensity: number;
    };
}
/**
 * v4 system prompt — archetype-first. Replaces assembleSystemPrompt for the
 * new pipeline. Intentionally narrower: it does NOT inject CSV inspiration
 * rows, decision rules, icon libraries, chart guidance, style-presets, or
 * aesthetic direction blocks — archetypes make those unnecessary.
 *
 * The one piece of v3 context retained is product type, because it answers
 * the practical question "what is this page FOR?" which still matters even
 * in creative mode (a Brutalist café is still a café).
 */
export declare function assembleArchetypeSystemPrompt(archetype: Archetype, productCtx: ProductContext, fitReasoning?: string, designSystem?: DesignSystem, designSystemOptions?: DesignSystemBlockOptions, mode?: ArchetypeMode): string;
/** v4 user message. Simpler than v3 — the archetype is in the system prompt. */
export declare function assembleArchetypeUserPrompt(prompt: string, archetype: Archetype, mode?: ArchetypeMode): string;
//# sourceMappingURL=prompt-assembler.d.ts.map