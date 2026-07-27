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
import type {
  TypeScaleTokens,
  SpaceTokens,
  NavModel,
  PaneTopology,
  Density,
  LayoutStructure,
} from "./types.js";

// ─── Color: a curated FAMILY of palettes per ColorMood ────────────────────────────────────────
//
// Each mood resolves to a *set* of hand-tuned, genuinely-distinct-but-on-mood palettes, not a
// single point. resolveDesignSystem picks one by `paletteVariant` (see resolve.ts) so two takes
// on the same archetype (e.g. two Cyberpunk-HUD prompts) land on different colour stories instead
// of the identical scheme every time — while every member still unmistakably reads as that mood
// (canvas polarity + character preserved).
//
// INVARIANT — index 0 of every family is the ORIGINAL canonical palette, verbatim. paletteVariant
// defaults to 0, so any caller that resolves without a variant (and every existing test/fixture)
// gets byte-identical output. New variety is strictly opt-in via a non-zero paletteVariant.

export interface MoodPalette {
  bg: string;
  fg: string;
  accent: string;
  muted: string;
  surface: string;
}

/** A non-empty, ordered set of on-mood palettes. Index 0 is the canonical (default) member. */
export type MoodPaletteFamily = readonly [MoodPalette, ...MoodPalette[]];

