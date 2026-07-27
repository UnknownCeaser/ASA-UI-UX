/**
 * ASA V5 — the click-in RESOLVE step: an Archetype (categorical stances) → a concrete DesignSystem.
 *
 * This is the moment ASA commits an identity. The cheap N-vibe fan-out chooses a DIRECTION (an
 * archetype); selecting one resolves it into concrete tokens + a brief that every page and every
 * bench asset then reads from. Pure + deterministic: same archetype (+ prompt) → same DesignSystem.
 */

import type { Identity } from "../archetypes/types.js";
import {
  COLOR_BY_MOOD,
  TYPE_BY_STANCE,
  TYPE_SCALE_REM,
  LAYOUT_BY_STANCE,
  SPACE_PX,
  MOTION_DEFAULT,
  ILLUSTRATION_DEFAULT,
  resolveLayoutStructure,
} from "./tables.js";
import { perturbTokens } from "./perturb.js";
import { displaySiblingsFor } from "./font-vocab.js";
import type {
  ColorToken,
  DimensionToken,
  FontFamilyToken,
  FontWeightToken,
  DurationToken,
  CubicBezierToken,
  NumberToken,
  DesignSystem,
  DesignTokens,
  TypeScaleTokens,
} from "./types.js";

// ─── Token constructors (omit `description` rather than set it undefined — exactOptionalProperty) ─

const color = (hex: string, description?: string): ColorToken =>
  description === undefined ? { kind: "color", hex } : { kind: "color", hex, description };
const dim = (value: number, unit: "px" | "rem", description?: string): DimensionToken =>
  description === undefined ? { kind: "dimension", value, unit } : { kind: "dimension", value, unit, description };
const fam = (family: string[], description?: string): FontFamilyToken =>
  description === undefined ? { kind: "fontFamily", family } : { kind: "fontFamily", family, description };
const wt = (weight: number): FontWeightToken => ({ kind: "fontWeight", weight });
const dur = (value: number, unit: "ms" | "s"): DurationToken => ({ kind: "duration", value, unit });
const bez = (value: [number, number, number, number]): CubicBezierToken => ({ kind: "cubicBezier", value });
const num = (value: number): NumberToken => ({ kind: "number", value });

export interface ResolveOptions {
  /** Stable id for the resolved identity. Defaults to the archetype id. */
  id?: string;
  /** Human name. Defaults to the archetype name. */
  name?: string;
  /** The originating user prompt (recorded in meta + the brief). */
  prompt?: string;
  /**
   * Divergence seed for intra-archetype variation. 0/undefined → the canonical (unperturbed)
   * identity; k ≥ 1 → a reproducible variant that stays within the archetype's mood/stance family
   * (see perturbTokens). This is how the fan-out produces multiple distinct takes on one direction.
   */
  variantSeed?: number;
  /**
   * Which member of the mood's curated palette FAMILY to use as the base (before perturbation). The
   * mood resolves to a set of genuinely-distinct-but-on-mood schemes (COLOR_BY_MOOD); this indexes
   * into it, wrapping modulo the family size. 0/undefined → the canonical member (index 0), so the
   * default path is byte-identical to before families existed. This is how two takes on the SAME
   * archetype get different colour stories instead of the identical palette every time. Orthogonal
   * to variantSeed (which perturbs the chosen palette + type/layout density). Ignored when `palette`
   * is set (an explicit style seed replaces the family choice entirely).
   */
  paletteVariant?: number;
  /**
   * Style-seed palette override (Phase 6) — replaces the archetype's mood palette BEFORE perturbation,
   * so a whole batch can be seeded to a reference aesthetic while still diverging (type/layout/density)
   * around it. Partial: only the provided roles are overridden.
   */
  palette?: Partial<{ bg: string; fg: string; accent: string; muted: string; surface: string }>;
  /**
   * Which curated skeleton VARIANT of the stance's layout grammar to resolve (0 = canonical, wraps
   * modulo the stance's variants — like `paletteVariant` indexes the palette family). This is how two
   * takes on ONE archetype get different skeletons. Set by the fan-out index or an authored layout
   * pick; orthogonal to the token perturbation (grid columns/maxWidth stay frozen).
   */
  layoutVariant?: number;
}

/** Positive modulo — wrap any (even negative) index into [0, n). */
const wrapIndex = (i: number, n: number): number => ((Math.trunc(i) % n) + n) % n;

