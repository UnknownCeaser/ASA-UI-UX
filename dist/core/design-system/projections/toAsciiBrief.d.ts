/**
 * Projection: DesignSystem → ASCII brief (motion + image).
 *
 * ASCII is a native asset for terminal / glitch / data / cyberpunk identities — but also a superb
 * BACKGROUND field or FOREGROUND overlay for many others. This picks, per archetype: the MOTION text
 * + effect (typewriter vs glitch) that generate_ascii_motion uses, AND on-brand defaults for
 * generate_ascii_art — the glyph strategy, the colouring, an optional retro ramp, and the ROLE
 * (background / foreground / hero) the identity wants — so the art tool defaults on-thesis when the
 * agent omits them, exactly like every other projection. Records the colour tokens it paints with.
 */
import type { DesignSystem } from "../types.js";
import type { AsciiEffect } from "../../bench/ascii.js";
import type { AsciiArtSelector, AsciiArtColor, AsciiCellShape, PaletteName } from "../../bench/ascii-art.js";
/** Where ASCII sits on the page for this identity. */
export type AsciiRole = "background" | "foreground" | "hero";
/** The ground a source-colour ASCII vista sits on. 'light' renders the scene on a warm off-white so its
 *  SHADOW areas stay legible (ink-on-paper) instead of vanishing into a dark page; 'dark' keeps the vibe bg. */
export type AsciiGround = "dark" | "light";
export interface AsciiBrief {
    /** Motion text (defaults to the brand name). */
    text: string;
    /** Motion effect the archetype's energy reads as. */
    effect: AsciiEffect;
    /** IMAGE→ASCII glyph strategy default when the agent omits `style`. */
    artSelector: AsciiArtSelector;
    /** IMAGE→ASCII colouring default when the agent omits `color`. Scenic/illustrative identities default to
     *  'source' (keep the image's real colours); graphic/texture identities stay palette-locked (quantize/gradient). */
    artColor: AsciiArtColor;
    /** Default SUBJECT to source the ASCII from when the agent omits `subject`. Scenic identities name a SCENE
     *  ("epic fantasy landscape") so the art is a full-colour VISTA — not the brand monogram (which is what
     *  sourcing on the brand name falls back to). Undefined → source on the brand name (a logo/monogram ASCII). */
    artSubject?: string;
    /** Named retro ramp when artColor is 'palette'; undefined otherwise. */
    retroPalette?: PaletteName;
    /** Where ASCII is most on-thesis for this identity (full-bleed backdrop / over-photo overlay / figural hero). */
    role: AsciiRole;
    /** Default GEOMETRIC screen (halftone dots / line-screen / mosaic) for generate_ascii_art — a vector SVG
     *  instead of glyph text, when it's the identity's signature. Undefined → classic ASCII text. */
    cellShape?: AsciiCellShape;
    /** Ground for a source-colour vista: 'light' (bright daylight scenes read well on a warm off-white) or
     *  'dark'/undefined (the vibe bg — moody identities). So the ASCII vista is "not always black". */
    ground?: AsciiGround;
    tokensConsumed: string[];
}
export declare function toAsciiBrief(ds: DesignSystem): AsciiBrief;
//# sourceMappingURL=toAsciiBrief.d.ts.map