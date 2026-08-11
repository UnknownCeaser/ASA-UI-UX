/**
 * ASA V5 — templated HERO MOTIF (a design-as-code asset template).
 *
 * The bench's illustration agent (Picasso) draws bespoke SVG art via an LLM. Because generative art is
 * structured code, it can also be a TEMPLATE: a deterministic geometric composition seeded from the
 * design + drawn from the palette tokens. Zero LLM, scalable, on-identity — a code-native alternative to
 * a stock photo. The shape vocabulary echoes the identity's geometry (sharp archetypes → rectangles,
 * rounded → circles), so the motif reads as part of the same system.
 */
import type { DesignSystem } from "../../design-system/types.js";
/**
 * Render an inline SVG hero motif. `seed` makes it reproducible-but-varied per design. Fills the hero
 * container (preserveAspectRatio slice = cover). Sharp identities get rectangles, rounded get circles.
 */
export declare function renderHeroMotif(ds: DesignSystem, seed?: number): string;
//# sourceMappingURL=hero-motif.d.ts.map