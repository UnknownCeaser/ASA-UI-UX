/**
 * ASA v4 — Archetype Type System
 *
 * An Archetype is a hardcoded creative direction that ships with explicit
 * rule-breaking permissions, primitive dependencies, reference sites, and
 * signature techniques. The taxonomy replaces v3's dynamically-generated
 * diversity manifesto: instead of asking an LLM to invent contrasting
 * identities at runtime (which drifts toward safe, same-y output), we
 * curate nine genuinely distinct directions up front and let the LLM
 * pick the best fit per prompt.
 */

import type { DesignSystem } from "../design-system/types.js";
import type { PersistedVibeAsset } from "../../db/client.js";

// ─── Permission vocabulary ────────────────────────────────────────────────────

/**
 * A rule-breaking permission the archetype grants to the generator.
 * These are injected into the prompt's <archetype_permissions> block so the
 * LLM knows which conventional web-design "rules" it is allowed to violate
 * for this particular direction. They override the craft baseline.
 */
export type ArchetypePermission =
  | "violate-wcag-contrast"
  | "violate-visual-hierarchy"
  | "violate-whitespace-discipline"
  | "violate-rectangular-text-flow"
  | "violate-css-only-layout"
  | "violate-grid-alignment"
  | "violate-single-accent-rule"
  | "violate-saturation-ceiling"
  | "violate-layout-stability"
  | "violate-motion-restraint"
  | "allow-js-dependency"
  | "allow-clashing-typography"
  | "allow-chromatic-aberration"
  | "allow-marquee-and-legacy-tags";

/** Runtime vocabulary of ArchetypePermission — the skill-file loader validates untrusted file input
 *  against this list (unknown values are dropped with a warning, never trusted into the typed
 *  pipeline). `satisfies` keeps it in lockstep with the union above at compile time. */
export const ARCHETYPE_PERMISSIONS = [
  "violate-wcag-contrast",
  "violate-visual-hierarchy",
  "violate-whitespace-discipline",
  "violate-rectangular-text-flow",
  "violate-css-only-layout",
  "violate-grid-alignment",
  "violate-single-accent-rule",
  "violate-saturation-ceiling",
  "violate-layout-stability",
  "violate-motion-restraint",
  "allow-js-dependency",
  "allow-clashing-typography",
  "allow-chromatic-aberration",
  "allow-marquee-and-legacy-tags",
] as const satisfies readonly ArchetypePermission[];

// ─── Runtime primitive dependencies ───────────────────────────────────────────

/**
 * Third-party runtime libraries an archetype may depend on.
 * When an archetype declares a primitive, the vibe composer injects the
 * corresponding snippet template into the generated HTML (see
 * core/primitives/*.ts).
 */
export type Primitive =
  | "pretext"    // chenglou/pretext — text layout without DOM reflow
  | "remotion"   // remotion-dev/remotion — React compositions rendered to video
  | "threejs"    // three.js via CDN — full WebGL scenes
  | "canvas"     // vanilla <canvas> + shaders for generative work
  | "svg-filter" // SVG filters only (e.g. feDisplacementMap for glitch)
  | "css-only";  // no JS dependency — pure HTML/CSS effects

/** Runtime vocabulary of Primitive — see ARCHETYPE_PERMISSIONS for the validation rationale. */
export const PRIMITIVES = [
  "pretext",
  "remotion",
  "threejs",
  "canvas",
  "svg-filter",
  "css-only",
] as const satisfies readonly Primitive[];

// ─── Bench-generated asset dependencies ─────────────────────────────────────────

/**
 * A bench-generated asset an archetype's identity depends on. Unlike `Primitive`
 * (a JS library), these are ASSETS produced by the bench engines and inserted at
 * the <!--asa-asset:ID--> placeholder: a Scopper cinemagraph, a rigged
 * cursor-following character, a WebGL mirror-hero, an optical lens loupe, or a
 * cinematic screen-fx finish. When an archetype declares `requiredAssets`, the
 * prompt assembler emits a MUST directive so the composer calls the generator
 * for the hero instead of treating it as an optional, costly extra.
 */
export type BenchAsset =
  | "cinemagraph"   // Scopper motion hero (living photo / demo scene)
  | "rig"           // Scopper Tier-3 cursor-following bone-rigged character
  | "mirror-hero"   // WebGL kaleidoscope banner
  | "lens"          // interactive optical loupe
  | "screen-fx";    // cinematic canvas post-process finish

/** Runtime vocabulary of BenchAsset — see ARCHETYPE_PERMISSIONS for the validation rationale. */
export const BENCH_ASSETS = [
  "cinemagraph",
  "rig",
  "mirror-hero",
  "lens",
  "screen-fx",
] as const satisfies readonly BenchAsset[];

// ─── Visual stance enums ──────────────────────────────────────────────────────

/**
 * High-level color orientation — deliberately NOT a semantic palette.
 * v3's CSV palettes are product-type-optimized (e.g. "fintech indigo") and
 * drag output toward SaaS conventions. Archetype color moods are
 * unapologetically aesthetic.
 */
