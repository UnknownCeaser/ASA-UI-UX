/**
 * ASA V5 — the DesignSystem: the central, load-bearing artifact.
 *
 * A vibe is NOT a page — it is a visual identity / design system. This type is that identity
 * made concrete: the propagating contract that every page and every bench-generated asset reads
 * from. Three layers, in resolution order (see resolve.ts):
 *
 *   1. brief   — prose (markdown). The art-direction "why": intent, mood, do/don't.
 *   2. tokens  — a typed token tree (this file). Concrete VALUES (palette, type, space, motion)
 *                resolved once on click-in. The machine contract that drives projection.
 *   3. assets  — bench-generated SOURCES (Sanji MoonXML, Scopper MotionSpec), not baked outputs.
 *
 * The token primitives below are deliberately typed by their DTCG kind so that a W3C Design
 * Tokens (DTCG) export is a clean, mechanical *projection* (see dtcg.ts) rather than a rewrite.
 * The bespoke type is the source of truth now; DTCG is a later view of it.
 */

import type { LayoutStance } from "../archetypes/types.js";

// ─── Token primitives (each carries its DTCG `kind` so projection is mechanical) ──────────────

export interface ColorToken {
  kind: "color";
  /** sRGB hex, e.g. "#1a1a1a" (lowercase, 6 or 8 digits). */
  hex: string;
  description?: string;
}

export interface DimensionToken {
  kind: "dimension";
  value: number;
  unit: "px" | "rem";
  description?: string;
}

export interface FontFamilyToken {
  kind: "fontFamily";
  /** Ordered fallback stack; first is the intended face. */
  family: string[];
  description?: string;
}

export interface FontWeightToken {
  kind: "fontWeight";
  /** Numeric 1–1000 (CSS font-weight range). */
  weight: number;
  description?: string;
}

export interface DurationToken {
  kind: "duration";
  value: number;
  unit: "ms" | "s";
  description?: string;
}

export interface CubicBezierToken {
  kind: "cubicBezier";
  /** [x1, y1, x2, y2], control points in [0,1] on x. */
  value: [number, number, number, number];
  description?: string;
}

export interface NumberToken {
  kind: "number";
  value: number;
  description?: string;
}

export type Token =
  | ColorToken
  | DimensionToken
  | FontFamilyToken
  | FontWeightToken
  | DurationToken
  | CubicBezierToken
  | NumberToken;

/** The set of DTCG kinds, for runtime discrimination of a token-tree leaf vs a group. */
export const TOKEN_KINDS = [
  "color",
  "dimension",
  "fontFamily",
  "fontWeight",
  "duration",
  "cubicBezier",
  "number",
] as const;

export type TokenKind = (typeof TOKEN_KINDS)[number];

// Compile-time guard: TOKEN_KINDS (runtime, drives isToken) and the Token union's kinds (compile,
// drives dtcgValue's switch) must stay in lockstep. Drift EITHER way turns a tuple slot into `never`,
// so `true` stops being assignable → a tsc error, instead of a silently-undefined DTCG $value.
const _kindsInSync: [
  [(typeof TOKEN_KINDS)[number]] extends [Token["kind"]] ? true : never,
  [Token["kind"]] extends [(typeof TOKEN_KINDS)[number]] ? true : never,
] = [true, true];
void _kindsInSync;

/** A node in the token tree: either a token leaf or a named group of nodes (recursive). */
export type TokenNode = Token | TokenGroup;
export interface TokenGroup {
  [name: string]: TokenNode;
}

// ─── The semantic token groups (the resolved tokens) ──────────────────────────────────────────

export interface ColorTokens {
  bg: ColorToken;
  fg: ColorToken;
  accent: ColorToken;
  muted: ColorToken;
  surface: ColorToken;
}

export interface TypeScaleTokens {
  xs: DimensionToken;
  sm: DimensionToken;
  base: DimensionToken;
  lg: DimensionToken;
  xl: DimensionToken;
  "2xl": DimensionToken;
  "3xl": DimensionToken;
  "4xl": DimensionToken;
}

export interface TypographyTokens {
  displayFamily: FontFamilyToken;
  bodyFamily: FontFamilyToken;
  monoFamily: FontFamilyToken;
  weightRegular: FontWeightToken;
  weightBold: FontWeightToken;
  scale: TypeScaleTokens;
}

export interface SpaceTokens {
  xs: DimensionToken;
  sm: DimensionToken;
  md: DimensionToken;
  lg: DimensionToken;
  xl: DimensionToken;
  "2xl": DimensionToken;
}

export interface RadiusTokens {
  sm: DimensionToken;
  md: DimensionToken;
  lg: DimensionToken;
}

export interface MotionTokens {
  durationFast: DurationToken;
  durationBase: DurationToken;
  durationSlow: DurationToken;
  easeStandard: CubicBezierToken;
  easeEmphasized: CubicBezierToken;
}

export interface GridTokens {
  columns: NumberToken;
  gutter: DimensionToken;
  maxWidth: DimensionToken;
}

/** Style direction for generated vector illustrations (Picasso) — what the palette + type can't say.
 *  DTCG-kinded so it projects mechanically like every other token group. */
export interface IllustrationStyleTokens {
  /** Stroke weight of illustration linework, px. */
  lineWeight: DimensionToken;
  /** Corner rounding of illustrated shapes, px. */
  cornerRadius: DimensionToken;
  /** Visual complexity, 1 (minimal/iconographic) – 10 (intricate). */
  detail: NumberToken;
}

