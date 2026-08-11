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
/**
 * A rule-breaking permission the archetype grants to the generator.
 * These are injected into the prompt's <archetype_permissions> block so the
 * LLM knows which conventional web-design "rules" it is allowed to violate
 * for this particular direction. They override the craft baseline.
 */
export type ArchetypePermission = "violate-wcag-contrast" | "violate-visual-hierarchy" | "violate-whitespace-discipline" | "violate-rectangular-text-flow" | "violate-css-only-layout" | "violate-grid-alignment" | "violate-single-accent-rule" | "violate-saturation-ceiling" | "violate-layout-stability" | "violate-motion-restraint" | "allow-js-dependency" | "allow-clashing-typography" | "allow-chromatic-aberration" | "allow-marquee-and-legacy-tags";
/** Runtime vocabulary of ArchetypePermission — the skill-file loader validates untrusted file input
 *  against this list (unknown values are dropped with a warning, never trusted into the typed
 *  pipeline). `satisfies` keeps it in lockstep with the union above at compile time. */
export declare const ARCHETYPE_PERMISSIONS: readonly ["violate-wcag-contrast", "violate-visual-hierarchy", "violate-whitespace-discipline", "violate-rectangular-text-flow", "violate-css-only-layout", "violate-grid-alignment", "violate-single-accent-rule", "violate-saturation-ceiling", "violate-layout-stability", "violate-motion-restraint", "allow-js-dependency", "allow-clashing-typography", "allow-chromatic-aberration", "allow-marquee-and-legacy-tags"];
/**
 * Third-party runtime libraries an archetype may depend on.
 * When an archetype declares a primitive, the vibe composer injects the
 * corresponding snippet template into the generated HTML (see
 * core/primitives/*.ts).
 */
export type Primitive = "pretext" | "remotion" | "threejs" | "canvas" | "svg-filter" | "css-only";
/** Runtime vocabulary of Primitive — see ARCHETYPE_PERMISSIONS for the validation rationale. */
export declare const PRIMITIVES: readonly ["pretext", "remotion", "threejs", "canvas", "svg-filter", "css-only"];
/**
 * A bench-generated asset an archetype's identity depends on. Unlike `Primitive`
 * (a JS library), these are ASSETS produced by the bench engines and inserted at
 * the <!--asa-asset:ID--> placeholder: a Scopper cinemagraph, a rigged
 * cursor-following character, a WebGL mirror-hero, an optical lens loupe, or a
 * cinematic screen-fx finish. When an archetype declares `requiredAssets`, the
 * prompt assembler emits a MUST directive so the composer calls the generator
 * for the hero instead of treating it as an optional, costly extra.
 */
export type BenchAsset = "cinemagraph" | "rig" | "mirror-hero" | "lens" | "screen-fx";
/** Runtime vocabulary of BenchAsset — see ARCHETYPE_PERMISSIONS for the validation rationale. */
export declare const BENCH_ASSETS: readonly ["cinemagraph", "rig", "mirror-hero", "lens", "screen-fx"];
/**
 * High-level color orientation — deliberately NOT a semantic palette.
 * v3's CSV palettes are product-type-optimized (e.g. "fintech indigo") and
 * drag output toward SaaS conventions. Archetype color moods are
 * unapologetically aesthetic.
 */
export type ColorMood = "monochrome-accent" | "clashing-maximal" | "y2k-chrome" | "void-plus-neon" | "earth-riso" | "phosphor-terminal" | "rgb-split" | "photo-led" | "swiss-signal" | "pop-primary" | "bauhaus-primary" | "noir-gold" | "neon-hud" | "pastel-aurora" | "newsprint" | "data-ink" | "arcane-ember" | "cine-teal-orange" | "abyssal-aqua" | "verdant-brass" | "brass-patina" | "blueprint-cyanotype";
export type TypographyStance = "serif-editorial" | "serif-or-display-heavy" | "clashing-pairings" | "chromatic-chrome" | "monospace-terminal" | "distressed-glitch" | "hand-torn" | "inside-the-scene" | "grotesk-swiss" | "grotesk-heavy" | "geometric-grotesk" | "deco-display" | "techno-mono" | "rounded-humanist" | "blackletter-news" | "fantasy-uncial" | "cinematic-condensed" | "botanical-nouveau" | "victorian-industrial" | "technical-mono-annotate";
export type LayoutStance = "broken-grid" | "editorial-scroll" | "centered-with-interactive-zones" | "full-bleed-3d" | "torn-layered-collage" | "packed-info-overload" | "scan-lines-chrome-frame" | "fractured" | "swiss-grid" | "hard-shadow-cards" | "diagonal-constructivist" | "symmetrical-ornament" | "hud-overlay" | "blob-organic" | "broadsheet-columns" | "dashboard-modular" | "mythic-tableau" | "letterboxed-hero" | "parallax-diorama" | "greenhouse-triptych" | "riveted-panel-gauge" | "titleblock-schematic";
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
/**
 * A fully-specified creative direction. One of nine hardcoded entries in
 * core/archetypes/index.ts. Selection narrows these to top-N per prompt.
 */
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
export interface Archetype extends Identity, ProductPlaybook {
}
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
//# sourceMappingURL=types.d.ts.map