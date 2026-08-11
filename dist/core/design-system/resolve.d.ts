/**
 * ASA V5 — the click-in RESOLVE step: an Archetype (categorical stances) → a concrete DesignSystem.
 *
 * This is the moment ASA commits an identity. The cheap N-vibe fan-out chooses a DIRECTION (an
 * archetype); selecting one resolves it into concrete tokens + a brief that every page and every
 * bench asset then reads from. Pure + deterministic: same archetype (+ prompt) → same DesignSystem.
 */
import type { Identity } from "../archetypes/types.js";
import type { DesignSystem } from "./types.js";
export interface ResolveOptions {
    /** Stable id for the resolved identity. Defaults to the archetype id. */
    id?: string;
    /** Human name. Defaults to the archetype name. */
    name?: string;
    /** The originating user prompt (recorded in meta + the brief). */
    prompt?: string;
    /**
     * Divergence seed for intra-archetype variation. 0/undefined → the canonical (unperturbed)
     * identity; k ≥ 1 → a reproducible variant that stays within the archetype's mood/stance family
     * (see perturbTokens). This is how the fan-out produces multiple distinct takes on one direction.
     */
    variantSeed?: number;
    /**
     * Which member of the mood's curated palette FAMILY to use as the base (before perturbation). The
     * mood resolves to a set of genuinely-distinct-but-on-mood schemes (COLOR_BY_MOOD); this indexes
     * into it, wrapping modulo the family size. 0/undefined → the canonical member (index 0), so the
     * default path is byte-identical to before families existed. This is how two takes on the SAME
     * archetype get different colour stories instead of the identical palette every time. Orthogonal
     * to variantSeed (which perturbs the chosen palette + type/layout density). Ignored when `palette`
     * is set (an explicit style seed replaces the family choice entirely).
     */
    paletteVariant?: number;
    /**
     * Style-seed palette override (Phase 6) — replaces the archetype's mood palette BEFORE perturbation,
     * so a whole batch can be seeded to a reference aesthetic while still diverging (type/layout/density)
     * around it. Partial: only the provided roles are overridden.
     */
    palette?: Partial<{
        bg: string;
        fg: string;
        accent: string;
        muted: string;
        surface: string;
    }>;
    /**
     * Which curated skeleton VARIANT of the stance's layout grammar to resolve (0 = canonical, wraps
     * modulo the stance's variants — like `paletteVariant` indexes the palette family). This is how two
     * takes on ONE archetype get different skeletons. Set by the fan-out index or an authored layout
     * pick; orthogonal to the token perturbation (grid columns/maxWidth stay frozen).
     */
    layoutVariant?: number;
}
/** Resolve an archetype into a concrete DesignSystem (the click-in step). */
export declare function resolveDesignSystem(identity: Identity, opts?: ResolveOptions): DesignSystem;
//# sourceMappingURL=resolve.d.ts.map