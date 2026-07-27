/**
 * Projection: DesignSystem → Picasso (svg-agent) illustration brief.
 *
 * Sibling of toSanjiBrief — same engine (svg-agent `generate`), but for a vector ILLUSTRATION of a
 * caller-supplied subject rather than a wordmark. Emits the system's palette (BY NAME, so the IR
 * stays deterministically recolorable) + type + the illustrationStyle tokens (line weight / corner /
 * detail) so the illustration adopts the brand's drawing style, and — NEW — a flat ↔ skeuomorphic
 * RENDER STYLE derived from the archetype so material-defined identities (chrome / clay / gild /
 * glass / 3D volume) render with real depth instead of a flat icon. Every gradient / highlight /
 * shadow that depth introduces still references a palette NAME, so the artwork stays recolorable.
 */

import type { DesignSystem } from "../types.js";

/** The token dot-paths this projection reads — recorded on the asset so a token edit knows to re-project. */
export const PICASSO_ILLUSTRATION_TOKENS = [
  "color.bg",
  "color.fg",
  "color.accent",
  "color.muted",
  "color.surface",
  "typography.displayFamily",
  "illustration.lineWeight",
  "illustration.cornerRadius",
  "illustration.detail",
] as const;

/**
 * Where the illustration sits on the flat ↔ skeuomorphic axis — the MATERIAL of the drawing, which
 * the palette + line tokens cannot say. Most identities are flat vector; a few are DEFINED by depth
 * and read as generic stock when drawn flat, so they opt into a material construction.
 */
export type PicassoRenderStyle =
  | "flat" //             pure flat vector fills (default)
  | "soft-dimensional" // claymorphism: inflated matte forms, soft inner/outer shadow
  | "glossy-chrome" //    Y2K aqua chrome: beveled bezels, specular streak, reflective gradient
  | "gilded-metallic" //  deco luxe / steampunk: brushed-metal gradient sheen, engraved highlights
  | "glass-refractive" // liquid / HUD glass: translucent panes, edge highlight, cast glow
  | "dimensional-3d" //   rendered volume: one directional light, form shading, cast shadow
  | "leaded-glass-gilt" //solarpunk: backlit stained-glass panels seamed with brass lead-lines
  | "technical-linework";//technical: hairline strokes only — dimensions, callouts, hatching, no fills

/** Archetype → render style. Absent → flat. Only the material-defined identities opt out of flat. */
const RENDER_STYLE_BY_ARCHETYPE: Record<string, PicassoRenderStyle> = {
  "y2k-vaporwave": "glossy-chrome",
  "soft-organic": "soft-dimensional",
  "art-deco-luxe": "gilded-metallic",
  "liquid-text": "glass-refractive",
  "cyberpunk-hud": "glass-refractive",
  "webgl-experience": "dimensional-3d",
  "fantasy-mythic": "dimensional-3d", // painted key-art reads as lit volume
  "diorama-aquarium": "glass-refractive", // a world seen behind glass
  solarpunk: "leaded-glass-gilt", // backlit stained glass seamed with brass
  steampunk: "gilded-metallic", // brushed brass + engraved highlights (reuses deco-luxe metal)
  "technical-blueprint": "technical-linework", // drawn, not filled — dimensions + callouts
};

/**
 * The construction directive per stop. Every gradient stop, highlight, and shadow names a PALETTE
 * COLOUR (bg/fg/accent/muted/surface) — never a new inlined hue — so the depth stays deterministically
 * recolorable: a palette edit recolours the material shading too.
 */