/** Resolve an archetype into a concrete DesignSystem (the click-in step). */
export function resolveDesignSystem(identity: Identity, opts: ResolveOptions = {}): DesignSystem {
  // Pick a member of the mood's curated palette family (index 0 = canonical, wraps modulo size).
  const family = COLOR_BY_MOOD[identity.colorMood];
  const pal = family[wrapIndex(opts.paletteVariant ?? 0, family.length)]!;
  const type = TYPE_BY_STANCE[identity.typographyStance];
  const layout = LAYOUT_BY_STANCE[identity.layoutStance];

  const scale: TypeScaleTokens = {
    xs: dim(TYPE_SCALE_REM.xs, "rem"),
    sm: dim(TYPE_SCALE_REM.sm, "rem"),
    base: dim(TYPE_SCALE_REM.base, "rem"),
    lg: dim(TYPE_SCALE_REM.lg, "rem"),
    xl: dim(TYPE_SCALE_REM.xl, "rem"),
    "2xl": dim(TYPE_SCALE_REM["2xl"], "rem"),
    "3xl": dim(TYPE_SCALE_REM["3xl"], "rem"),
    "4xl": dim(TYPE_SCALE_REM["4xl"], "rem"),
  };

  const baseTokens: DesignTokens = {
    color: {
      bg: color(pal.bg, "Page background"),
      fg: color(pal.fg, "Primary text / foreground"),
      accent: color(pal.accent, "Primary accent"),
      muted: color(pal.muted, "Muted / secondary"),
      surface: color(pal.surface, "Raised surface"),
    },
    typography: {
      displayFamily: fam(type.display, "Display / headline face"),
      bodyFamily: fam(type.body, "Body copy face"),
      monoFamily: fam(type.mono ?? ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"], "Monospace face"),
      weightRegular: wt(type.weightRegular),
      weightBold: wt(type.weightBold),
      scale,
    },
    space: {
      xs: dim(SPACE_PX.xs, "px"),
      sm: dim(SPACE_PX.sm, "px"),
      md: dim(SPACE_PX.md, "px"),
      lg: dim(SPACE_PX.lg, "px"),
      xl: dim(SPACE_PX.xl, "px"),
      "2xl": dim(SPACE_PX["2xl"], "px"),
    },
    radius: {
      sm: dim(layout.radius.sm, "px"),
      md: dim(layout.radius.md, "px"),
      lg: dim(layout.radius.lg, "px"),
    },
    motion: {
      durationFast: dur(MOTION_DEFAULT.durationFast, "ms"),
      durationBase: dur(MOTION_DEFAULT.durationBase, "ms"),
      durationSlow: dur(MOTION_DEFAULT.durationSlow, "ms"),
      easeStandard: bez(MOTION_DEFAULT.easeStandard),
      easeEmphasized: bez(MOTION_DEFAULT.easeEmphasized),
    },
    grid: {
      columns: num(layout.columns),
      gutter: dim(layout.gutter, "px"),
      maxWidth: dim(layout.maxWidth, "px"),
    },
    illustration: {
      lineWeight: dim(ILLUSTRATION_DEFAULT.lineWeight, "px", "Illustration stroke weight"),
      cornerRadius: dim(layout.radius.md, "px", "Illustration corner rounding"),
      detail: num(ILLUSTRATION_DEFAULT.detail),
    },
  };

  // Intra-archetype divergence: seed 0/undefined leaves baseTokens untouched (identity). A non-zero
  // seed may also swap the display face to a sibling within the archetype's typographic voice.
  const tokens = perturbTokens(baseTokens, opts.variantSeed ?? 0, {
    displaySiblings: displaySiblingsFor(identity.typographyStance),
  });

  // Explicit palette (a user style-seed or an authored take): the provided roles are PINNED — applied
  // AFTER perturbation so they ship byte-exact (a pinned reference must actually appear in the page,
  // and the author's WCAG bg/fg gate must hold in what ships). The divergence still varies everything
  // else (type drama, spacing, radius, faces, and any color roles the palette didn't provide).
  if (opts.palette) {
    for (const k of ["bg", "fg", "accent", "muted", "surface"] as const) {
      const v = opts.palette[k];
      if (v) tokens.color[k] = { ...tokens.color[k], hex: v.toLowerCase() };
    }
  }

  return {
    meta: {
      id: opts.id ?? identity.id,
      name: opts.name ?? identity.name,
      archetypeId: identity.id,
      version: 1,
      ...(opts.prompt !== undefined ? { prompt: opts.prompt } : {}),
    },
    brief: buildBrief(identity, opts.prompt),
    tokens,
    assets: {},
    layout: resolveLayoutStructure(identity.layoutStance, opts.layoutVariant ?? 0),
  };
}

/** Collapse a string to a single trimmed, length-capped line so interpolated (esp. user-supplied)
 *  text can't inject markdown STRUCTURE — a heading/fence/list needs its own line, and there are
 *  none left after newlines collapse. The brief later feeds an asset-generation LLM, so the user
 *  prompt is untrusted text, not markdown source. */
function sanitizeInline(s: string, max = 280): string {
  const collapsed = s.replace(/\s+/g, " ").trim();
  return collapsed.length > max ? `${collapsed.slice(0, max - 1)}…` : collapsed;
}

/** The art-direction brief — markdown prose (the "why" layer). Drives on-thesis asset regeneration. */
function buildBrief(a: Identity, prompt?: string): string {
  const lines: string[] = [];
  lines.push(`# ${a.name}`);
  lines.push("");
  lines.push(sanitizeInline(a.description));
  lines.push("");
  if (prompt) {
    lines.push(`**Prompt:** ${sanitizeInline(prompt)}`);
    lines.push("");
  }
  lines.push(`**Mood:** ${a.colorMood} · **Type:** ${a.typographyStance} · **Layout:** ${a.layoutStance}`);
  lines.push("");
  if (a.techniques.length) {
    lines.push("## Direction");
    for (const t of a.techniques) lines.push(`- ${sanitizeInline(t)}`);
    lines.push("");
  }
  if (a.permissions.length) {
    lines.push("## Permissions (rules this identity may break)");
    for (const p of a.permissions) lines.push(`- ${sanitizeInline(p)}`);
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}