export type ColorMood =
  | "monochrome-accent"   // one bold hue against B&W
  | "clashing-maximal"    // intentionally discordant
  | "y2k-chrome"          // beveled silver + lime/pink
  | "void-plus-neon"      // black + single saturated pop
  | "earth-riso"          // risograph / editorial print
  | "phosphor-terminal"   // CRT green on black
  | "rgb-split"           // red/cyan chromatic offset
  | "photo-led"           // desaturated photography + led accents
  | "swiss-signal"        // white/black + a single Swiss red
  | "pop-primary"         // flat bright pop colors + hard black (neubrutalism)
  | "bauhaus-primary"     // red/blue/yellow primaries on warm white
  | "noir-gold"           // black + gold + cream (deco luxe)
  | "neon-hud"            // near-black + magenta/cyan neon (cyberpunk)
  | "pastel-aurora"       // soft pastel aurora gradients
  | "newsprint"           // paper white, ink black, stamp red
  | "data-ink"            // off-white + ink + one data accent
  | "arcane-ember"        // dark arcane fantasy + ember-gold accent
  | "cine-teal-orange"    // cinematic teal shadows + warm highlight grade
  | "abyssal-aqua"        // deep-water dark + bioluminescent aqua accent
  | "verdant-brass"       // solarpunk: warm parchment/pine + brass-gold + terracotta
  | "brass-patina"        // steampunk: oxidized-iron ground + polished brass + verdigris
  | "blueprint-cyanotype";// technical: Prussian-blue ground + white/cyan draughting ink

export type TypographyStance =
  | "serif-editorial"           // massive serif, Didone, display cuts
  | "serif-or-display-heavy"    // text-as-hero
  | "clashing-pairings"         // intentionally mismatched families
  | "chromatic-chrome"          // bevel / emboss / gradient fills
  | "monospace-terminal"        // single mono face, no mercy
  | "distressed-glitch"         // noise, displacement, variable fonts mid-word
  | "hand-torn"                 // handwritten / torn cutout
  | "inside-the-scene"          // typography lives inside a 3D/WebGL world
  | "grotesk-swiss"             // neutral Helvetica/Akzidenz, tight + precise
  | "grotesk-heavy"             // chunky bold grotesk (neubrutalism)
  | "geometric-grotesk"         // Futura-like geometric sans
  | "deco-display"              // high-contrast geometric deco display
  | "techno-mono"               // wide techno display + mono (cyberpunk)
  | "rounded-humanist"          // soft rounded sans
  | "blackletter-news"          // blackletter masthead + serif body
  | "fantasy-uncial"            // engraved uncial / Trajan display + Garamond body
  | "cinematic-condensed"       // tall condensed display (Anton/Oswald) + mono credits
  | "botanical-nouveau"         // crafted optical-size serif (Fraunces) + humanist body
  | "victorian-industrial"      // engraved Roman caps (Cinzel) + letterpress serif body
  | "technical-mono-annotate";  // condensed technical display + mono callouts (IBM Plex)

export type LayoutStance =
  | "broken-grid"                // grid visible but intentionally broken
  | "editorial-scroll"           // long-form scroll, magazine rhythm
  | "centered-with-interactive-zones"
  | "full-bleed-3d"              // scene takes the viewport
  | "torn-layered-collage"       // z-index-heavy, rotated stacks
  | "packed-info-overload"       // brutalist density
  | "scan-lines-chrome-frame"    // y2k OS window
  | "fractured"                  // glitch offsets, broken alignment
  | "swiss-grid"                 // strict modular columns, mathematical
  | "hard-shadow-cards"          // thick borders + offset hard shadows
  | "diagonal-constructivist"    // diagonal axes, rotated blocks
  | "symmetrical-ornament"       // centered symmetry, ornamental frames
  | "hud-overlay"                // corner HUD frames + readouts
  | "blob-organic"               // organic blobs, generous radius
  | "broadsheet-columns"         // newspaper multi-column justified
  | "dashboard-modular"          // modular card / chart grid
  | "mythic-tableau"             // centered heraldic tableau, ornamental cartouche
  | "letterboxed-hero"           // full-bleed cinema letterbox, zero radius
  | "parallax-diorama"           // depth-layered planes, rounded naturalist cards
  | "greenhouse-triptych"        // symmetrical arched bays, organic ornamental margins
  | "riveted-panel-gauge"        // bolted instrument-panel cluster, gauge readouts
  | "titleblock-schematic";      // ruled title-block frame + coordinate grid

// ─── Reference metadata ───────────────────────────────────────────────────────

/**
 * A real-world site or demo that exemplifies the archetype.
 * Passed to the LLM in the prompt so it can ground its output in concrete
 * examples instead of hallucinating a vague "creative" direction.
 */
export interface ArchetypeReference {
  name: string;
  url: string;
  /** One-line description of what to study about this reference */
  note?: string;
}

// ─── The Archetype itself ─────────────────────────────────────────────────────

/**
 * A fully-specified creative direction. One of nine hardcoded entries in
 * core/archetypes/index.ts. Selection narrows these to top-N per prompt.
 */
