/**
 * ASA V5 — deterministic, archetype-RESPECTING perturbation of a resolved DesignSystem.
 *
 * Variant.com's core act is breadth: many distinct takes on one direction. ASA's resolver is
 * purely deterministic (one archetype → one DesignSystem), so divergence WITHIN an archetype
 * comes from seeding this perturbation, not from re-prompting an LLM.
 *
 * Contract:
 *   - seed 0 (or undefined) is the IDENTITY — returns the base tokens unchanged, byte-for-byte.
 *     (So every existing caller / test that resolves without a seed is unaffected.)
 *   - seed k (k ≥ 1) is reproducible: same (tokens, k) → same perturbed tokens.
 *   - the perturbation stays WITHIN the archetype family: canvas identity (dark-vs-light) is
 *     preserved (bg/fg barely move), the accent + secondary colors move most, sharp archetypes
 *     stay sharp (radius 0 stays 0), and structural choices (grid columns, maxWidth) are fixed.
 *
 * What varies: palette (HSL nudges, accent widest), layout density (radius / gutter / space),
 * type drama (display-scale steps + weights), illustration detail. Families are NOT swapped here
 * (that needs a curated sibling vocabulary — a later, Adele-seeded refinement).
 */

import type {
  ColorToken,
  DimensionToken,
  FontFamilyToken,
  FontWeightToken,
  NumberToken,
  DurationToken,
  DesignTokens,
  TypeScaleTokens,
} from "./types.js";

// ─── Seeded PRNG (mulberry32) — pure, no Math.random ────────────────────────────────────────────

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
/** signed nudge in [-amp, amp] from a [0,1) draw */
const signed = (r: number, amp: number): number => (r * 2 - 1) * amp;
const round = (x: number, dp = 0): number => {
  const f = 10 ** dp;
  return Math.round(x * f) / f;
};

// ─── Colour space (hex ⇄ HSL) ───────────────────────────────────────────────────────────────────

interface Hsl {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

function hexToHsl(hex: string): Hsl | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const int = parseInt(m[1]!, 16);
  const r = ((int >> 16) & 0xff) / 255;
  const g = ((int >> 8) & 0xff) / 255;
  const b = (int & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s, l };
}

