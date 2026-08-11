/**
 * ASA V5 — templated LOGO MARK (a design-as-code asset template).
 *
 * The bench's logo agent (Sanji) produces an SVG wordmark via an LLM loop. Because a logo IS structured
 * code, it can also be a TEMPLATE: a parametric lockup drawn deterministically from the identity — a
 * monogram badge (accent-filled, rounded by the identity's own radius) + the wordmark in the display
 * face. Zero LLM. Colours reference the page's token variables, so it re-themes with the rest of the page.
 */
import type { DesignSystem } from "../../design-system/types.js";
/**
 * Render an inline logo lockup (monogram badge + wordmark). Self-contained inline styles so it looks
 * right in any layout header. `brandName` is untrusted → escaped.
 */
export declare function renderLogoMark(ds: DesignSystem, brandName: string): string;
//# sourceMappingURL=logo-mark.d.ts.map