/**
 * Page-scope post-effect (lens/filter) tuning — the numeric knobs behind the named SVG filters in
 * bench/lens.ts (grain/vignette/liquid-glass). Optional: an identity that ships no page effects
 * carries no filter group, so an effect-free vibe pays nothing. DTCG-kinded so it projects
 * mechanically like every other token group (→ `--asa-filter-*` CSS vars when present). W0+W1.
 */
export interface FilterTokens {
  /** Bloom / glass blur radius, px (feGaussianBlur stdDeviation). */
  blurRadius: DimensionToken;
  /** Grain fractal-noise base frequency (feTurbulence baseFrequency), unitless. */
  grainScale: NumberToken;
  /** Vignette edge-darkening strength, 0 (none) – 1 (opaque edges). */
  vignetteFalloff: NumberToken;
  /** Liquid-glass displacement base frequency (feTurbulence for feDisplacementMap), unitless. */
  displacementFrequency: NumberToken;
}

export interface DesignTokens {
  color: ColorTokens;
  typography: TypographyTokens;
  space: SpaceTokens;
  radius: RadiusTokens;
  motion: MotionTokens;
  grid: GridTokens;
  illustration: IllustrationStyleTokens;
  /** Opt-in page-effect tuning (W0+W1); absent on identities with no page filters. */
  filter?: FilterTokens;
}

// ─── Bench-generated asset SOURCES (filled in later slices; typed slots now) ──────────────────

/** A bench-generated asset, stored as editable SOURCE (regenerable, re-themeable), not a baked
 *  output. v1 keeps `source` opaque (the MoonXML/MotionXML string); later slices type it. */
export interface AssetSource {
  tool: "sanji" | "picasso" | "scopper" | "ascii";
  /** The editable source the bench engine authored (e.g. MoonXML for a Sanji logo). */
  source: string;
  /** Names of design tokens this asset consumed — so a token edit knows what to re-project. */
  tokensConsumed?: string[];
}

export interface DesignSystemAssets {
  logo?: AssetSource;
  hero?: AssetSource;
  illustrations?: AssetSource[];
}

// ─── The DesignSystem itself ──────────────────────────────────────────────────────────────────

export interface DesignSystemMeta {
  /** Stable id for this identity (the vibe). */
  id: string;
  name: string;
  /** Which archetype this resolved from. */
  archetypeId: string;
  /** The user's originating prompt, if any. */
  prompt?: string;
  /** Schema version for migration. */
  version: 1;
}

/**
 * V6 — the identity's copy VOICE, a sibling to the visual tokens. Visual-only identities read as generic
 * even when the palette is bespoke; a tone + a small preferred/avoided vocabulary keeps the words on-brand.
 * Optional + additive (absent on every legacy system → today's behavior).
 */
export interface DesignVoice {
  /** One-line tone descriptor, e.g. "confident, warm, precise — never hypey". */
  tone?: string;
  /** Words / phrases the brand leans on. */
  vocabulary?: string[];
  /** Words / phrases the brand avoids. */
  avoid?: string[];
}

/**
 * The RESOLVED layout grammar — layout's answer to `voice` (prose + enums, NOT CSS-var tokens).
 *
 * Color resolves to a palette family, type to sibling faces; layout used to resolve to only four
 * scalars (grid columns/gutter/maxWidth/radius) + a bare stance NAME the generator free-associated
 * from. This is the structural intent made explicit and per-identity: which nav model, how the panes
 * arrange, the section order, where the primary action lives, and the ONE signature layout move — so
 * the page-builder gets real guidance and deterministic render paths can read structure directly.
 * It lives as a DesignSystem sibling (like `voice`/`antiPatterns`) because prose enums (`navModel:
 * "rail"`) are not DTCG-kinded leaves and so cannot live under `tokens`.
 */
export type NavModel = "rail" | "topbar" | "spine" | "centered" | "none";
export type PaneTopology =
  | "single-column"
  | "split"
  | "triptych"
  | "master-detail"
  | "modular-grid"
  | "canvas";
export type Density = "airy" | "balanced" | "dense";

export interface LayoutStructure {
  /** The stance this resolved from (records provenance; consumers may branch on it). */
  stance: LayoutStance;
  navModel: NavModel;
  paneTopology: PaneTopology;
  density: Density;
  /** Canonical zone/section sequence — the page-builder reads this as the layout's spine. */
  sectionOrder: string[];
  /** Where the primary action lives (e.g. "hero, above the fold" / "sticky footer save bar"). */
  ctaPlacement: string;
  /** The ONE per-stance layout move (replaces the generic "invent a signature primitive" line). */
  signatureLayout: string;
  /** The seed/author-selected variant id within the stance's `variants`, if any (else canonical). */
  variantId?: string;
}

export interface DesignSystem {
  meta: DesignSystemMeta;
  /** Art-direction brief — markdown prose, the "why". */
  brief: string;
  /** The concrete typed token tree (the machine contract). */
  tokens: DesignTokens;
  /** Bench-generated asset sources (empty until later slices wire Sanji/Scopper). */
  assets: DesignSystemAssets;
  /** V6 — the identity's copy voice (tone / vocabulary). Optional; absent on legacy systems. */
  voice?: DesignVoice;
  /** V6 — explicit "never do this" rules for this identity (anti-patterns). Optional; absent on legacy. */
  antiPatterns?: string[];
  /** V6 — the resolved layout grammar (nav model / pane topology / section order / signature move).
   *  Optional + additive; absent on legacy systems → today's behavior. */
  layout?: LayoutStructure;
}
