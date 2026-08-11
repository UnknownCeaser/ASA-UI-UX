/**
 * ASA V5 — token projections for ASA's OWN consumption (DTCG, in dtcg.ts, is the external-tool view).
 *
 * The canonical token ADDRESS is a dot-path: "color.accent", "space.md", "typography.scale.4xl".
 * That one scheme is the vocabulary three layers agree on:
 *   - AssetSource.tokensConsumed values ARE these paths (so a token edit knows what to re-project),
 *   - CSS custom-property names derive from them (--asa-color-accent),
 *   - getToken(ds, path) resolves one back to its Token.
 *
 * flattenToCss / toCssVars are the LOAD-BEARING projection for ASA's HTML output: ASA emits HTML,
 * and a page (or a bench-generated asset dropped into it) references the identity by CSS variable.
 */
import type { Token, DesignSystem } from "./types.js";
/** Visit every token leaf with its canonical dot-path. Structural walk (mirrors dtcg.ts). */
export declare function forEachToken(ds: DesignSystem, cb: (path: string, token: Token) => void): void;
/** Every token's canonical dot-path address, in tree order. */
export declare function tokenPaths(ds: DesignSystem): string[];
/** Resolve a token by its canonical dot-path (e.g. "color.accent"); undefined if absent. */
export declare function getToken(ds: DesignSystem, path: string): Token | undefined;
/** A token's CSS value string (the form an HTML page or a bench asset consumes). */
export declare function tokenToCss(token: Token): string;
/** Flat { "color.accent": "#e8552d", "space.md": "16px", … } keyed by canonical token path —
 *  ASA's own load-bearing projection (vs DTCG, which targets Figma / Style Dictionary). */
export declare function flattenToCss(ds: DesignSystem): Record<string, string>;
export interface CssVarsOptions {
    /** Variable-name prefix (default "--asa"). */
    prefix?: string;
    /** If set, wrap the declarations in `<selector> { … }` (e.g. ":root"). */
    selector?: string;
}
/** CSS custom-property block — `--asa-color-accent: #e8552d;` per token — so a page and every
 *  bench-generated asset reference the SAME identity by variable. */
export declare function toCssVars(ds: DesignSystem, opts?: CssVarsOptions): string;
//# sourceMappingURL=project.d.ts.map