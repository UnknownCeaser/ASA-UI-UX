/**
 * CSS Safari-compatibility pass (ASA V5).
 *
 * ASA's generated designs lean hard on modern CSS the agent AND the templates emit — above all
 * `color-mix(in oklab, …)` (22–65× per page: muted text, borders, surface tints, gradient stops).
 * `color-mix()` needs Safari 16.2+ (robust only from 16.4); on older Safari EVERY such declaration
 * is dropped, collapsing the colour system — while Chromium/Edge (always current) is unaffected.
 *
 * Fix: for every declaration whose value contains `color-mix()`, emit a STATIC fallback declaration
 * (the mix resolved to a concrete colour) IMMEDIATELY BEFORE the original. Modern browsers parse both
 * and keep the last one — so the live `color-mix()` + `var()` still drive the workbench re-theme —
 * while old Safari drops the unknown declaration and lands on the resolved hex. We also mirror
 * `backdrop-filter` to `-webkit-backdrop-filter`. Pure, deterministic, and a no-op when nothing matches.
 *
 * Scope is intentionally conservative: only `color-mix()` expressions whose colours fully resolve to
 * concrete values (hex / rgb(a) / named / a resolvable custom property) get a fallback; anything with an
 * unresolvable input is left exactly as-is (no worse than today).
 */
import type { DesignSystem } from "../design-system/types.js";
interface RGBA {
    r: number;
    g: number;
    b: number;
    a: number;
}
/** Parse a concrete colour token to RGBA, or null if it isn't one we can resolve. */
export declare function parseColor(input: string): RGBA | null;
/** Format RGBA as #rrggbb (opaque) or #rrggbbaa (translucent) — universally supported. */
export declare function formatColor(c: RGBA): string;
/**
 * Evaluate a single `color-mix(in <space>, c1 [p1%], c2 [p2%])` to a concrete colour string.
 * `resolve` maps a raw colour token (hex/named/`var(--x)`) to a concrete colour string or null.
 * Supports the oklab / oklch / srgb / lab spaces (all mixed in OKLab — a close, always-legible
 * approximation for a fallback; the live color-mix still governs modern browsers). Null if unresolvable.
 */
export declare function evaluateColorMix(expr: string, resolve: (raw: string) => string | null): string | null;
/**
 * Replace every resolvable `color-mix()` in a property value with its concrete colour.
 * Returns the rewritten value and whether ALL color-mix()es resolved (so a nested/gradient value
 * only becomes a fallback when it is fully concrete). Innermost-first so nested mixes resolve.
 */
export declare function resolveColorMixInValue(value: string, resolve: (raw: string) => string | null): {
    value: string;
    fullyResolved: boolean;
    changed: boolean;
};
/** Build a `var(--x)` resolver from a token→colour map, resolving one level of var() indirection. */
export declare function makeResolver(vars: Record<string, string>): (raw: string) => string | null;
/** Collect every `--name: <value>;` custom property defined anywhere in the HTML (for var resolution). */
export declare function collectCssVars(html: string): Record<string, string>;
/**
 * Add old-Safari fallbacks to a full generated HTML document: every `color-mix()` declaration in a
 * `<style>` block or an inline `style="…"` gets a resolved-hex sibling before it, and `backdrop-filter`
 * gets its `-webkit-` twin. `extraVars` (e.g. the DesignSystem palette) augments the vars scraped from
 * the HTML. Deterministic; returns the HTML unchanged when there is nothing to patch.
 */
export declare function addSafariCssFallbacks(html: string, extraVars?: Record<string, string>): string;
/** The palette custom-property → hex map from a DesignSystem, for resolving color-mix() fallbacks. */
export declare function paletteVars(ds: DesignSystem | undefined): Record<string, string>;
/** Intrinsic pixel size of a base64 raster, from its header only (dependency-free). Returns null for an
 *  unrecognized/short payload — the caller then just omits the width/height hint and lets CSS size the box.
 *  Covers the formats the bench asset tools emit (PNG / GIF / JPEG / WebP: VP8, VP8L, VP8X). */
export declare function rasterSize(dataUri: string): {
    w: number;
    h: number;
} | null;
/** Collapse byte-identical inlined rasters that appear more than once. When an agent reuses the same
 *  bench-asset placeholder in two spots, `inlineAssets` embeds the FULL base64 at each — one coffee
 *  landing page carried three illustrations twice over, doubling the file to 2.2MB and blanking the
 *  scaled gallery preview under memory pressure. We hoist each DUPLICATED payload into a single `:root`
 *  var and drive every use as a `background-image`, keeping the `<img>` element (alt/role/class) and
 *  no-JS rendering; a parsed intrinsic width/height keeps the box from collapsing onto the 1×1 src.
 *  Payloads that appear once are left untouched (no benefit, no risk); duplicate DOM ids are stripped. */
export declare function dedupeInlineImages(html: string): string;
/** Neutralize a whole-page SVG filter (`filter: url(#id)` on `html`/`body`, inline OR via a class those
 *  roots carry). WHY: WebKit/Safari renders a page-root element BLANK when a live SVG `feTurbulence`/
 *  `feDisplacementMap` filter is applied to it — a coffee page authored a `body.asa-fx-grain{filter:
 *  url(#asa-fx-grain)}` grain and Safari showed nothing while Chrome rendered fine (the composer is even
 *  taught to reach for `filter:url(#…)`, so this recurs). It ALSO breaks IntersectionObserver geometry on
 *  the same page, so scroll-reveal content never un-hides. We strip only the `url(#…)` term (any co-located
 *  blur/contrast survives), scoped to root-level selectors — section-scoped SVG filters are left intact.
 *  Deterministic; no-op when the page has no root SVG filter. The grain is decorative; correctness wins. */
export declare function neutralizeRootSvgFilters(html: string): string;
/** Finalize a generated design's HTML for delivery: (1) Safari CSS fallbacks (resolving vars from the
 *  palette), (2) the reveal failsafe so a hand-rolled scroll-reveal that errors can't ship a blank void,
 *  (3) V6 comment-mode section ids, (4) the V6 always-on anti-slop lint (findings ride along as an
 *  inspectable HTML comment), (5) dedup of byte-identical inlined rasters so a reused asset can't bloat
 *  the file (and blank the preview), and (6) neutralizing whole-page SVG filters that blank Safari. All
 *  passes are deterministic and no-op when nothing matches. */
export declare function finalizeDesignHtml(html: string, ds?: DesignSystem): string;
export {};
//# sourceMappingURL=css-compat.d.ts.map