export const COLOR_BY_MOOD: Record<ColorMood, MoodPaletteFamily> = {
  "monochrome-accent": [
    { bg: "#ffffff", fg: "#0a0a0a", accent: "#ff3b30", muted: "#6b6b6b", surface: "#f4f4f4" },
    { bg: "#ffffff", fg: "#0a0a0a", accent: "#2b5cff", muted: "#6b6b6b", surface: "#f3f5fb" },
    { bg: "#ffffff", fg: "#0a0a0a", accent: "#00a86b", muted: "#6b6b6b", surface: "#f2f6f4" },
    { bg: "#0b0b0b", fg: "#f5f5f5", accent: "#ff6a00", muted: "#7a7a7a", surface: "#171717" },
  ],
  "clashing-maximal": [
    { bg: "#fce300", fg: "#1a0dab", accent: "#ff2d95", muted: "#7a3cff", surface: "#d6ff00" },
    { bg: "#00e5ff", fg: "#d10057", accent: "#ffe600", muted: "#7c00ff", surface: "#ff5ecb" },
    { bg: "#ff7a00", fg: "#2b00a3", accent: "#00ffa3", muted: "#ff2d95", surface: "#ffd400" },
    { bg: "#b6ff00", fg: "#c400c4", accent: "#0026ff", muted: "#ff6a00", surface: "#00e0ff" },
  ],
  "y2k-chrome": [
    { bg: "#c8d0dc", fg: "#1b1f2a", accent: "#b6ff00", muted: "#8a93a6", surface: "#e6ebf2" },
    { bg: "#c8d0dc", fg: "#1b1f2a", accent: "#ff5ecb", muted: "#8a93a6", surface: "#eef1f6" },
    { bg: "#cfd8e2", fg: "#161b26", accent: "#38f0e0", muted: "#8794a6", surface: "#e6ebf2" },
    { bg: "#c8d0dc", fg: "#1b1f2a", accent: "#ff7a1a", muted: "#8a93a6", surface: "#e6ebf2" },
  ],
  "void-plus-neon": [
    { bg: "#050507", fg: "#f5f5f7", accent: "#00f0ff", muted: "#6a6a72", surface: "#101015" },
    { bg: "#050507", fg: "#f5f5f7", accent: "#4dff88", muted: "#6a6a72", surface: "#101015" },
    { bg: "#050507", fg: "#f5f5f7", accent: "#ff2d8f", muted: "#6a6a72", surface: "#101015" },
    { bg: "#050507", fg: "#f5f5f7", accent: "#ffb020", muted: "#6a6a72", surface: "#101015" },
  ],
  "earth-riso": [
    { bg: "#f4efe1", fg: "#2a2622", accent: "#e8552d", muted: "#8a8275", surface: "#ece4d2" },
    { bg: "#f2eee2", fg: "#26241f", accent: "#2b5cd6", muted: "#8a8275", surface: "#e8e6dd" },
    { bg: "#f4efe1", fg: "#232620", accent: "#1f8a55", muted: "#8a8275", surface: "#ece4d2" },
    { bg: "#f4efe1", fg: "#2a2622", accent: "#d6337a", muted: "#8a8275", surface: "#ece4d2" },
  ],
  "phosphor-terminal": [
    { bg: "#020a02", fg: "#33ff66", accent: "#33ff66", muted: "#1c5c2c", surface: "#03140a" },
    { bg: "#0a0600", fg: "#ffb000", accent: "#ffb000", muted: "#6b4a00", surface: "#140d02" },
    { bg: "#00080a", fg: "#33f0ff", accent: "#33f0ff", muted: "#135a63", surface: "#021216" },
    { bg: "#05060a", fg: "#e8f0ff", accent: "#7fb0ff", muted: "#4a5a7a", surface: "#0c1020" },
  ],
  "rgb-split": [
    { bg: "#0a0a0a", fg: "#f0f0f0", accent: "#ff003c", muted: "#777777", surface: "#141414" },
    { bg: "#0a0a0a", fg: "#f0f0f0", accent: "#00e5ff", muted: "#777777", surface: "#141414" },
    { bg: "#0a0a0a", fg: "#f0f0f0", accent: "#ff00d4", muted: "#777777", surface: "#141414" },
    { bg: "#0a0a0a", fg: "#f0f0f0", accent: "#ff6a00", muted: "#777777", surface: "#141414" },
  ],
  "photo-led": [
    { bg: "#14161a", fg: "#e8eaed", accent: "#4ad6ff", muted: "#6c7079", surface: "#1d2026" },
    { bg: "#14161a", fg: "#e8eaed", accent: "#4dffa1", muted: "#6c7079", surface: "#1d2026" },
    { bg: "#14161a", fg: "#e8eaed", accent: "#ffb84d", muted: "#6c7079", surface: "#1d2026" },
    { bg: "#14161a", fg: "#e8eaed", accent: "#ff5ea8", muted: "#6c7079", surface: "#1d2026" },
  ],
  "swiss-signal": [
    { bg: "#ffffff", fg: "#111111", accent: "#d50000", muted: "#767676", surface: "#f2f2f2" },
    { bg: "#ffffff", fg: "#111111", accent: "#0033cc", muted: "#767676", surface: "#f2f2f2" },
    { bg: "#ffffff", fg: "#111111", accent: "#ff5500", muted: "#767676", surface: "#f2f2f2" },
    { bg: "#111111", fg: "#f5f5f5", accent: "#ff3b30", muted: "#8a8a8a", surface: "#1c1c1c" },
  ],
  "pop-primary": [
    { bg: "#fff8e7", fg: "#0b0b0b", accent: "#ff5470", muted: "#5b5b5b", surface: "#00d1b2" },
    { bg: "#fdf6e3", fg: "#0b0b0b", accent: "#2d6bff", muted: "#5b5b5b", surface: "#ffd93d" },
    { bg: "#fff5f8", fg: "#0b0b0b", accent: "#7c4dff", muted: "#5b5b5b", surface: "#b6ff3d" },
    { bg: "#fff8e7", fg: "#0b0b0b", accent: "#ff6b35", muted: "#5b5b5b", surface: "#4dd4ff" },
  ],
  "bauhaus-primary": [
    { bg: "#f3ead8", fg: "#1a1a1a", accent: "#e63946", muted: "#2a6f97", surface: "#f4c430" },
    { bg: "#f3ead8", fg: "#1a1a1a", accent: "#1d4ed8", muted: "#e63946", surface: "#f4c430" },
    { bg: "#f3ead8", fg: "#1a1a1a", accent: "#f4a300", muted: "#1d4ed8", surface: "#e63946" },
    { bg: "#efe9dc", fg: "#161616", accent: "#2a6f97", muted: "#e63946", surface: "#f2c14e" },
  ],
  "noir-gold": [
    { bg: "#0c0b0a", fg: "#f3ead3", accent: "#c9a227", muted: "#8a7d5a", surface: "#161310" },
    { bg: "#0d0e10", fg: "#eef0f2", accent: "#cfd2d6", muted: "#6d7075", surface: "#15161a" },
    { bg: "#0c0b0a", fg: "#f3ead3", accent: "#d9a679", muted: "#8a7d5a", surface: "#161310" },
    { bg: "#0b0d0c", fg: "#efe7cf", accent: "#1f8a5b", muted: "#6f7d70", surface: "#131614" },
  ],
  "neon-hud": [
    { bg: "#07080d", fg: "#d7e0ff", accent: "#ff2bd6", muted: "#36e0ff", surface: "#0e1222" },
    { bg: "#08131a", fg: "#d7f5ff", accent: "#21e6ff", muted: "#7dff4d", surface: "#0a1a22" },
    { bg: "#140f08", fg: "#ffe6cc", accent: "#ff9f1c", muted: "#ff4d6d", surface: "#1c140a" },
    { bg: "#0c0a1a", fg: "#e4dcff", accent: "#8a5cff", muted: "#2ff0c0", surface: "#120e26" },
  ],
  "pastel-aurora": [
    { bg: "#fef6ff", fg: "#2b2440", accent: "#b388ff", muted: "#9aa6c2", surface: "#ffe1f0" },
    { bg: "#f2fffb", fg: "#233a34", accent: "#7ce0c0", muted: "#9ac2b4", surface: "#e1fff2" },
    { bg: "#fff7f2", fg: "#40342b", accent: "#ffab8a", muted: "#c2a99a", surface: "#ffeede" },
    { bg: "#f4f8ff", fg: "#242c40", accent: "#8ab6ff", muted: "#9aa6c2", surface: "#e1efff" },
  ],
  "newsprint": [
    { bg: "#efe9dd", fg: "#1a1a1a", accent: "#b80f0a", muted: "#6e6658", surface: "#e3dcce" },
    { bg: "#efe9dd", fg: "#1a1a1a", accent: "#14387f", muted: "#6e6658", surface: "#e3dcce" },
    { bg: "#efe9dd", fg: "#1a1a1a", accent: "#1c6b3c", muted: "#6e6658", surface: "#e3dcce" },
    { bg: "#ece3d0", fg: "#241c12", accent: "#8a4b1f", muted: "#8a7d64", surface: "#e0d5be" },
  ],
  "data-ink": [
    { bg: "#fbfbf8", fg: "#14110f", accent: "#2563eb", muted: "#8a8a8a", surface: "#f0f0ec" },
    { bg: "#fbfbf8", fg: "#14110f", accent: "#0d9488", muted: "#8a8a8a", surface: "#f0f0ec" },
    { bg: "#fbfbf8", fg: "#14110f", accent: "#7c3aed", muted: "#8a8a8a", surface: "#f0f0ec" },
    { bg: "#0f1216", fg: "#e6e8ea", accent: "#38bdf8", muted: "#6b7280", surface: "#171b21" },
  ],
  "arcane-ember": [
    { bg: "#0b0a12", fg: "#efe6d6", accent: "#f5a623", muted: "#6b5a7a", surface: "#161426" },
    { bg: "#0a1014", fg: "#e6f2ee", accent: "#3fd9c9", muted: "#4a6b6b", surface: "#12202a" },
    { bg: "#100a0a", fg: "#f0e2d6", accent: "#d6402f", muted: "#6b4a4a", surface: "#1c1412" },
    { bg: "#0a1010", fg: "#e8f0e0", accent: "#6fae5a", muted: "#4a6b52", surface: "#141c16" },
  ],
  "cine-teal-orange": [
    { bg: "#0c0f12", fg: "#f2ede6", accent: "#ff8a3d", muted: "#4a6b73", surface: "#14201f" },
    { bg: "#0b1114", fg: "#eef3f5", accent: "#4ea8c9", muted: "#46666f", surface: "#122024" },
    { bg: "#0e0d0b", fg: "#f2ecdf", accent: "#e0a23c", muted: "#6b6250", surface: "#1a1712" },
    { bg: "#100b0b", fg: "#f2e8e6", accent: "#c23a2b", muted: "#6b4f4a", surface: "#1c1310" },
  ],
  "abyssal-aqua": [
    { bg: "#04141c", fg: "#dff3f6", accent: "#31e0d0", muted: "#3a6b78", surface: "#0a2630" },
    { bg: "#05161c", fg: "#e6f4f0", accent: "#ff6f61", muted: "#3a6b70", surface: "#0b2630" },
    { bg: "#dfeef5", fg: "#12303a", accent: "#4aa3c9", muted: "#7a97a2", surface: "#eef6fa" },
    { bg: "#06170f", fg: "#e2f2e6", accent: "#6fbf73", muted: "#3a6b52", surface: "#0c2618" },
  ],
  // Solarpunk — warm parchment/pine + brass-gold + terracotta (sun-drenched, twilight, overgrown, greenhouse).
  "verdant-brass": [
    { bg: "#f5ebd6", fg: "#1f3d2b", accent: "#c8891b", muted: "#a5613a", surface: "#e8dcc0" },
    { bg: "#14302e", fg: "#f0d8a0", accent: "#e08a3c", muted: "#7fa07a", surface: "#1e413c" },
    { bg: "#1b3a1e", fg: "#efe7ce", accent: "#e8b23a", muted: "#86a06b", surface: "#244a26" },
    { bg: "#e4ead3", fg: "#24402c", accent: "#b8821a", muted: "#9a5b34", surface: "#f2f0dc" },
  ],
  // Steampunk — oxidized-iron ground + polished brass + verdigris/parchment (brass, patina, oil-iron, patent-paper).
  "brass-patina": [
    { bg: "#1f1b17", fg: "#ece0c8", accent: "#c69a4c", muted: "#9a8a6f", surface: "#2b2620" },
    { bg: "#17211f", fg: "#d8ddce", accent: "#55a396", muted: "#9c6f52", surface: "#22302c" },
    { bg: "#131211", fg: "#cfc7b8", accent: "#b8863b", muted: "#6f6a5f", surface: "#23211c" },
    { bg: "#ece0c6", fg: "#2a231a", accent: "#9b6a34", muted: "#7a6a4f", surface: "#f4ebd6" },
  ],
  // Technical — draughting ink on a ruled ground (cyanotype, white-draft red-line, dark CAD, sepia whiteprint).
  "blueprint-cyanotype": [
    { bg: "#0d2b57", fg: "#eef4ff", accent: "#6ec6ff", muted: "#35578f", surface: "#113a6b" },
    { bg: "#f4f1e8", fg: "#2a2e35", accent: "#cc3b2e", muted: "#c2bca8", surface: "#ffffff" },
    { bg: "#0b0f14", fg: "#e7edf3", accent: "#2fd4e6", muted: "#31465a", surface: "#12181f" },
    { bg: "#ece2cd", fg: "#3a2c1b", accent: "#a04a22", muted: "#b3a480", surface: "#f6efdf" },
  ],
};

