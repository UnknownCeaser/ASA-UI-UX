export const PAGE_DOCUMENT_SCHEMA_VERSION = 3;
export const COMPONENT_DEFINITION_VERSION = 1;
export const ARCHETYPE_PROFILE_VERSION = 2;
export const COMPILER_VERSION = 1;
export const RENDERER_PREACT_VERSION = 1;
export const V7_ARTIFACT_VERSION = 4;
export const V7_PLACEMENTS = ["flow", "full-bleed", "inset", "offset-start", "offset-end"];
/**
 * The reading measure `inset` resolves to. Shared by the renderer's CSS and the compiler's legibility
 * rule so the two can never drift: the compiler refuses `inset` on display-bearing sections precisely
 * because this measure is narrower than display copy needs.
 */
export const V7_INSET_MEASURE_CH = 68;
//# sourceMappingURL=contracts.js.map