const RENDER_STYLE_DIRECTIVE: Record<PicassoRenderStyle, string> = {
  flat: "Flat vector shapes — solid fills only, no gradients or shadows. Clean, iconographic, scalable.",
  "soft-dimensional":
    "Soft skeuomorphic 'clay' rendering: inflated, rounded, matte forms. Give each shape a soft outer drop-shadow (occlusion) in `muted` plus a lighter ambient one, a faint top inner-highlight in `bg`, and a bottom inner-shadow in `muted`, so forms read as puffed and levitating. No harsh speculars; massive corner radii.",
  "glossy-chrome":
    "Glossy Y2K chrome rendering: beveled bezels with a bright specular highlight streak in `bg`, a reflective top-to-bottom gradient between `surface` and `accent`, and a crisp dark rim in `fg`. Aqua-button gloss — a plastic, high-shine, reflective surface.",
  "gilded-metallic":
    "Gilded metallic rendering: fill primary forms with a vertical metallic gradient sweeping `accent` → `surface` → `accent` (brushed-metal sheen); engrave hairline highlights in `bg` and etched shadow lines in `fg`. Luxe, polished, low-key reflective.",
  "glass-refractive":
    "Refractive glass rendering: build forms as translucent stacked panes — a frosted fill in `surface` at reduced opacity, a bright 1–2px edge-highlight in `bg`/`accent` along top-left rims, and a soft cast glow in `accent`. Layered, luminous, see-through.",
  "dimensional-3d":
    "Volumetric rendered forms: shade each shape with ONE consistent directional light — the lit face in `bg`/`accent`, core + terminator in `muted`, cast shadow in `fg` — so the illustration reads as a lit 3D object, not a flat icon. Smooth form gradients.",
  "leaded-glass-gilt":
    "Backlit stained-glass rendering: fill each region with a soft two-stop gradient from `surface` at the lit centre to `fg` at the shadowed edge (let `bg` read as the light glowing through the glass), and seam every contour, leaf-vein and panel edge with a crisp constant-weight `accent` brass lead-line. Sun-catch highlights are a paler wash of `accent`; recesses deepen toward `fg`; reserve `muted` for mid-tone botanical / terracotta fills. Luminous, ornate, Art-Nouveau.",
  "technical-linework":
    "Technical line-drawing — hairline STROKES only, NO fills, NO gradients, NO shadows: stroke the primary geometry in `fg` (~1.25px); annotate with `accent` dimension lines (thin strokes with small open arrowheads), leader callouts and centre-mark crosses; indicate any cut section with a uniform 45° `accent` / `fg` cross-hatch, never a solid fill. Underlay a faint `muted` construction grid; reserve `surface` for a thin title-block frame outline. Precise, constructed, blueprint-honest.",
};

export interface PicassoBrief {
  brief: string;
  /** Where the illustration landed on the flat ↔ skeuomorphic axis (from the archetype). */
  renderStyle: PicassoRenderStyle;
  tokensConsumed: string[];
}

/** First non-heading, non-empty line of the markdown brief — the one-line mood. */
function moodLine(md: string): string {
  return md
    .split("\n")
    .map((s) => s.trim())
    .find((s) => s.length > 0 && !s.startsWith("#")) ?? "";
}

/** Collapse to a single trimmed, length-capped line (the subject is untrusted text → no newlines). */
function sanitizeInline(s: string, max = 200): string {
  const collapsed = s.replace(/\s+/g, " ").trim();
  return collapsed.length > max ? `${collapsed.slice(0, max - 1)}…` : collapsed;
}

export function toPicassoBrief(ds: DesignSystem, subject: string, transparent = false): PicassoBrief {
  const c = ds.tokens.color;
  const il = ds.tokens.illustration;
  const palette = [
    `bg=${c.bg.hex}`,
    `fg=${c.fg.hex}`,
    `accent=${c.accent.hex}`,
    `muted=${c.muted.hex}`,
    `surface=${c.surface.hex}`,
  ].join(", ");

  const corner = il.cornerRadius.value <= 1 ? "sharp corners" : `rounded corners (~${il.cornerRadius.value}px)`;
  const detail =
    il.detail.value <= 3 ? "minimal, iconographic" : il.detail.value >= 7 ? "intricate, detailed" : "moderately detailed";
  const mood = moodLine(ds.brief);
  const renderStyle = RENDER_STYLE_BY_ARCHETYPE[ds.meta.archetypeId] ?? "flat";
  const isFlat = renderStyle === "flat";

  const brief = [
    `Design a vector illustration of: ${sanitizeInline(subject) || "an abstract brand motif"}.`,
    `Palette: ${palette}`,
    `Style: ${il.lineWeight.value}px line weight · ${corner} · ${detail}`,
    mood ? `Identity / mood: ${mood}` : "",
    `Rendering: ${RENDER_STYLE_DIRECTIVE[renderStyle]}`,
    isFlat
      ? `Use ONLY these palette colours, referenced BY NAME (not inlined hex). Coherent with the brand identity, and scalable.`
      : `Use ONLY these five palette colours — every fill / stroke AND every gradient stop / highlight / shadow referenced BY NAME (not inlined hex). Introduce NO new hues, so a palette edit recolours the whole illustration, material shading included.`,
    transparent
      ? `TRANSPARENT background — do NOT draw any background rectangle or fill; the artwork must read as a cut-out over any page colour.`
      : `Legible on the ${c.bg.hex} background.`,
  ]
    .filter(Boolean)
    .join("\n");

  return { brief, renderStyle, tokensConsumed: [...PICASSO_ILLUSTRATION_TOKENS] };
}
