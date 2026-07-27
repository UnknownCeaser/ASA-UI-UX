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

export type FontCategory =
  | "sans"
  | "grotesk"
  | "serif"
  | "mono"
  | "geometric"
  | "rounded"
  | "display"
  | "slab"
  | "blackletter"
  | "handwriting";

/** Curated Google-Fonts-loadable sibling pools, keyed by category. (✓ = seen in the VoltAgent corpus.) */
export const FONT_SIBLINGS: Record<FontCategory, string[]> = {
  sans: ["Inter", "DM Sans", "Rubik", "Manrope", "Work Sans", "Plus Jakarta Sans", "Figtree", "Geist"], // Inter/DM Sans/Rubik/Geist ✓
  grotesk: ["Space Grotesk", "Archivo", "Bricolage Grotesque", "Familjen Grotesk", "Hanken Grotesk"],
  serif: ["Playfair Display", "Fraunces", "Lora", "Spectral", "Newsreader", "Instrument Serif", "DM Serif Display"], // Instrument Serif ✓
  mono: ["JetBrains Mono", "IBM Plex Mono", "Space Mono", "Fira Code", "Geist Mono"], // JetBrains/Geist Mono ✓
  geometric: ["Poppins", "Montserrat", "Jost", "Outfit", "Questrial"],
  rounded: ["Quicksand", "Nunito", "Varela Round", "Comfortaa", "Fredoka"],
  display: ["Orbitron", "Unbounded", "Syne", "Chakra Petch", "Rajdhani", "Bebas Neue"],
  slab: ["Roboto Slab", "Zilla Slab", "Aleo"],
  blackletter: ["UnifrakturCook", "Pirata One"],
  handwriting: ["Caveat", "Shadows Into Light", "Gloria Hallelujah"],
};

/** Each TypographyStance's nearest category, so a divergence swap stays in the stance's voice. */
export const STANCE_CATEGORY: Record<TypographyStance, FontCategory> = {
  "serif-editorial": "serif",
  "serif-or-display-heavy": "serif",
  "clashing-pairings": "display",
  "chromatic-chrome": "display",
  "monospace-terminal": "mono",
  "distressed-glitch": "display",
  "hand-torn": "handwriting",
  "inside-the-scene": "grotesk",
  "grotesk-swiss": "sans",
  "grotesk-heavy": "grotesk",
  "geometric-grotesk": "geometric",
  "deco-display": "display",
  "techno-mono": "mono",
  "rounded-humanist": "rounded",
  "blackletter-news": "blackletter",
  "fantasy-uncial": "serif",
  "cinematic-condensed": "display",
  "botanical-nouveau": "serif",
  "victorian-industrial": "serif",
  "technical-mono-annotate": "mono",
};

/** The display-face sibling pool for a stance (used as perturb input). */
export function displaySiblingsFor(stance: TypographyStance): string[] {
  return FONT_SIBLINGS[STANCE_CATEGORY[stance]];
}
