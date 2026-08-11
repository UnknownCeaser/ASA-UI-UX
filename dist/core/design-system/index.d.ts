/**
 * ASA V5 — the DesignSystem: the central artifact a vibe resolves into. A markdown brief (the
 * "why") + a typed token tree (the machine contract) + bench-generated asset sources. Tokens are
 * typed by DTCG kind so a DTCG export (toDtcg) is a clean later projection, not a rewrite.
 */
export * from "./types.js";
export { resolveDesignSystem, type ResolveOptions } from "./resolve.js";
export { toDtcg, fromDtcg, isToken, type DtcgDocument, type DtcgToken, type DtcgGroup, type DtcgValue, type AsaDtcgExtension } from "./dtcg.js";
export { toDesignMd } from "./projections/toDesignMd.js";
export { forEachToken, tokenPaths, getToken, tokenToCss, flattenToCss, toCssVars, type CssVarsOptions, } from "./project.js";
export { validateDesignSystem, type ValidationResult } from "./validate.js";
export { COLOR_BY_MOOD, TYPE_BY_STANCE, LAYOUT_BY_STANCE, TYPE_SCALE_REM, SPACE_PX, MOTION_DEFAULT, } from "./tables.js";
//# sourceMappingURL=index.d.ts.map