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

import { isToken } from "./dtcg.js";
import type { Token, DesignSystem } from "./types.js";

/** Visit every token leaf with its canonical dot-path. Structural walk (mirrors dtcg.ts). */
export function forEachToken(ds: DesignSystem, cb: (path: string, token: Token) => void): void {
  const walk = (node: unknown, prefix: string): void => {
    if (isToken(node)) {
      cb(prefix, node);
      return;
    }
    if (node === null || typeof node !== "object" || Array.isArray(node)) return;
    for (const [key, child] of Object.entries(node)) walk(child, prefix ? `${prefix}.${key}` : key);
  };
  walk(ds.tokens, "");
}

/** Every token's canonical dot-path address, in tree order. */
export function tokenPaths(ds: DesignSystem): string[] {
  const out: string[] = [];
  forEachToken(ds, (path) => out.push(path));
  return out;
}

/** Resolve a token by its canonical dot-path (e.g. "color.accent"); undefined if absent. */
export function getToken(ds: DesignSystem, path: string): Token | undefined {
  let node: unknown = ds.tokens;
  for (const seg of path.split(".")) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[seg];
  }
  return isToken(node) ? node : undefined;
}

/** A token's CSS value string (the form an HTML page or a bench asset consumes). */
export function tokenToCss(token: Token): string {
  switch (token.kind) {
    case "color":
      return token.hex;
    case "dimension":
      return `${token.value}${token.unit}`;
    case "duration":
      return `${token.value}${token.unit}`;
    case "fontFamily":
      return token.family.map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(", ");
    case "fontWeight":
      return String(token.weight);
    case "cubicBezier":
      return `cubic-bezier(${token.value.join(", ")})`;
    case "number":
      return String(token.value);
  }
}

/** Flat { "color.accent": "#e8552d", "space.md": "16px", … } keyed by canonical token path —
 *  ASA's own load-bearing projection (vs DTCG, which targets Figma / Style Dictionary). */
export function flattenToCss(ds: DesignSystem): Record<string, string> {
  const out: Record<string, string> = {};
  forEachToken(ds, (path, token) => {
    out[path] = tokenToCss(token);
  });
  return out;
}

export interface CssVarsOptions {
  /** Variable-name prefix (default "--asa"). */
  prefix?: string;
  /** If set, wrap the declarations in `<selector> { … }` (e.g. ":root"). */
  selector?: string;
}

/** CSS custom-property block — `--asa-color-accent: #e8552d;` per token — so a page and every
 *  bench-generated asset reference the SAME identity by variable. */
export function toCssVars(ds: DesignSystem, opts: CssVarsOptions = {}): string {
  const prefix = opts.prefix ?? "--asa";
  const decls = tokenPaths(ds).map((path) => {
    const token = getToken(ds, path)!; // path came from the tree → present
    return `  ${prefix}-${path.replace(/\./g, "-")}: ${tokenToCss(token)};`;
  });
  const body = decls.join("\n");
  return opts.selector ? `${opts.selector} {\n${body}\n}\n` : `${body}\n`;
}
