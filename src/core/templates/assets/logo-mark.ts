/**
 * ASA V5 — templated LOGO MARK (a design-as-code asset template).
 *
 * The bench's logo agent (Sanji) produces an SVG wordmark via an LLM loop. Because a logo IS structured
 * code, it can also be a TEMPLATE: a parametric lockup drawn deterministically from the identity — a
 * monogram badge (accent-filled, rounded by the identity's own radius) + the wordmark in the display
 * face. Zero LLM. Colours reference the page's token variables, so it re-themes with the rest of the page.
 */

import type { DesignSystem } from "../../design-system/types.js";
import { esc } from "../registry.js";

/**
 * Render an inline logo lockup (monogram badge + wordmark). Self-contained inline styles so it looks
 * right in any layout header. `brandName` is untrusted → escaped.
 */
export function renderLogoMark(ds: DesignSystem, brandName: string): string {
  const name = (brandName ?? "").trim() || ds.meta.name;
  const initial = esc((name[0] ?? "A").toUpperCase());
  // Badge corner echoes the identity's own radius (sharp archetypes get a sharp badge).
  const rx = Math.max(2, Math.round(ds.tokens.radius.md.value));
  return (
    `<span class="asa-logo" style="display:inline-flex;align-items:center;gap:.55em;` +
    `font-family:var(--asa-typography-displayFamily);font-weight:var(--asa-typography-weightBold);` +
    `font-size:var(--asa-typography-scale-lg);letter-spacing:-.01em;line-height:1">` +
    `<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" style="flex:none;overflow:visible">` +
    `<rect x="1" y="1" width="32" height="32" rx="${rx}" style="fill:var(--asa-color-accent)"/>` +
    `<text x="17" y="24" text-anchor="middle" ` +
    `style="fill:var(--asa-color-bg);font-family:var(--asa-typography-displayFamily);font-weight:800;font-size:19px">${initial}</text>` +
    `</svg><span>${esc(name)}</span></span>`
  );
}
