/**
 * Award-craft pack (ASA V5, Lens Track B follow-on) — the visible "thousand-dollar" motion layer.
 *
 * Sibling to the page-filter registry (lens.ts): where that injects STATIC optical post-FX, this injects
 * the INTERACTION-craft that reads as an Awwwards-tier site — kinetic type, a bespoke cursor, scroll-in
 * reveals, smooth anchor scrolling, and infinite marquees. Like the filter registry it is OPT-IN and
 * byte-lean: requesting no features returns empty css/js, so a page that wants none pays nothing.
 *
 * Contract (mirrors buildPageFilterRegistry): buildCraftPack(features) → { features, css, js }.
 *   • css — a block of `.asa-craft-*` / `.asa-<feature>` rules, injected into the skeleton <style>.
 *   • js  — ONE idempotent IIFE (only the requested sub-scripts) injected before </body>. Every
 *           sub-script is a NO-OP when its classes are absent, so shipping the pack never breaks a page
 *           that didn't use a given feature.
 *
 * Every animated feature ships a prefers-reduced-motion fallback (static / instant), and colour comes
 * from the identity's --asa-* tokens (never hardcoded), so a Tier-1 re-theme flows through for free.
 * The real, accessible DOM stays live under every effect — these enhance semantic HTML, never replace it.
 */
export type CraftFeature = "kinetic-type" | "magnetic-cursor" | "scroll-reveal" | "smooth-scroll" | "marquee";
export declare const CRAFT_FEATURES: CraftFeature[];
export declare function isCraftFeature(s: unknown): s is CraftFeature;
/** The class the agent adds to opt an element into a feature (kebab feature name). */
export declare function craftClass(feature: CraftFeature): string;
export interface CraftPack {
    /** The requested features (request order, de-duplicated, unknowns dropped). */
    features: CraftFeature[];
    /** CSS rules for the requested features — inject into the skeleton <style>. */
    css: string;
    /** ONE idempotent IIFE for the requested features — inject before </body>. Empty when none need JS. */
    js: string;
}
/**
 * Build the opt-in award-craft pack from a set of requested features. Pure + deterministic; order
 * preserved, deduped, unknown features ignored. No features → empty css/js (a craft-free page pays
 * nothing).
 */
export declare function buildCraftPack(features: readonly CraftFeature[]): CraftPack;
//# sourceMappingURL=craft-pack.d.ts.map