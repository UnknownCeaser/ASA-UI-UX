/**
 * ASA V5 — sibling font vocabulary for intra-archetype divergence (Phase 1d).
 *
 * Provenance note: we audited two real-world design-system corpora to ground this —
 *   • UXPin/adele (103 systems) is a metadata CATALOG (it records *whether* a system has a palette/
 *     type and links to it), so it carries no extractable token values.
 *   • VoltAgent/awesome-design-md (74 systems) carries real token VALUES, but their type is mostly
 *     PROPRIETARY (NVIDIA-EMEA, FerrariSans, PlayStation SST, …) — not web-loadable in our output.
 * So a vocabulary scraped verbatim from real systems would mostly fail to render. Instead these pools
 * are CURATED to be Google-Fonts-loadable and category-coherent; a subset is corroborated by the
 * VoltAgent corpus (Inter, DM Sans, Rubik, IBM Plex Sans, Geist, JetBrains Mono, Geist Mono,
 * Instrument Serif all appear there). Regenerate the corroboration report with
 * `node scripts/ingest-design-systems.mjs <clone-dir>`.
 *
 * These are used by perturbTokens to swap a vibe's DISPLAY face to a sibling within the same
 * typographic voice — visible divergence that still loads (the composer adds the Google Fonts <link>
 * for whatever family lands in --asa-typography-displayFamily).
 */
import type { TypographyStance } from "../archetypes/types.js";
export type FontCategory = "sans" | "grotesk" | "serif" | "mono" | "geometric" | "rounded" | "display" | "slab" | "blackletter" | "handwriting";
/** Curated Google-Fonts-loadable sibling pools, keyed by category. (✓ = seen in the VoltAgent corpus.) */
export declare const FONT_SIBLINGS: Record<FontCategory, string[]>;
/** Each TypographyStance's nearest category, so a divergence swap stays in the stance's voice. */
export declare const STANCE_CATEGORY: Record<TypographyStance, FontCategory>;
/** The display-face sibling pool for a stance (used as perturb input). */
export declare function displaySiblingsFor(stance: TypographyStance): string[];
//# sourceMappingURL=font-vocab.d.ts.map