function hslToHex({ h, s, l }: Hsl): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  const to = (v: number): string =>
    clamp(Math.round((v + m) * 255), 0, 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

interface ColorAmp {
  h: number; // degrees
  s: number; // 0..1
  l: number; // 0..1
}

/** Nudge a colour in HSL, drawing h→s→l in a FIXED order so seeds stay reproducible. */
function nudgeColor(hex: string, rng: () => number, amp: ColorAmp): string {
  const hsl = hexToHsl(hex);
  // Draw all three regardless so the rng stream position is stable even on a parse miss.
  const dh = signed(rng(), amp.h);
  const ds = signed(rng(), amp.s);
  const dl = signed(rng(), amp.l);
  if (!hsl) return hex;
  return hslToHex({
    h: (hsl.h + dh + 360) % 360,
    s: clamp(hsl.s + ds, 0, 1),
    l: clamp(hsl.l + dl, 0, 1),
  });
}

// ─── Token reconstructors (preserve kind + optional description; exactOptionalPropertyTypes) ─────

const withHex = (t: ColorToken, hex: string): ColorToken =>
  t.description === undefined ? { kind: "color", hex } : { kind: "color", hex, description: t.description };
const withVal = (t: DimensionToken, value: number): DimensionToken =>
  t.description === undefined
    ? { kind: "dimension", value, unit: t.unit }
    : { kind: "dimension", value, unit: t.unit, description: t.description };
const withWeight = (t: FontWeightToken, weight: number): FontWeightToken => ({ kind: "fontWeight", weight });
const withFamily = (t: FontFamilyToken, family: string[]): FontFamilyToken =>
  t.description === undefined ? { kind: "fontFamily", family } : { kind: "fontFamily", family, description: t.description };
const withNum = (t: NumberToken, value: number): NumberToken => ({ kind: "number", value });
const withDur = (t: DurationToken, value: number): DurationToken => ({ kind: "duration", value, unit: t.unit });

// ─── The perturbation ────────────────────────────────────────────────────────────────────────

/** Per-token-group HSL amplitudes — bg/fg barely move (identity), accent moves widest. */
const COLOR_AMPS: Record<keyof DesignTokens["color"], ColorAmp> = {
  bg: { h: 4, s: 0.03, l: 0.025 },
  fg: { h: 4, s: 0.03, l: 0.025 },
  accent: { h: 22, s: 0.1, l: 0.08 },
  muted: { h: 12, s: 0.07, l: 0.07 },
  surface: { h: 8, s: 0.05, l: 0.06 },
};

export interface PerturbOptions {
  /** Google-Fonts-loadable sibling faces for the archetype's stance; one may replace the display
   *  face (the original stays as a fallback). Omit to leave typography faces untouched. */
  displaySiblings?: string[];
}

/**
 * Deterministically perturb resolved tokens for variant `seed`. seed 0 → identity (unchanged).
 * Pure: returns a fresh DesignTokens; the input is not mutated.
 */
export function perturbTokens(tokens: DesignTokens, seed: number, opts: PerturbOptions = {}): DesignTokens {
  if (!seed) return tokens; // seed 0 / undefined → the unperturbed base

  const rng = mulberry32(seed);

  // 1) Palette — drawn in a fixed key order.
  const color = {
    bg: withHex(tokens.color.bg, nudgeColor(tokens.color.bg.hex, rng, COLOR_AMPS.bg)),
    fg: withHex(tokens.color.fg, nudgeColor(tokens.color.fg.hex, rng, COLOR_AMPS.fg)),
    accent: withHex(tokens.color.accent, nudgeColor(tokens.color.accent.hex, rng, COLOR_AMPS.accent)),
    muted: withHex(tokens.color.muted, nudgeColor(tokens.color.muted.hex, rng, COLOR_AMPS.muted)),
    surface: withHex(tokens.color.surface, nudgeColor(tokens.color.surface.hex, rng, COLOR_AMPS.surface)),
  };

  // 2) Layout density — one factor per dimension so proportions hold; sharp (0) stays sharp.
  const radiusFactor = 1 + signed(rng(), 0.4); // 0.6 .. 1.4
  const gutterFactor = 1 + signed(rng(), 0.22); // 0.78 .. 1.22
  const spaceFactor = 1 + signed(rng(), 0.18); // 0.82 .. 1.18
  const scaleFactor = 1 + signed(rng(), 0.1); // 0.9 .. 1.10 (type drama)

  const nudgeRadius = (t: DimensionToken): DimensionToken =>
    withVal(t, t.value === 0 ? 0 : Math.max(1, round(t.value * radiusFactor)));

  const radius = {
    sm: nudgeRadius(tokens.radius.sm),
    md: nudgeRadius(tokens.radius.md),
    lg: nudgeRadius(tokens.radius.lg),
  };

  const space = {
    xs: tokens.space.xs, // keep the 4px rhythm baseline stable
    sm: withVal(tokens.space.sm, Math.max(2, round(tokens.space.sm.value * spaceFactor))),
    md: withVal(tokens.space.md, Math.max(4, round(tokens.space.md.value * spaceFactor))),
    lg: withVal(tokens.space.lg, Math.max(6, round(tokens.space.lg.value * spaceFactor))),
    xl: withVal(tokens.space.xl, Math.max(8, round(tokens.space.xl.value * spaceFactor))),
    "2xl": withVal(tokens.space["2xl"], Math.max(12, round(tokens.space["2xl"].value * spaceFactor))),
  };

  // 3) Type drama — nudge the upper scale steps (keep xs/sm/base readable), plus weights.
  const nudgeStep = (t: DimensionToken): DimensionToken => withVal(t, round(t.value * scaleFactor, 3));
  const scale: TypeScaleTokens = {
    xs: tokens.typography.scale.xs,
    sm: tokens.typography.scale.sm,
    base: tokens.typography.scale.base,
    lg: nudgeStep(tokens.typography.scale.lg),
    xl: nudgeStep(tokens.typography.scale.xl),
    "2xl": nudgeStep(tokens.typography.scale["2xl"]),
    "3xl": nudgeStep(tokens.typography.scale["3xl"]),
    "4xl": nudgeStep(tokens.typography.scale["4xl"]),
  };

  const boldDelta = [-100, 0, 100][Math.floor(rng() * 3)] ?? 0;
  const regDelta = [0, 100][Math.floor(rng() * 2)] ?? 0;
  const weightRegular = withWeight(
    tokens.typography.weightRegular,
    clamp(tokens.typography.weightRegular.weight + regDelta, 300, 500),
  );
  const weightBold = withWeight(
    tokens.typography.weightBold,
    clamp(tokens.typography.weightBold.weight + boldDelta, 600, 900),
  );

  // 4) Illustration — detail ±1, lineWeight ±1, cornerRadius tracks the radius factor.
  const detailDelta = [-1, 0, 1][Math.floor(rng() * 3)] ?? 0;
  const lineDelta = [-1, 0, 1][Math.floor(rng() * 3)] ?? 0;
  const illustration = {
    lineWeight: withVal(
      tokens.illustration.lineWeight,
      Math.max(1, tokens.illustration.lineWeight.value + lineDelta),
    ),
    cornerRadius:
      tokens.illustration.cornerRadius.value === 0
        ? tokens.illustration.cornerRadius
        : withVal(
            tokens.illustration.cornerRadius,
            Math.max(1, round(tokens.illustration.cornerRadius.value * radiusFactor)),
          ),
    detail: withNum(tokens.illustration.detail, clamp(tokens.illustration.detail.value + detailDelta, 1, 10)),
  };

  // 5) Motion energy — gentle duration scaling; easings (identity feel) left intact.
  const motionFactor = 1 + signed(rng(), 0.18);
  const motion = {
    ...tokens.motion,
    durationFast: withDur(tokens.motion.durationFast, Math.max(60, round(tokens.motion.durationFast.value * motionFactor))),
    durationBase: withDur(tokens.motion.durationBase, Math.max(120, round(tokens.motion.durationBase.value * motionFactor))),
    durationSlow: withDur(tokens.motion.durationSlow, Math.max(240, round(tokens.motion.durationSlow.value * motionFactor))),
  };

  // 6) Display face — swap to a sibling in the same voice (LAST draw, so the palette/density seeds
  //    above are unchanged from before this feature). Prepend so the original stays as a fallback.
  const siblings = opts.displaySiblings ?? [];
  const pick = siblings.length ? siblings[Math.floor(rng() * siblings.length)] : undefined;
  const baseDisplay = tokens.typography.displayFamily;
  const displayFamily =
    pick && pick !== baseDisplay.family[0] ? withFamily(baseDisplay, [pick, ...baseDisplay.family]) : baseDisplay;
  const typography = { ...tokens.typography, displayFamily, weightRegular, weightBold, scale };

  return {
    color,
    typography,
    space,
    radius,
    motion,
    grid: { ...tokens.grid, gutter: withVal(tokens.grid.gutter, Math.max(4, round(tokens.grid.gutter.value * gutterFactor))) },
    illustration,
  };
}