// ─── Typography: families + weights per TypographyStance ───────────────────────────────────────

export interface StanceType {
  display: string[];
  body: string[];
  mono?: string[];
  weightRegular: number;
  weightBold: number;
}

const MONO_FALLBACK = ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"];

export const TYPE_BY_STANCE: Record<TypographyStance, StanceType> = {
  "serif-editorial": { display: ["Playfair Display", "Georgia", "serif"], body: ["Georgia", "Times New Roman", "serif"], weightRegular: 400, weightBold: 700 },
  "serif-or-display-heavy": { display: ["Tiempos Headline", "Georgia", "serif"], body: ["Tiempos Text", "Georgia", "serif"], weightRegular: 400, weightBold: 600 },
  "clashing-pairings": { display: ["Druk Wide", "Impact", "sans-serif"], body: ["Times New Roman", "Georgia", "serif"], weightRegular: 400, weightBold: 800 },
  "chromatic-chrome": { display: ["Orbitron", "Eurostile", "sans-serif"], body: ["Inter", "Helvetica", "sans-serif"], weightRegular: 400, weightBold: 700 },
  "monospace-terminal": { display: ["JetBrains Mono", "monospace"], body: ["JetBrains Mono", "monospace"], mono: ["JetBrains Mono", "monospace"], weightRegular: 400, weightBold: 700 },
  "distressed-glitch": { display: ["Monument Extended", "Arial Black", "sans-serif"], body: ["Arial", "Helvetica", "sans-serif"], weightRegular: 400, weightBold: 800 },
  "hand-torn": { display: ["Caveat", "Bradley Hand", "cursive"], body: ["Georgia", "serif"], weightRegular: 400, weightBold: 700 },
  "inside-the-scene": { display: ["Space Grotesk", "Helvetica", "sans-serif"], body: ["Space Grotesk", "Helvetica", "sans-serif"], weightRegular: 400, weightBold: 600 },
  "grotesk-swiss": { display: ["Helvetica Neue", "Arial", "sans-serif"], body: ["Helvetica Neue", "Arial", "sans-serif"], weightRegular: 400, weightBold: 700 },
  "grotesk-heavy": { display: ["Archivo Black", "Arial Black", "sans-serif"], body: ["Inter", "Arial", "sans-serif"], weightRegular: 500, weightBold: 900 },
  "geometric-grotesk": { display: ["Futura", "Century Gothic", "sans-serif"], body: ["Futura", "Century Gothic", "sans-serif"], weightRegular: 400, weightBold: 700 },
  "deco-display": { display: ["Poiret One", "Didot", "sans-serif"], body: ["Josefin Sans", "Georgia", "serif"], weightRegular: 300, weightBold: 700 },
  "techno-mono": { display: ["Orbitron", "Rajdhani", "sans-serif"], body: ["Rajdhani", "Inter", "sans-serif"], mono: ["Share Tech Mono", ...MONO_FALLBACK], weightRegular: 400, weightBold: 700 },
  "rounded-humanist": { display: ["Quicksand", "Nunito", "sans-serif"], body: ["Nunito", "Quicksand", "sans-serif"], weightRegular: 400, weightBold: 700 },
  "blackletter-news": { display: ["UnifrakturCook", "Old English Text MT", "serif"], body: ["PT Serif", "Georgia", "serif"], weightRegular: 400, weightBold: 700 },
  "fantasy-uncial": { display: ["Cinzel Decorative", "Trajan Pro", "serif"], body: ["EB Garamond", "Georgia", "serif"], weightRegular: 400, weightBold: 700 },
  "cinematic-condensed": { display: ["Anton", "Oswald", "Bebas Neue", "sans-serif"], body: ["Inter", "Helvetica", "sans-serif"], mono: ["Share Tech Mono", ...MONO_FALLBACK], weightRegular: 400, weightBold: 700 },
  "botanical-nouveau": { display: ["Fraunces", "Playfair Display", "serif"], body: ["Nunito Sans", "Helvetica", "sans-serif"], mono: ["IBM Plex Mono", ...MONO_FALLBACK], weightRegular: 400, weightBold: 600 },
  "victorian-industrial": { display: ["Cinzel Decorative", "Trajan Pro", "serif"], body: ["IM Fell English", "Georgia", "serif"], mono: ["Special Elite", ...MONO_FALLBACK], weightRegular: 400, weightBold: 700 },
  "technical-mono-annotate": { display: ["Chakra Petch", "Rajdhani", "sans-serif"], body: ["IBM Plex Sans", "Inter", "sans-serif"], mono: ["IBM Plex Mono", ...MONO_FALLBACK], weightRegular: 400, weightBold: 600 },
};

/** Shared modular type scale (1.25 ratio), rem. Families vary by stance; the scale is common v1. */
// Keyed by `keyof TypeScaleTokens` so adding a scale step to the interface forces an entry here (tsc).
export const TYPE_SCALE_REM: Record<keyof TypeScaleTokens, number> = {
  xs: 0.64,
  sm: 0.8,
  base: 1,
  lg: 1.25,
  xl: 1.563,
  "2xl": 1.953,
  "3xl": 2.441,
  "4xl": 3.052,
};

// ─── Layout: radius + grid per LayoutStance ───────────────────────────────────────────────────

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
  radius: { sm: number; md: number; lg: number }; // px
  columns: number;
  gutter: number; // px
  maxWidth: number; // px
  // ─── Structural grammar (resolves to LayoutStructure — prose + enums, not CSS-var tokens) ───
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

