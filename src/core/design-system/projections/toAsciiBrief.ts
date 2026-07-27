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

interface AsciiArchetypeBrief {
  effect: AsciiEffect;
  artSelector: AsciiArtSelector;
  artColor: AsciiArtColor;
  retroPalette?: PaletteName;
  role: AsciiRole;
  cellShape?: AsciiCellShape;
  artSubject?: string;
  ground?: AsciiGround;
}

const DEFAULT_BRIEF: AsciiArchetypeBrief = {
  effect: "typewriter",
  artSelector: "luminance",
  artColor: "quantize",
  role: "hero",
};

/**
 * Per-archetype ASCII direction (all 17 covered; unknown → DEFAULT_BRIEF). Even textures
 * (dither/halftone/crosshatch) → BACKGROUND fields; line strategies (dog/edge/contour) → FOREGROUND
 * overlays or data backdrops; glitch is reserved for the corrupt/kinetic identities.
 */
const ASCII_BY_ARCHETYPE: Record<string, AsciiArchetypeBrief> = {
  "editorial-kinetic":      { effect: "typewriter", artSelector: "dither",    artColor: "quantize", role: "background" },
  "brutalist-maximalist":   { effect: "glitch",     artSelector: "crosshatch", artColor: "quantize", role: "hero" },
  "y2k-vaporwave":          { effect: "glitch",     artSelector: "halftone",  artColor: "palette",  retroPalette: "sunset",    role: "foreground", cellShape: "square" },
  "webgl-experience":       { effect: "glitch",     artSelector: "contour",   artColor: "gradient", role: "background" },
  "generative-procedural":  { effect: "glitch",     artSelector: "dither",    artColor: "gradient", role: "background" },
  "collage-motion":         { effect: "glitch",     artSelector: "dog",       artColor: "quantize", role: "foreground" },
  "terminal-interactive":   { effect: "typewriter", artSelector: "luminance", artColor: "quantize", role: "background" },
  "glitch-broken":          { effect: "glitch",     artSelector: "edge",      artColor: "quantize", role: "foreground" },
  "liquid-text":            { effect: "typewriter", artSelector: "contour",   artColor: "gradient", role: "hero" },
  "swiss-modernist":        { effect: "typewriter", artSelector: "dither",    artColor: "quantize", role: "background" },
  "neubrutalism-pop":       { effect: "typewriter", artSelector: "halftone",  artColor: "quantize", role: "hero" },
  "bauhaus-constructivist": { effect: "typewriter", artSelector: "edge",      artColor: "quantize", role: "background" },
  "art-deco-luxe":          { effect: "typewriter", artSelector: "crosshatch", artColor: "gradient", role: "foreground" },
  "cyberpunk-hud":          { effect: "glitch",     artSelector: "halftone",  artColor: "palette",  retroPalette: "cyberpunk", role: "background" },
  "soft-organic":           { effect: "typewriter", artSelector: "crosshatch", artColor: "gradient", role: "background" },
  "newsprint-broadsheet":   { effect: "typewriter", artSelector: "halftone",  artColor: "quantize", role: "background", cellShape: "circle" },
  "data-editorial":         { effect: "typewriter", artSelector: "contour",   artColor: "gradient", role: "background" },
  // Scenic / illustrative identities → 'source' colour + a SCENE subject: the ASCII IS a full-colour scene
  // (a fantasy vista, a cinematic frame, an underwater world), so it keeps the source image's real colours
  // (not the 3–5 vibe tokens) AND sources a scene photo (not the brand monogram). Palette-locked modes below
  // are for graphic/texture ASCII, which source on the brand name (a logo/monogram) as before.
  // artSubject skews BRIGHT / HIGH-KEY / SATURATED on purpose: a source-colour ASCII of a dark, moody photo
  // renders mostly black and reads as abstract texture, not a scene. Bright, colourful, high-contrast source
  // imagery is what makes the full-colour ASCII actually look like a vivid vista behind the page.
  // Ground stays DARK by default: a bright, saturated source scene POPS as glowing glyphs on the vibe's dark
  // bg. A light ground washes a bright scene out (light glyphs on off-white), so it's opt-in only (ground:
  // "light" via the tool) for the niche of a DARK/low-key scene read as ink-on-paper — never a bright vista.
  "fantasy-mythic":         { effect: "typewriter", artSelector: "luminance",  artColor: "source",   role: "hero",       artSubject: "bright vivid fantasy landscape, sunny colourful sky, lush green hills, golden castle, high saturation" },
  "living-poster":          { effect: "typewriter", artSelector: "luminance",  artColor: "source",   role: "background", artSubject: "bright vivid colourful landscape, sunlit, saturated, high contrast" },
  "diorama-aquarium":       { effect: "typewriter", artSelector: "luminance",  artColor: "source",   role: "background", artSubject: "bright vivid tropical coral reef, colourful fish, sunlit clear blue water" },
  "solarpunk":              { effect: "typewriter", artSelector: "luminance",  artColor: "source",   role: "background", artSubject: "bright sunny solarpunk city, vivid green plants, colourful flowers, clear blue sky, daylight" },
  "steampunk":              { effect: "typewriter", artSelector: "crosshatch", artColor: "palette",  retroPalette: "sepia", role: "background" },
  "technical-blueprint":    { effect: "typewriter", artSelector: "contour",   artColor: "palette",  retroPalette: "ice",   role: "background", cellShape: "line" },
};

export function toAsciiBrief(ds: DesignSystem): AsciiBrief {
  const text = (ds.meta.prompt?.trim() || ds.meta.name).slice(0, 48);
  const b = ASCII_BY_ARCHETYPE[ds.meta.archetypeId] ?? DEFAULT_BRIEF;
  return {
    text,
    effect: b.effect,
    artSelector: b.artSelector,
    artColor: b.artColor,
    ...(b.retroPalette ? { retroPalette: b.retroPalette } : {}),
    role: b.role,
    ...(b.cellShape ? { cellShape: b.cellShape } : {}),
    ...(b.artSubject ? { artSubject: b.artSubject } : {}),
    ...(b.ground ? { ground: b.ground } : {}),
    tokensConsumed: ["color.accent", "color.bg"],
  };
}
