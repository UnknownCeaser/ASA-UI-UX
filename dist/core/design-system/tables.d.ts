/**
 * ASA V5 — curated resolution tables: archetype STANCES → concrete token values.
 *
 * The archetype carries categorical stances (`colorMood: "earth-riso"`, `typographyStance:
 * "serif-editorial"`, `layoutStance: "broken-grid"`). Click-in resolves those into the concrete
 * tokens every page + asset reads from. v1 resolution is CURATED (hand-tuned tables, like the
 * bench's curated presets), not generative — deterministic and on-thesis. A generative resolver
 * (palette synthesis from a seed hue, etc.) is a later refinement behind this same seam.
 *
 * Every value of each stance enum has an entry, so EVERY archetype resolves (asserted in tests).
 */
import type { ColorMood, TypographyStance, LayoutStance } from "../archetypes/types.js";
import type { TypeScaleTokens, SpaceTokens, NavModel, PaneTopology, Density, LayoutStructure } from "./types.js";
export interface MoodPalette {
    bg: string;
    fg: string;
    accent: string;
    muted: string;
    surface: string;
}
/** A non-empty, ordered set of on-mood palettes. Index 0 is the canonical (default) member. */
export type MoodPaletteFamily = readonly [MoodPalette, ...MoodPalette[]];
export declare const COLOR_BY_MOOD: Record<ColorMood, MoodPaletteFamily>;
export interface StanceType {
    display: string[];
    body: string[];
    mono?: string[];
    weightRegular: number;
    weightBold: number;
}
export declare const TYPE_BY_STANCE: Record<TypographyStance, StanceType>;
/** Shared modular type scale (1.25 ratio), rem. Families vary by stance; the scale is common v1. */
export declare const TYPE_SCALE_REM: Record<keyof TypeScaleTokens, number>;
/** A curated skeleton variation WITHIN a stance — the machine-readable form of a dossier's
 *  "## Ways this world varies". A variant may override the stance's nav/topology/density; whatever it
 *  omits inherits the base. variants[0] is the canonical default (matches paletteVariant's family[0]
 *  convention); variants[1+] are the alternatives a seed/author can select. */
export interface StanceLayoutVariant {
    /** Stable kebab id — this is what the identity author picks and what lands as `variantId`. */
    id: string;
    /** Human name, e.g. "Operations console". */
    label: string;
    /** One line — the CONCRETE structural difference (not adjectives). */
    note: string;
    navModel?: NavModel;
    paneTopology?: PaneTopology;
    density?: Density;
}
export interface StanceLayout {
    radius: {
        sm: number;
        md: number;
        lg: number;
    };
    columns: number;
    gutter: number;
    maxWidth: number;
    navModel: NavModel;
    paneTopology: PaneTopology;
    density: Density;
    /** Canonical zone/section sequence — the page-builder reads this as the layout's spine. */
    sectionOrder: string[];
    /** Where the primary action lives. */
    ctaPlacement: string;
    /** The ONE per-stance layout move (replaces the generic art-direction line). */
    signatureLayout: string;
    /** Curated skeleton variations; ≥1, variants[0] = canonical default. */
    variants: StanceLayoutVariant[];
}
export declare const LAYOUT_BY_STANCE: Record<LayoutStance, StanceLayout>;
/**
 * Resolve a stance + variant index into the concrete LayoutStructure that rides on the DesignSystem.
 * variantIndex 0 → variants[0] (canonical), wraps modulo variants.length (like paletteVariant indexes
 * the palette family). The selected variant's overrides win over the stance base; whatever it omits
 * inherits. Pure + deterministic.
 */
export declare function resolveLayoutStructure(stance: LayoutStance, variantIndex?: number): LayoutStructure;
/** Shared spacing scale (px) — a 4-based rhythm, common across stances in v1. Keyed by SpaceTokens. */
export declare const SPACE_PX: Record<keyof SpaceTokens, number>;
/** Shared motion defaults — durations (ms) + standard/emphasized easings. Common in v1. */
export declare const MOTION_DEFAULT: {
    durationFast: number;
    durationBase: number;
    durationSlow: number;
    easeStandard: [number, number, number, number];
    easeEmphasized: [number, number, number, number];
};
/** Illustration style defaults (line weight px, detail 1–10). cornerRadius is derived per-archetype
 *  from the layout's radius in resolve, so sharp archetypes get sharp illustrations. */
export declare const ILLUSTRATION_DEFAULT: {
    lineWeight: number;
    detail: number;
};
//# sourceMappingURL=tables.d.ts.map