export const LAYOUT_BY_STANCE: Record<LayoutStance, StanceLayout> = {
  "broken-grid": {
    radius: { sm: 3, md: 6, lg: 12 }, columns: 12, gutter: 24, maxWidth: 1200,
    navModel: "none", paneTopology: "modular-grid", density: "balanced",
    sectionOrder: ["offset-hero", "asymmetric-feature-grid", "staggered-gallery", "editorial-pullquote", "cta"],
    ctaPlacement: "off-axis: anchored to the right-hand columns but dropped a half-row below its neighbors so it stands proud of the surrounding baseline",
    signatureLayout: "blocks snap to the strict 12-column grid and then violate it — asymmetric spans overrun their allotted columns, neighbors are staggered by a half-row so no two share a baseline, and one hero element bleeds across a gutter into the next column; the underlying grid stays legible so every offset reads as deliberate, not accidental",
    variants: [
      { id: "broken-grid-default", label: "Broken grid", note: "canonical: strict 12-col grid, blocks vertically staggered a half-row with asymmetric overrunning spans; full-bleed, no chrome, the grid legible beneath the breaks" },
      { id: "editorial-broadsheet", label: "Editorial broadsheet", note: "a thin masthead topbar caps the page; fewer, larger blocks with wide whitespace between them so each offset registers as a single editorial gesture rather than a dense field", navModel: "topbar", density: "airy" },
      { id: "collage-overlap", label: "Collage overlap", note: "blocks abandon the column snap and layer in an absolutely-positioned collage — elements overlap and bleed over one another at high stacking density instead of merely offsetting within the grid", paneTopology: "canvas", density: "dense" },
      { id: "fractured-diptych", label: "Fractured diptych", note: "the grid breaks into two unequal vertical bays (e.g. a 7/5 span split) with a single fracture seam running the page height; the two bays stagger independently instead of forming one reflowing field", paneTopology: "split" },
    ],
  },
  "editorial-scroll": {
    radius: { sm: 1, md: 2, lg: 4 }, columns: 12, gutter: 32, maxWidth: 760,
    navModel: "centered", paneTopology: "single-column", density: "airy",
    sectionOrder: ["opener-spread", "chapter-turn", "pinned-media", "inset-aside", "coda"],
    ctaPlacement: "inline in the coda at the end of the scroll — a text-set \"read next\" / subscribe link set as body type, never a sticky or floating button",
    signatureLayout: "a single narrow reading column (~760px measure) punctuated by full-bleed pinned spreads: a fixed photograph holds while three paragraphs scroll across it and releases on a hard cut, with viewport-tall chapter numerals and a multi-line accent drop cap setting the rhythm",
    variants: [
      { id: "broadsheet-default", label: "Broadsheet feature", note: "canonical near-monochrome long-scroll: double-truck opener at hero scale, chapter turns, photographs pinned while the reading column scrolls across them and releases on a hard cut; motion reserved for pins and cuts" },
      { id: "riso-zine", label: "Riso zine", note: "spreads crowd and overlap on a tighter vertical rhythm with misregistration offsets and a chunkier serif, replacing the generous whitespace with dense edge-crowding layout", density: "dense" },
      { id: "data-essay", label: "Data essay (scrollytelling)", note: "splits the column: a sticky graphic/counter pins on one side while the narrative steps through it on the other, accent reserved for the data itself", paneTopology: "split", density: "balanced" },
      { id: "literary-quarterly", label: "Literary quarterly", note: "paginates into discrete full-bleed spreads, one opener per viewport with fleuron dividers, so each sparse reveal reads as a page turn rather than a continuous scroll", navModel: "none" },
    ],
  },
  "centered-with-interactive-zones": {
    radius: { sm: 6, md: 12, lg: 24 }, columns: 12, gutter: 24, maxWidth: 1100,
    navModel: "centered", paneTopology: "single-column", density: "airy",
    sectionOrder: ["hero-runaround", "flowing-body", "pull-quote", "reading-toc", "footnote-dock"],
    ctaPlacement: "centered directly beneath the final paragraph as a single text link set in the body face — no button chrome, honoring the silent-restraint law",
    signatureLayout: "a single centered measure whose line-width varies line by line, its edges undulating around one intruding shape (a live SVG creature or silhouette) while the body re-justifies every frame so text pours rather than snaps; the cursor locally displaces glyphs that drift back after it passes",
    variants: [
      { id: "poured-column", label: "Poured column", note: "canonical centered runaround: one hero paragraph flows around a single intruding shape, re-justifying as it reflows; no chrome, one measure" },
      { id: "incunabula", label: "Incunabula spread", note: "dense justified body with a persistent marginalia column beside the measure; the wrapped object is an illuminated drop-initial, not a floating image", paneTopology: "split", density: "dense" },
      { id: "concrete-poem", label: "Concrete poem", note: "no wrapped object at all — the glyphs themselves form the shape, sparsely placed on an open free field rather than a single scroll column", paneTopology: "canvas" },
      { id: "lab-demo", label: "Lab demo", note: "self-narrating: a persistent top readout bar of frame counters/telemetry sits above the measure and an inline annotation panel splits alongside the text to expose the reflow machinery", navModel: "topbar", paneTopology: "split", density: "dense" },
    ],
  },
  "full-bleed-3d": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 12, gutter: 16, maxWidth: 1440,
    navModel: "none", paneTopology: "canvas", density: "airy",
    sectionOrder: ["loading-overture", "canvas-stage", "floating-caption", "scroll-dolly-chapters", "corner-hud"],
    ctaPlacement: "an in-scene billboard/plaque that fades into focus as the camera settles, backed by a low-corner scroll/drag affordance as the persistent fallback",
    signatureLayout: "a single full-bleed canvas owns the entire viewport with zero DOM chrome; every word and control is absolutely positioned as a floating overlay that rests in the scene's quiet negative space or dollies into focus, never boxed in a card or snapped to the grid",
    variants: [
      { id: "atmospheric-cinematic", label: "Atmospheric cinematic", note: "canonical single flowing scene: a scroll-driven camera dollies through fog chapters, type dollies into focus in the scene's quiet space, controls kept to a lone low-corner affordance" },
      { id: "museum-void", label: "Museum void", note: "discrete artifacts instead of one flowing scene: a thin exhibit rail selects one centerpiece you orbit as the focused detail, camera walking on rails between exhibits", navModel: "spine", paneTopology: "master-detail" },
      { id: "data-austere-instrument", label: "Data-austere instrument", note: "scene shares the viewport with a persistent instrument column: seed hash, frame counter and measurement callouts pinned as a fixed readout rail beside the canvas", paneTopology: "split", density: "dense" },
      { id: "arcade-terrarium", label: "Arcade terrarium", note: "playful physics scene gains a persistent HUD bar (score, reset, controls) overlaid across the top; interactive props replace the static captions and the lone corner affordance", navModel: "topbar", density: "dense" },
    ],
  },
  "torn-layered-collage": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 6, gutter: 16, maxWidth: 1280,
    navModel: "none", paneTopology: "canvas", density: "balanced",
    sectionOrder: ["paste-up-hero", "torn-section-break", "cutout-collage-gallery", "annotated-pull-quote", "tape-strip-cta", "board-back-footer"],
    ctaPlacement: "a diegetic tape strip you click — the tape tab pinned at the torn edge of the hero plane, not in any nav bar",
    signatureLayout: "overlapping cutout planes stacked on a free canvas, each scrap at its own slight angle casting a millimeter-short drop shadow, licensed to violate the 6-column grid (an elbow crosses a headline, a caption tucks half-under a photo) and bound together by scroll-linked ±8° rotation and multi-speed parallax drift",
    variants: [
      { id: "paste-up-default", label: "Live paste-up board", note: "canonical layered collage: overlapping cutout planes on a free canvas, each scrap at its own angle, bound by scroll-linked ±8° rotation and multi-speed parallax, no nav chrome" },
      { id: "swiss-1963-underlay", label: "1963 art-department", note: "cutouts snap to a disciplined Swiss editorial column instead of floating free; layering restrained to accents, motion barely perceptible — a long single scroll column, not a canvas", paneTopology: "single-column", density: "airy" },
      { id: "punk-zine-wall", label: "Punk-zine wall", note: "scraps packed wall-to-wall edge-to-edge with no breathing paper between planes, ransom-note fragments, rotation pushed to the ±8° extremes", density: "dense" },
      { id: "studio-one-cutout", label: "Contemporary-studio", note: "a single oversized hero cutout centered on generous white paper with parallax as the only flourish; minimal layering and no surrounding scene", navModel: "centered", density: "airy" },
    ],
  },
  "packed-info-overload": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 16, gutter: 8, maxWidth: 1600,
    navModel: "topbar", paneTopology: "modular-grid", density: "dense",
    sectionOrder: ["ticker-marquee", "data-table-hero", "dense-grid", "spreadsheet-pricing", "index-footer"],
    ctaPlacement: "an inverted grid cell inside the dense matrix, flush against the rules — one cell circled or flipped to a solid primary in crude red, never a floating rounded button",
    signatureLayout: "every region is a cell in one explicitly drawn, gridline-visible matrix: monospace/tabular data packed edge-to-edge and butting directly against 1px hairline rules with zero radius and no gutter air, so the whole page reads as a single proof sheet — punctuated by an occasional giant numeral spanning many cells as architecture",
    variants: [
      { id: "swiss-feral-wall", label: "Swiss-gone-feral wall", note: "canonical packed matrix: masthead + ticker over a rigorously ruled grid of cells overstuffed edge-to-edge — the most disciplined chaos, one visible gridline-drawn wall" },
      { id: "terminal-readout", label: "Terminal readout", note: "drops the masthead to a bare one-line status strip and packs everything into a single scrolling monospace console column — one continuous readout instead of a tiled cell matrix", navModel: "none", paneTopology: "single-column" },
      { id: "amber-workstation", label: "Amber workstation", note: "splits into a thin numbered menu rail (> ls ./sections) beside an output/detail pane — a list that drives a detail region instead of a flat grid of peers", navModel: "spine", paneTopology: "master-detail" },
      { id: "bbs-art-canvas", label: "BBS art-canvas", note: "abandons the ruled grid for a full-bleed layered scene where collaged blocks, dithered art, and CP437 slabs overlap and stack in free absolute position", navModel: "none", paneTopology: "canvas" },
    ],
  },
  "scan-lines-chrome-frame": {
    radius: { sm: 4, md: 8, lg: 16 }, columns: 12, gutter: 20, maxWidth: 1024,
    navModel: "topbar", paneTopology: "single-column", density: "balanced",
    sectionOrder: ["window-titlebar", "chrome-wordmark-hero", "marquee-ticker", "feature-grid", "dialog-cta", "hit-counter-footer"],
    ctaPlacement: "the primary action is a beveled OK button inside a Windows-9x dialog box that actually gates the interaction; a persistent shortcut also rides the titlebar's right edge beside the close/minimize/maximize controls",
    signatureLayout: "the whole page is wrapped in a single OS window — a beveled titlebar with working window controls caps it, an inset scrollbar runs the right edge, and horizontal scan lines overlay the content, which scrolls as one column inside the chrome frame at a fixed ~1024px width",
    variants: [
      { id: "corporate-1997", label: "Corporate 1997 window", note: "canonical single chrome window: beveled titlebar + File/Edit menu bar caps a one-column scroll, earnest 'Welcome to our Web Site' hero, feature list, sign-the-page hit-counter footer" },
      { id: "mall-goth-dusk", label: "Mall-goth dusk column", note: "OS chrome recedes; a narrow centered contemplative column floats over a full-bleed liminal dusk photograph, a single slow marquee, wide negative space instead of stacked sections", navModel: "centered", density: "airy" },
      { id: "millennium-chrome", label: "Millennium-bug split hero", note: "hero splits into two side-by-side bays — a floating chrome wordmark over a raytraced CGI atrium on one side, a blobject/product spec panel on the other — instead of one stacked column", paneTopology: "split" },
      { id: "geocities-desktop", label: "GeoCities desktop of windows", note: "content sections become draggable, freely-placed OS windows layered over a tiled star background (one deliberately half-off-screen), maximum animation and packed density rather than a single framed scroll", paneTopology: "canvas", density: "dense" },
    ],
  },
  "fractured": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 12, gutter: 12, maxWidth: 1280,
    navModel: "none", paneTopology: "canvas", density: "balanced",
    sectionOrder: ["sync-loss-hero", "quotation-breaker", "fractured-feature-grid", "misaligned-reseat", "scanline-cta"],
    ctaPlacement: "an oversized quotation-marked word — the \"quotation door\" — set in load-bearing whitespace mid-page as the primary trigger, not a header button",
    signatureLayout: "an intact 12-column grid whose alignment is deliberately violated — columns shear mid-page and whole sections reseat a few pixels off-baseline — with oversized quotation marks and slashes straddling the seams as structural breakers, the original grid still inferable beneath the fracture",
    variants: [
      { id: "fractured-default", label: "Fractured grid", note: "canonical broken grid: an intact 12-col scaffold deliberately sheared, uneven load-bearing whitespace between dropouts, quotation-mark breakers straddling the seams; sync-loss hero then a misaligned-reseat section" },
      { id: "digital-violence", label: "Digital violence", note: "maximal layered datamosh: overlapping macroblock walls, hex-dump strips and hover-corrupting cards fill the canvas edge-to-edge with no rest gaps — the densest register", density: "dense" },
      { id: "fashion-broken", label: "Fashion-broken", note: "sparse expensive negative space cleaved by a single precise vertical fracture; oversized quotation marks are the only ornament — one clean break instead of many", paneTopology: "split", density: "airy" },
      { id: "terminal-haunt", label: "Terminal haunt", note: "a slow terminal-style feed down a single scroll column beside a thin icon gutter; corruption enters as intermittent ghost scanlines rather than hard shear — slow and eerie, not loud", navModel: "spine", paneTopology: "single-column" },
    ],
  },
  "swiss-grid": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 12, gutter: 24, maxWidth: 1200,
    navModel: "topbar", paneTopology: "modular-grid", density: "balanced",
    sectionOrder: ["wordmark-bar", "editorial-headline", "module-grid", "objective-photo-cell", "tabular-manifest", "accent-point-cta"],
    ctaPlacement: "a single small accent element parked at one precise grid intersection, flush-left and never centered, so it reads as the one inevitable action on an otherwise restrained page",
    signatureLayout: "content blocks placed on a strict 12-column module and set flush-left / ragged-right with mathematical whitespace and zero drawn borders or card outlines — the grid is felt through alignment alone — punctuated by one 90-degree line of type running vertically up the left margin",
    variants: [
      { id: "contemporary-revival", label: "Contemporary revival", note: "screen-native canonical: flush-left topbar wordmark plus alignment-carried nav, one decisive headline, and responsive 12-column content modules with no drawn borders; accent used as an interactive/hover state" },
      { id: "basel-severe", label: "Basel severe", note: "near-total-typography poster with no image and no nav chrome — one flush-left headline at extreme scale stacked down a single column, whitespace-dominant, accent almost withheld", navModel: "none", paneTopology: "single-column", density: "airy" },
      { id: "zurich-constructive", label: "Zurich constructive", note: "the poster as diagram — circles, arcs and bars generated from the grid's arithmetic laid out as a free layered figure on a bare canvas, typography subordinate to the constructed geometry, no nav", navModel: "none", paneTopology: "canvas", density: "airy" },
      { id: "corporate-international", label: "Corporate international", note: "Unimark-style manual/signage system: a persistent left rail of sections beside a dense flush-left tabular manifest whose structure is carried by alignment alone (no rules, no zebra), cooler and denser", navModel: "rail", paneTopology: "master-detail", density: "dense" },
    ],
  },
  "hard-shadow-cards": {
    radius: { sm: 2, md: 4, lg: 8 }, columns: 12, gutter: 24, maxWidth: 1200,
    navModel: "topbar", paneTopology: "modular-grid", density: "balanced",
    sectionOrder: ["hero", "marquee-strip", "card-grid", "pricing", "cta-banner"],
    ctaPlacement: "a chunky hard-shadow button top-right in the bordered topbar, echoed as a full-width bordered CTA banner closing the page",
    signatureLayout: "every block is a hard-bordered card carrying a zero-blur offset shadow (a second sheet of card glued behind it), laid on a corkboard grid where blocks butt edge-to-edge and rotated sticker badges overlap the borders — negative space exists mainly to let each shadow land",
    variants: [
      { id: "hard-shadow-default", label: "Hard-shadow storefront", note: "canonical corkboard card grid under a bordered topbar: hero, packing-tape marquee, hard-shadow card grid, pricing, full-width CTA banner" },
      { id: "candy-shop-maximal", label: "Candy-shop maximal", note: "chrome stripped to a full-bleed poster wall — blocks butt edge-to-edge with high sticker-badge density and stacked marquee strips packing the grid tight", navModel: "none", density: "dense" },
      { id: "riso-restrained", label: "Riso-print restrained", note: "sparser grid — fewer, wider blocks per row with generous shadow-landing gaps so the corkboard breathes; black linework carries the structure", density: "airy" },
      { id: "corporate-punk", label: "Corporate-punk zine", note: "collapses the card grid into a single full-width editorial scroll of stacked hard-shadow section blocks — a fintech landing, not a storefront", paneTopology: "single-column" },
    ],
  },
  "diagonal-constructivist": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 12, gutter: 20, maxWidth: 1280,
    navModel: "none", paneTopology: "canvas", density: "balanced",
    sectionOrder: ["wedge-nav", "diagonal-masthead", "hero-primitive", "manifesto-block", "geometric-stat-block"],
    ctaPlacement: "the page-scale red circle button sits bottom-left as counterweight to the diagonal type mast top-right, its label set along the circle's chord",
    signatureLayout: "a single steep diagonal rule (15–45°) is the page's compositional axis: rotated headline type marches up the rule while level body zones fence off below it and page-scale primitives (red circle, wedge) counterweight across the diagonal — depth stated by overlap order, never shadow, and never centered",
    variants: [
      { id: "constructivist-poster", label: "Constructivist poster", note: "canonical diagonal poster — one steep diagonal axis with a rotated type mast counterweighted by page-scale primitives; nav lives as live shapes inside the canvas" },
      { id: "agit-constructivist", label: "Agit-Constructivist", note: "overlapping red/black fields and photomontage crops packed edge-to-edge with propaganda urgency, tension-whitespace nearly eliminated and the diagonals steepest", density: "dense" },
      { id: "swiss-inheritor", label: "Swiss inheritor", note: "the latent grid reasserts: primitives snap into a modular card grid beneath a level top rule, the diagonal cut to a single decisive accent, whitespace reopened", navModel: "topbar", paneTopology: "modular-grid", density: "airy" },
      { id: "bauhaus-stage", label: "Bauhaus stage (Schlemmer)", note: "three symmetrical bays of stacked circle-primitives read as a proscenium stage of implied figures/masks, replacing the single asymmetric diagonal scene", paneTopology: "triptych" },
    ],
  },
  "symmetrical-ornament": {
    radius: { sm: 2, md: 4, lg: 8 }, columns: 12, gutter: 28, maxWidth: 1080,
    navModel: "centered", paneTopology: "single-column", density: "airy",
    sectionOrder: ["cartouche-masthead", "sunburst-hero", "ornament-divider", "centered-feature-column", "marquee-footer"],
    ctaPlacement: "a single centered button on the plumb-line spine directly beneath the hero cartouche, flanked by double hairline rules — the RSVP line of an engraved invitation",
    signatureLayout: "everything mirrors across a central plumb line: a monogram cartouche and sunburst headline stacked on the spine, with ornament — double hairline rules, stepped ziggurat borders and fan motifs — folding out symmetrically to both margins, and sparse centered body text beneath like an engraved invitation",
    variants: [
      { id: "engraved-invitation", label: "Engraved invitation", note: "canonical axial spine: cartouche masthead, sunburst hero, hairline-rule dividers and sparse centered body, ornament rationed to accents with formal whitespace between zones" },
      { id: "gatsby-maximal", label: "Gatsby maximal", note: "champagne-maximal filigree packed edge to edge — stacked cartouches, fan motifs and ziggurat borders fill both margins and crowd the spine, zones abut with little breathing room", density: "dense" },
      { id: "streamline-moderne", label: "Streamline Moderne", note: "cooler horizontal register: a horizontal top nav band of long speed-line rules, and sections stacked as full-width horizontal bands instead of centered on the vertical spine; ornament reduced", navModel: "topbar" },
      { id: "metropolis-noir", label: "Metropolis noir", note: "three symmetrical vertical bays like skyscraper setbacks stand side by side on the spine, architectural and severe, ornament reduced to structural silhouette", paneTopology: "triptych" },
    ],
  },
  "hud-overlay": {
    radius: { sm: 2, md: 4, lg: 6 }, columns: 12, gutter: 16, maxWidth: 1440,
    navModel: "none", paneTopology: "canvas", density: "dense",
    sectionOrder: ["boot-sequence", "target-hero", "telemetry-rail", "acquisition-grid", "command-cta"],
    ctaPlacement: "centered inside the acquisition reticle in the target bay, framed by four corner ticks and styled as a locked-on command (e.g. 'jack in')",
    signatureLayout: "bracketed acquisition frames with corner ticks bind every region; the center bay is reserved for the target message while the periphery is densely packed with column-aligned monospace telemetry readouts, so the screen reads as a live instrument rather than a page",
    variants: [
      { id: "hud-instrument", label: "Avionics instrument", note: "canonical HUD: a center target bay holds the message, the periphery is packed with aligned monospace telemetry inside bracketed acquisition frames, full-bleed with no page chrome" },
      { id: "milspec-avionics", label: "Milspec avionics", note: "adds a thin vertical function spine of icon selectors down one edge plus a center crosshair reticle, with every element snapped to a visible calibrated grid and telemetry calmed to labeled ticks", navModel: "spine" },
      { id: "corporate-black-ice", label: "Corporate black-ICE", note: "strips the periphery clutter to a calm two-region split, a watching content feed beside one hairline-framed readout, near-empty with thin rules only and no packed telemetry bays", paneTopology: "split", density: "airy" },
      { id: "retro-terminal", label: "Retro-terminal", note: "collapses the layered scene to a single centered monospace column that scrolls like a boot log / self-test, section labels as terminal prompts, with no periphery telemetry bays", paneTopology: "single-column" },
    ],
  },
  "blob-organic": {
    radius: { sm: 16, md: 28, lg: 48 }, columns: 12, gutter: 28, maxWidth: 1120,
    navModel: "none", paneTopology: "canvas", density: "airy",
    sectionOrder: ["nav-orb", "aurora-hero", "feature-islands", "testimonial", "droplet-cta"],
    ctaPlacement: "a floating pill-blob centered beneath the hero headline with generous breathing space around it; on submit it absorbs into a droplet and exhales a checkmark",
    signatureLayout: "content islands float as free-form blobs on an active field of negative space instead of snapping to the grid — two aurora blobs drift and merge behind the hero headline, and each feature is its own undulating island with no box, border, or divider",
    variants: [
      { id: "aurora-electric", label: "Aurora electric", note: "canonical full-bleed field: two aurora blobs drift and merge behind the hero headline, feature islands float below on active negative space, nav orb floats free" },
      { id: "nursery-quiet", label: "Nursery quiet", note: "collapses the floating field into one calm centered reading column, near-still with a single island per scroll step", navModel: "centered", paneTopology: "single-column" },
      { id: "lab-organic", label: "Lab organic", note: "adds a thin icon spine for specimen switching and splits the blob canvas from a persistent fine-label annotation panel", navModel: "spine", paneTopology: "split", density: "balanced" },
      { id: "toy-clay", label: "Toy clay", note: "resolves the free canvas into a modular grid of thick claymorphic tiles that squish on press, so blobs become discrete tactile cards rather than a drifting field", paneTopology: "modular-grid", density: "balanced" },
    ],
  },
  "broadsheet-columns": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 12, gutter: 28, maxWidth: 1280,
    navModel: "topbar", paneTopology: "modular-grid", density: "dense",
    sectionOrder: ["masthead", "lead-story", "column-well", "halftone-feature", "classifieds-footer"],
    ctaPlacement: "a stamp-red, slightly-misregistered EXTRA kicker or price-circle pinned to the top-right corner of the masthead nameplate, overprinted off its black keyline",
    signatureLayout: "body sets in multiple justified text columns divided by 0.5px hairline vertical rules; rectangular story modules span a variable number of those columns and pack edge-to-edge under a ruled masthead, each opening with a dateline and a drop cap — a pressed page, never a scroll of cards",
    variants: [
      { id: "gray-lady", label: "Mid-century gray lady", note: "canonical NYT print grammar: ruled masthead, an even eight-column justified grid with hairline column rules, small restrained heads, story modules of similar weight and no screaming lead" },
      { id: "yellow-press", label: "1890s yellow-press", note: "banner headlines stacked five decks deep run full-bleed and subsume the tidy nameplate; the grid below packs even narrower, more numerous columns with engraving blocks instead of halftones", navModel: "none" },
      { id: "tabloid-splash", label: "1970s tabloid", note: "the column grid collapses to one full-bleed halftone photo with a single giant word overprinted on it, agate score-lines banded beneath — a layered poster front rather than a text well", paneTopology: "canvas" },
      { id: "zine-spread", label: "Contemporary zine", note: "Newspaper Club register: two side-by-side feature bays with generous duotone images, wider gutters and fewer, airier columns — newsprint grammar used knowingly", paneTopology: "split", density: "airy" },
    ],
  },
  "dashboard-modular": {
    radius: { sm: 6, md: 10, lg: 16 }, columns: 12, gutter: 16, maxWidth: 1440,
    navModel: "rail", paneTopology: "modular-grid", density: "dense",
    sectionOrder: ["kpi-strip", "primary-chart", "modular-card-grid", "data-table", "detail-drawer"],
    ctaPlacement: "top-right of the header bar, beside the account menu",
    signatureLayout: "a modular grid of self-contained widgets (KPI tiles, charts, lists) that span 1-2 columns, anchored by a persistent left rail; the content region reflows density-first with no hero",
    variants: [
      { id: "modular-default", label: "Modular dashboard", note: "canonical widget grid: KPI strip, hero chart, modular cards, then a table below" },
      { id: "exec-overview", label: "Executive overview", note: "KPI strip dominant, one hero chart, sparse tables; scannable", density: "balanced" },
      { id: "ops-console", label: "Operations console", note: "table-first, KPIs a thin ribbon, drill into a detail pane", paneTopology: "master-detail", density: "dense" },
      { id: "analyst-split", label: "Analyst split-view", note: "chart canvas beside a persistent query/filter panel", paneTopology: "split" },
    ],
  },
  "mythic-tableau": {
    radius: { sm: 2, md: 6, lg: 14 }, columns: 12, gutter: 24, maxWidth: 1440,
    navModel: "centered", paneTopology: "single-column", density: "airy",
    sectionOrder: ["vista-hero", "lore-descent", "feature-tableau", "testament", "summons-cta"],
    ctaPlacement: "centered directly beneath the hero cartouche, low in the painted vista, rendered as a wax-seal summons button",
    signatureLayout: "A full-bleed painted vista fills the opening frame with a centered heraldic title held in a hairline cartouche crowning it; everything below descends in one narrowing centered column of stacked full-width bands, each a shallower haze plane, so scrolling reads as descending into the valley — chambers under a keep.",
    variants: [
      { id: "mythic-tableau-default", label: "Mythic tableau", note: "canonical descent: a full-bleed vista hero crowned by a centered cartouche title, then a single centered column stacking lore bands that narrow and thin plane by plane toward the foot" },
      { id: "illuminated-scriptorium", label: "Illuminated manuscript", note: "adds a persistent index rail of chapters/appendices beside a denser inscribed reading column with marginalia gutters — a scholarly lore-wiki structure instead of a pure scroll descent", navModel: "rail", density: "balanced" },
      { id: "ember-gloom-poster", label: "Ember-gloom poster", note: "collapses the descent into one full-bleed layered scene: a single ember-lit vista with content floating over stacked depth planes, no bounded column and no descent stack", navModel: "none", paneTopology: "canvas" },
      { id: "ghibli-pastoral-triptych", label: "Ghibli pastoral triptych", note: "replaces the vertical descent with three symmetrical daylight bays side by side — a storybook triptych of breathing vistas read left-to-right rather than top-down", paneTopology: "triptych", density: "balanced" },
    ],
  },
  "letterboxed-hero": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 12, gutter: 24, maxWidth: 1440,
    navModel: "none", paneTopology: "canvas", density: "airy",
    sectionOrder: ["letterbox-hero", "tagline", "frame-sequence", "cta", "billing-block"],
    ctaPlacement: "lower third of the hero frame, inside the letterbox safe-area beneath the title, set as a terse condensed/mono label",
    signatureLayout: "one full-bleed cinemagraph locked to a fixed cinematic aspect ratio fills the viewport between physical letterbox bars, with the tracked-wide condensed title and the mono billing block layered directly over the lower third of the frame — no surrounding chrome, the image itself is the page",
    variants: [
      { id: "hushed-onesheet", label: "Hushed one-sheet", note: "canonical near-still poster: one full-bleed cinemagraph with a minimal tracked title and mono credit block layered over the lower third, subliminal single-element motion and maximum negative space" },
      { id: "bass-graphic", label: "Bass graphic-mark", note: "a flat cut-paper title panel partitions the viewport into two bays — solid graphic mark beside the photographic footage — instead of floating over it, so the frame is split rather than a single layered scene", paneTopology: "split" },
      { id: "trailer-maximal", label: "Trailer-house maximal", note: "the billing block expands into a dense stacked credit crawl and the single hero frame becomes a fast percussive run of several full-bleed frames — many more layered elements per view", density: "dense" },
      { id: "archival-repertory", label: "Archival repertory print", note: "the poster no longer bleeds off the edge: it sits as a centered, matted one-sheet inside a print margin (bordered repertory frame) rather than full-bleed to the viewport edges", navModel: "centered" },
    ],
  },
  "parallax-diorama": {
    radius: { sm: 8, md: 16, lg: 28 }, columns: 12, gutter: 20, maxWidth: 1200,
    navModel: "none", paneTopology: "canvas", density: "airy",
    sectionOrder: ["glass-frame", "backdrop-plane", "inhabitant-stage", "foreground-veil", "specimen-label"],
    ctaPlacement: "a soft docent-whisper prompt resting low on the mid-stage plane, styled as a rounded specimen label rather than a button bar; never a hard sales CTA",
    signatureLayout: "three or more depth planes (painted back-wall, mid-stage inhabitants, foreground silhouette) composited back-to-front inside a glass-vignette frame and parallaxing at different rates on scroll and pointer, with a single caustic cinemagraph washing across the whole stack; a bounded diorama box you peer into, never an edge-to-edge flat page",
    variants: [
      { id: "abyss-void", label: "Abyssal void", note: "canonical deep-void diorama: a single slow inhabitant drifting alone across widely-spaced planes with maximum negative space, full-bleed layered canvas washed by one caustic cinemagraph" },
      { id: "terrarium-tank", label: "Terrarium tank", note: "planes compressed into a shallow, foliage-packed box with a condensation veil as the frontmost layer; many small inhabitants filling the frame instead of one, so the scene reads close-up and crowded", density: "dense" },
      { id: "museum-case", label: "Museum case", note: "parallax stilled into a scrolling column of framed specimen cases, each a static painted tableau with an always-on nameplate; drift reduced to dust-motes rather than continuous plane motion", paneTopology: "single-column" },
      { id: "toy-shoebox", label: "Toy shoebox", note: "the full-bleed void becomes a bounded, centered geometric shoebox peered into from a fixed angle; organic drifting silhouettes replaced by isometric geometric creatures and architecture", navModel: "centered" },
    ],
  },
  "greenhouse-triptych": {
    radius: { sm: 6, md: 16, lg: 32 }, columns: 12, gutter: 28, maxWidth: 1120,
    navModel: "topbar", paneTopology: "triptych", density: "balanced",
    sectionOrder: ["arch-hero", "feature-triptych", "specimen-card-grid", "scroll-vine-story", "cta-heliostat"],
    ctaPlacement: "centered beneath the arch hero within the dominant central bay, as a heliostat glass button that tilts toward the cursor",
    signatureLayout: "three vertical bays — a dominant central light flanked by two narrower side lights — divided by thick brass lead-line seams instead of plain rules, with the hero sealed inside a Mucha arch and foliage free to overgrow across the panel seams",
    variants: [
      { id: "cathedral-triptych", label: "Cathedral triptych", note: "canonical symmetrical triptych: one dominant central bay flanked by two equal narrower lights, seamed by heavy brass lead-lines, hero sealed under a Mucha arch" },
      { id: "ghibli-pastoral", label: "Ghibli pastoral scroll", note: "the three bays relax into a single airy central nave with wide-open sky margins; flanking lights become quiet framing not content, and chrome recedes to full-bleed — a long pastoral scroll", navModel: "none", paneTopology: "single-column", density: "airy" },
      { id: "workshop-almanac", label: "Workshop almanac catalog", note: "the bays dissolve into a dense modular grid of seed-packet specimen cards with brass-riveted corners — a gardener's catalog index rather than a hero triptych", paneTopology: "modular-grid", density: "dense" },
      { id: "verdigris-industrial", label: "Verdigris reclaimed bays", note: "the symmetric triptych hardens into two asymmetric reclaimed bays split by one heavy structural seam, with denser packing and harder shadow edges", paneTopology: "split", density: "dense" },
    ],
  },
  "riveted-panel-gauge": {
    radius: { sm: 2, md: 6, lg: 12 }, columns: 12, gutter: 20, maxWidth: 1280,
    navModel: "topbar", paneTopology: "modular-grid", density: "dense",
    sectionOrder: ["nameplate-header", "gauge-cluster", "riveted-panel-grid", "gear-train-divider", "patent-detail-plate"],
    ctaPlacement: "a heavy brass toggle-lever seated in the nameplate header plate at top-right, thrown with a click beside the theme switch",
    signatureLayout: "every content block is a beveled panel with corner rivets, and the panels are wired to one another by copper conduits that route the eye between them; pressure-gauge readouts anchor the corners of the grid and whitespace is deliberately crowded out so the density itself reads as craftsmanship",
    variants: [
      { id: "riveted-panel-default", label: "Riveted panel gauge", note: "canonical machine face: inscriptional nameplate header, a cluster of stat gauges, then a dense grid of rivet-framed panels wired together by conduits" },
      { id: "patent-office-austere", label: "Patent-office austere", note: "the bolted panels dissolve into thin engraved rules; content flows as a single patent-document column with numbered Fig. callouts instead of a framed grid", paneTopology: "single-column", density: "balanced" },
      { id: "salon-opulent-register", label: "Salon opulent register", note: "a persistent cabinet rail lists volumes/drawers and selecting one opens a framed detail plate — the panel grid becomes a Nautilus-library master-detail register", navModel: "rail", paneTopology: "master-detail", density: "balanced" },
      { id: "aetheric-weird", label: "Aetheric weird", note: "panels break their grid and float as layered instruments on a free canvas; conduits bend at impossible angles and gauges sit off-scale — a layered scene rather than a bolted grid", paneTopology: "canvas" },
    ],
  },
  "titleblock-schematic": {
    radius: { sm: 0, md: 0, lg: 0 }, columns: 12, gutter: 24, maxWidth: 1280,
    navModel: "none", paneTopology: "canvas", density: "dense",
    sectionOrder: ["sheet-frame", "primary-figure", "callout-annotations", "detail-inset", "title-block"],
    ctaPlacement: "inside the bottom-right title block — the SHEET n-of-m pager cell, beside the REV letter, is the primary action",
    signatureLayout: "A full-bleed bordered sheet ruled with A1/B2 margin zone references, a central figure described in uniform hairline contour whose labels sit outside and point in via numbered leader bubbles, all anchored by a title block welded into the bottom-right corner that doubles as the SHEET n-of-m pager.",
    variants: [
      { id: "schematic-sheet", label: "Schematic sheet", note: "canonical cyanotype schematic: one central hairline figure with numbered callouts pointing in from outside, a DETAIL inset, and the bottom-right title-block pager" },
      { id: "patent-plate", label: "1910 patent plate", note: "replaces the single central figure with multiple numbered FIG. panels tiled as a plate, each self-contained with its own reference numerals", paneTopology: "modular-grid" },
      { id: "aerospace-vellum", label: "1958 aerospace vellum", note: "assembly drawing on the left, a full-height stacked title-block / revision-history / parts-list running the entire right margin", paneTopology: "split" },
      { id: "te-specsheet", label: "TE contemporary spec sheet", note: "contemporary spec long-scroll: stacked labeled spec sections read top-to-bottom under a thin top nav instead of one framed sheet", navModel: "topbar", paneTopology: "single-column", density: "balanced" },
    ],
  },
};