// ─── The two orthogonal planes (V6) ───────────────────────────────────────────
//
// V5 fused an aesthetic IDENTITY and a product PLAYBOOK into one `Archetype`. V6 splits them so any
// product-type can render in any identity. `resolveDesignSystem` consumes ONLY an Identity; the composer's
// implied assets/primitives come from a `ProductPlaybook`. `Archetype` survives as the historical BUNDLE
// (Identity + a default Playbook) so the 23 curated directions + their callers migrate incrementally.

/** The AESTHETIC identity — the sole input the deterministic design-system layer (resolveDesignSystem) needs. */
export interface Identity {
  /** Machine id — stable, used in prompts, logs, and DB rows */
  id: string;
  /** Human-facing name shown in the vibe picker UI */
  name: string;
  /** One-sentence description — injected into <archetype_brief> block */
  description: string;
  /** Rule-breaking permissions the generator may exercise */
  permissions: ArchetypePermission[];
  /** Real sites/demos the LLM should emulate the *feeling* of */
  references: ArchetypeReference[];
  /** Concrete effects/moves the generator should attempt */
  techniques: string[];
  colorMood: ColorMood;
  typographyStance: TypographyStance;
  layoutStance: LayoutStance;
}

/** The PRODUCT PLAYBOOK — what you're making + the tech/assets/workflow it implies (the product axis). */
export interface ProductPlaybook {
  /** Machine id (an archetype's own default playbook reuses the archetype id). */
  id: string;
  /**
   * The product-type this playbook serves, from the llm-classifier taxonomy (Landing Page / Dashboard / …).
   * Optional: a playbook DERIVED from a legacy archetype carries no product tag (its shape came bundled with
   * the aesthetic); a first-class product playbook sets it so selection can pick it on the product axis.
   */
  productType?: string;
  /** Required or optional runtime primitives (first entry is primary) */
  primitives: Primitive[];
  /** If true, primitive is hard-required (e.g. WebGL Experience needs three.js) */
  primitiveRequired: boolean;
  /**
   * Bench-generated assets this playbook cannot ship without. When set, the prompt assembler emits a MUST
   * directive naming the hero generator (e.g. "the hero MUST be a <cinemagraph>; call generate_cinemagraph
   * FIRST") and drops the "slow — use sparingly" framing for that hero (the one-per-page cap stays).
   * Undefined (every existing archetype) → today's behavior, byte-identical.
   */
  requiredAssets?: BenchAsset[];
  /** Optional ordered workflow hints for the composer (e.g. the section order this product-type wants). */
  workflow?: string[];
}

/**
 * An Archetype is the historical BUNDLE: an Identity + a default ProductPlaybook. Retained as a compat shim
 * so the 23 curated consts stay valid and callers migrate to the two axes incrementally; V6 selection can
 * combine ANY Identity × ProductPlaybook.
 */
export interface Archetype extends Identity, ProductPlaybook {}

// ─── Selection output ─────────────────────────────────────────────────────────

/**
 * One scored archetype from the selection LLM call.
 * See core/archetypes/select.ts.
 */
export interface ArchetypeScore {
  archetypeId: string;
  /** 1–10 fit score for the user prompt */
  score: number;
  /** One-line justification shown as hover tooltip on vibe cards */
  reasoning: string;
}

// ─── Composition output ───────────────────────────────────────────────────────

/**
 * A single generated vibe — the output of vibe-composer.ts.
 * Replaces v3's VariantResult shape.
 */
export interface Vibe {
  id: string;
  archetypeId: string;
  /** Generated HTML, already written to disk at `filepath` */
  html: string;
  filepath: string;
  /** Which primitives were actually injected into the HTML */
  primitiveBundle: Primitive[];
  /** Short "why this fits" line lifted from the selection step */
  fitReasoning?: string;
  /** User's original prompt (stored for refinement context) */
  prompt: string;
  /** ASA V5 — the resolved, locked design system (identity tokens + bench-asset sources) this vibe
   *  composed against. The single source of truth propagated to sibling pages and every generated asset. */
  designSystem?: DesignSystem;
  /** ASA V5 (Phase 1/2) — the reprojectable bench-asset specs this vibe's composer actually used (e.g. its
   *  Picasso illustrations). Persisted to designs.assets so click-in can re-attach them to the committed
   *  system's manifest, where a token edit reprojects them. Absent → the vibe used no persistable assets. */
  assets?: PersistedVibeAsset[];
}

// ─── Refinement session ───────────────────────────────────────────────────────

/**
 * One turn in an AI-driven refinement conversation over a selected vibe.
 * See core/generation/refine.ts — each turn may produce a sequence of
 * OpenPencil MCP tool calls rather than a text diff.
 */
export interface RefinementTurn {
  turnIndex: number;
  userText: string;
  /** Names of MCP tools the refinement agent called, in order */
  toolCalls: string[];
  /** Human-readable summary of what the AI did ("moved hero to left") */
  summary: string;
  createdAt: Date;
}

export interface RefinementSession {
  sessionId: string;
  rootVibeId: string;
  /** OpenPencil doc reference — all turns mutate the same .pen document */
  docRef: string;
  turns: RefinementTurn[];
}
