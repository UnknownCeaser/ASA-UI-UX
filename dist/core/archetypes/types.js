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
];
/** Runtime vocabulary of Primitive — see ARCHETYPE_PERMISSIONS for the validation rationale. */
export const PRIMITIVES = [
    "pretext",
    "remotion",
    "threejs",
    "canvas",
    "svg-filter",
    "css-only",
];
/** Runtime vocabulary of BenchAsset — see ARCHETYPE_PERMISSIONS for the validation rationale. */
export const BENCH_ASSETS = [
    "cinemagraph",
    "rig",
    "mirror-hero",
    "lens",
    "screen-fx",
];
//# sourceMappingURL=types.js.map