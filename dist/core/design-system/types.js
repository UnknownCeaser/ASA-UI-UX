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
/** The set of DTCG kinds, for runtime discrimination of a token-tree leaf vs a group. */
export const TOKEN_KINDS = [
    "color",
    "dimension",
    "fontFamily",
    "fontWeight",
    "duration",
    "cubicBezier",
    "number",
];
// Compile-time guard: TOKEN_KINDS (runtime, drives isToken) and the Token union's kinds (compile,
// drives dtcgValue's switch) must stay in lockstep. Drift EITHER way turns a tuple slot into `never`,
// so `true` stops being assignable → a tsc error, instead of a silently-undefined DTCG $value.
const _kindsInSync = [true, true];
void _kindsInSync;
//# sourceMappingURL=types.js.map