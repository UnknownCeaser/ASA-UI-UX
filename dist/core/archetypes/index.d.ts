/**
 * ASA — The Archetypes (creative-direction taxonomy)
 *
 * Hardcoded creative directions. Each is a complete brief: identity,
 * rule-breaking permissions, primitive dependencies, reference sites, and
 * signature techniques. The selection step (select.ts) scores ALL of them
 * against the user prompt and returns the top N for the vibe picker — so a
 * larger taxonomy means a better per-prompt fit, not more variants per batch.
 *
 * Each archetype's colorMood / typographyStance / layoutStance must have a
 * matching entry in the design-system tables (COLOR_BY_MOOD / TYPE_BY_STANCE /
 * LAYOUT_BY_STANCE) — the Record types enforce this at compile time, and
 * design-system.test.ts asserts every archetype resolves.
 */
import type { Archetype, Identity, ProductPlaybook } from "./types.js";
export declare const EDITORIAL_KINETIC: Archetype;
export declare const BRUTALIST_MAXIMALIST: Archetype;
export declare const Y2K_VAPORWAVE: Archetype;
export declare const WEBGL_EXPERIENCE: Archetype;
export declare const GENERATIVE_PROCEDURAL: Archetype;
export declare const COLLAGE_MOTION: Archetype;
export declare const TERMINAL_INTERACTIVE: Archetype;
export declare const GLITCH_BROKEN: Archetype;
export declare const LIQUID_TEXT: Archetype;
export declare const SWISS_MODERNIST: Archetype;
export declare const NEUBRUTALISM_POP: Archetype;
export declare const BAUHAUS_CONSTRUCTIVIST: Archetype;
export declare const ART_DECO_LUXE: Archetype;
export declare const CYBERPUNK_HUD: Archetype;
export declare const SOFT_ORGANIC: Archetype;
export declare const NEWSPRINT_BROADSHEET: Archetype;
export declare const DATA_EDITORIAL: Archetype;
export declare const FANTASY_MYTHIC: Archetype;
export declare const LIVING_POSTER: Archetype;
export declare const DIORAMA_AQUARIUM: Archetype;
export declare const SOLARPUNK: Archetype;
export declare const STEAMPUNK: Archetype;
export declare const TECHNICAL_BLUEPRINT: Archetype;
export declare const DIMENSIONAL_CHROME: Archetype;
export declare const ARCHETYPES: readonly Archetype[];
/** Lookup by stable id. Returns undefined for unknown ids — caller decides how to handle. */
export declare function getArchetype(id: string): Archetype | undefined;
/** All ids — useful for constructing the JSON-schema enum on the selection LLM call. */
export declare const ARCHETYPE_IDS: readonly string[];
/** The archetype's prose DOSSIER (the skill-file body) — the house-style essay the identity author
 *  riffs on. Undefined when no skill file provided one (the author falls back to the terse fields). */
export declare function getArchetypeBody(id: string): string | undefined;
/** Project an archetype bundle onto its aesthetic Identity (the sole input resolveDesignSystem consumes). */
export declare function identityOf(a: Archetype): Identity;
/** Project an archetype bundle onto its default ProductPlaybook (the implied tech / assets / workflow). */
export declare function playbookOf(a: Archetype): ProductPlaybook;
/**
 * First-class product playbooks keyed by the llm-classifier product-type (the "skill" axis). Sparse — only
 * product-types with a DISTINCTIVE section shape / tech need an entry; anything absent falls back to the
 * identity's own bundled playbook. These carry the product SHAPE (a workflow section order + a sensible
 * default primitive), NOT an aesthetic — the aesthetic always comes from the Identity. requiredAssets is
 * deliberately left to the identity (assets are an aesthetic-hero concern), so overlaying a playbook never
 * forces an unexpected paid asset.
 */
export declare const PLAYBOOK_BY_PRODUCT: Record<string, Pick<ProductPlaybook, "workflow" | "primitives">>;
/**
 * The ProductPlaybook a job should use: start from the archetype's own bundled playbook (byte-identical
 * default), and when a classified product-type has a first-class entry, overlay its workflow + primitive
 * (keeping the identity's requiredAssets). Pass no productType, or one with no registry entry, → the
 * bundled playbook unchanged.
 */
export declare function resolvePlaybook(archetype: Archetype, productType?: string): ProductPlaybook;
//# sourceMappingURL=index.d.ts.map