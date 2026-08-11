/**
 * Component harvesting (micro layout — the leaves). Extract each component INSTANCE as a token-bound
 * subtree plus the css rules scoped to it, so it re-themes and drops into any page. Deduplicated across
 * harvests by a style signature → an accumulating design-system inventory. Dependency-free.
 */
import type { DesignSystem } from "../design-system/types.js";
import type { HarvestedComponent } from "./types.js";
interface CssNode {
    kind: "rule" | "at";
    prelude: string;
    body: string;
    raw: string;
}
/** Split a stylesheet into TOP-LEVEL nodes (rules + @media/@supports blocks), brace-depth aware. */
export declare function splitCssTopLevel(css: string): CssNode[];
/** The css rules from `css` that style a component of `tag` with `classes`. Keeps matching top-level
 *  rules and any @media block that contains a matching rule. */
export declare function scopeCss(css: string, tag: string, classes: string[]): string;
/**
 * Extract the component instances from a page as token-bound, css-scoped, deduplicated units.
 * `css` is the page stylesheet (token-bound already, from harvestTemplate). Pure + deterministic.
 */
export declare function extractComponents(html: string, css: string, ds: DesignSystem, opts?: {
    idOf: (sig: string) => string;
    sourceTemplateId?: string;
    sourceDesignId?: string;
}): HarvestedComponent[];
export {};
//# sourceMappingURL=components.d.ts.map