/** Positive modulo — wrap any (even negative) index into [0, n). */
const wrapVariant = (i: number, n: number): number => (n <= 0 ? 0 : ((Math.trunc(i) % n) + n) % n);

/**
 * Resolve a stance + variant index into the concrete LayoutStructure that rides on the DesignSystem.
 * variantIndex 0 → variants[0] (canonical), wraps modulo variants.length (like paletteVariant indexes
 * the palette family). The selected variant's overrides win over the stance base; whatever it omits
 * inherits. Pure + deterministic.
 */
export function resolveLayoutStructure(stance: LayoutStance, variantIndex = 0): LayoutStructure {
  const base = LAYOUT_BY_STANCE[stance];
  const v = base.variants.length ? base.variants[wrapVariant(variantIndex, base.variants.length)]! : undefined;
  return {
    stance,
    navModel: v?.navModel ?? base.navModel,
    paneTopology: v?.paneTopology ?? base.paneTopology,
    density: v?.density ?? base.density,
    sectionOrder: base.sectionOrder,
    ctaPlacement: base.ctaPlacement,
    signatureLayout: base.signatureLayout,
    ...(v ? { variantId: v.id } : {}),
  };
}

/** Shared spacing scale (px) — a 4-based rhythm, common across stances in v1. Keyed by SpaceTokens. */
export const SPACE_PX: Record<keyof SpaceTokens, number> = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 40,
  "2xl": 64,
};

/** Shared motion defaults — durations (ms) + standard/emphasized easings. Common in v1. */
export const MOTION_DEFAULT = {
  durationFast: 120,
  durationBase: 240,
  durationSlow: 480,
  easeStandard: [0.2, 0, 0, 1] as [number, number, number, number],
  easeEmphasized: [0.3, 0, 0.2, 1] as [number, number, number, number],
};

/** Illustration style defaults (line weight px, detail 1–10). cornerRadius is derived per-archetype
 *  from the layout's radius in resolve, so sharp archetypes get sharp illustrations. */
export const ILLUSTRATION_DEFAULT = {
  lineWeight: 2,
  detail: 5,
};
