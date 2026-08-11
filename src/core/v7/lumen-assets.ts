/**
 * Identity-derived LumenShaders asset plans — the round-8 asset gap, closed at the dump.
 *
 * The failure predictor on the round-8 board was binary: a spine with Gallery/MediaSection and zero
 * registered assets ships hatch-placeholder filler, because authors rightly refuse to invent asset
 * ids and generate-then-bind is impossible under plan-then-replay. An LMN1 share code inverts the
 * problem: the code fully determines the picture, so assets can be MINTED before any pixel exists —
 * listed in the authoring context, bound by a blind plan, rendered only when evidence is built.
 *
 * Everything here is deterministic and identity-native: palette from the design system's own color
 * tokens, shader mode from the register's material language, seeds hashed from the cell id.
 */
import { createHash } from "node:crypto";
import type { AvailableAuthoringAsset } from "./authoring-session.js";
import { encodeLumenDesign, LUMEN_TUNING_DEFAULTS, type LumenDesign, type LumenMode } from "../assets/lumen-picture-service.js";

export interface LumenAssetPlan {
  asset: AvailableAuthoringAsset;
  code: string;
  width: number;
  height: number;
}

/**
 * Shader family by archetype material language. Complete over all 24 archetypes since the r13
 * human pass: the `?? "chrome"` fallback below stays as a new-archetype safety, but the
 * completeness test in asset-catalog.test.ts makes an unmapped archetype a failure — seven
 * families silently defaulted to chrome for five boards, which is one third of the "asset and
 * color reuse make it similar" sameness the human named on three of ten pages.
 */
export const ARCHETYPE_MODES: Readonly<Record<string, LumenMode>> = {
  "dimensional-chrome": "chrome",
  "liquid-text": "chrome",
  "soft-organic": "bloom",
  "diorama-aquarium": "bloom",
  "solarpunk": "bloom",
  "y2k-vaporwave": "aura",
  "webgl-experience": "aura",
  "cyberpunk-hud": "glyphs",
  "technical-blueprint": "glyphs",
  "terminal-interactive": "glyphs",
  "data-editorial": "glyphs",
  "newsprint-broadsheet": "halftone",
  "collage-motion": "halftone",
  "brutalist-maximalist": "halftone",
  "art-deco-luxe": "rays",
  "fantasy-mythic": "rays",
  "steampunk": "rays",
  "generative-procedural": "mosaic",
  "glitch-broken": "mosaic",
  "neubrutalism-pop": "mosaic",
  "bauhaus-constructivist": "reeded",
  "swiss-modernist": "reeded",
  "editorial-kinetic": "silk",
  "living-poster": "silk",
};

/**
 * Aesthetic neighbors for dealt alternates: a register's lead plate speaks its material, and the
 * two alternates offer adjacent materials in the SAME palette so an author refusing a weak plate
 * has somewhere to go. Impeccable v4's "direction by dice" lesson applied to assets — selection
 * pressure by construction, not floors after the fact. Every mode must appear as a key; the
 * completeness test pins it.
 */
export const MODE_NEIGHBORS: Readonly<Record<LumenMode, readonly [LumenMode, LumenMode]>> = {
  chrome: ["silk", "aura"],
  silk: ["aura", "bloom"],
  bloom: ["silk", "aura"],
  aura: ["bloom", "silk"],
  rays: ["reeded", "halftone"],
  halftone: ["mosaic", "reeded"],
  glyphs: ["mosaic", "halftone"],
  reeded: ["rays", "silk"],
  mosaic: ["halftone", "glyphs"],
};

/**
 * Per-register plate recipes — the agent-round-r2 finding was that one archetype mode recolors into
 * "the same abstract chrome swatch used batch-wide". A register's plates must carry the register's
 * OWN material, not the family's: mercury polishes, the foundry pours, the atrium is fluted glass,
 * the observatory is fog. Registers absent from this table keep the archetype mode untouched.
 */
interface RegisterPlateRecipe {
  mode?: LumenMode;
  tuning?: LumenDesign["tuning"];
  /** Rotates the four inks so sibling registers lead with different tokens of the same palette. */
  inkRotation?: number;
  /** Material language for descriptions and captions — what the plate shows, never where it came from. */
  material?: string;
}

const REGISTER_PLATE_RECIPES: Readonly<Record<string, RegisterPlateRecipe>> = {
  "mercury-atelier": {
    mode: "chrome",
    tuning: { gloss: 78, irid: 0.55, scale: 1.15, warp: 0.8, soft: 1.25 },
    material: "polished liquid mercury",
  },
  "chrome-foundry": {
    mode: "chrome",
    tuning: { exposure: 0.88, contrast: 1.3, light: 1.15, gloss: 35, lightAngle: 118, glow: 0.5, warp: 1.8, flow: 0.85, grain: 0.09 },
    inkRotation: 2,
    material: "molten poured metal",
  },
  "parallax-atrium": {
    mode: "reeded",
    tuning: { scale: 1.7, lines: 74, stretch: 0.5, light: 1.05, soft: 0.8 },
    material: "fluted atrium glass",
  },
  "fog-observatory": {
    mode: "silk",
    tuning: { soft: 1.6, contrast: 0.9, exposure: 0.95, flow: 0.55, glow: 0.45, sat: 0.85 },
    material: "layered fog banks",
  },
};

interface ColorTokenLike {
  hex: string;
}

export interface LumenAssetPalette {
  bg: ColorTokenLike;
  fg: ColorTokenLike;
  accent: ColorTokenLike;
  muted: ColorTokenLike;
  surface: ColorTokenLike;
}

function seedFor(key: string): number {
  return Number.parseInt(createHash("sha256").update(key).digest("hex").slice(0, 8), 16) % 10_000;
}

function srgbLuminance(hex: string): number {
  const channel = (offset: number): number => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Strand-form modes leave the background visible between elements; fill modes bury it in ink. */
export const STRAND_MODES: ReadonlySet<LumenMode> = new Set(["silk", "rays", "glyphs", "reeded"]);

/** One brightness vocabulary for both the planning heuristic and dump-time measurement. The top
 * tier exists because "strong scrim" has a ceiling: round r3's foundry plate measured .89 and read
 * 1.8:1 against its own copy even under strong — some plates simply cannot sit behind text. */
export function scrimAdviceForLuminance(estimate: number): string {
  if (estimate < 0.18) return "Reads predominantly dark; light copy stays legible over it with a light or medium scrim.";
  // Mid-tone asks for STRONG, measured rather than assumed: an r10 masthead followed this line's
  // previous "at least a medium" exactly and its eyebrow read at 2.1:1 against the plate's bright
  // passage. The advice is judged by the backdrop-contrast gate, so where the two disagree the advice
  // is the one that is wrong, and it should err toward the scrim that survives.
  if (estimate < 0.45) return "Reads mid-tone; copy set over it needs a strong scrim to stay legible.";
  if (estimate < 0.78) return "Reads bright overall; copy set over it needs a strong scrim to stay legible.";
  return "Reads very bright; copy over it fails contrast even under a strong scrim — bind it to a media slot, never behind text.";
}

/** Matches whichever advice sentence a plan carries, so measurement can replace estimation. */
export const SCRIM_ADVICE_PATTERN = /Reads (?:predominantly dark|mid-tone|very bright|bright)[^.]*\./;

/**
 * Authors bind plates sight-unseen, so the manifest must say how bright the picture is — round r1
 * lost six cells to medium scrims chosen blind over bright chrome. The estimate is a heuristic over
 * the inputs the shader actually uses: ink and background weights by mode form, scaled by the
 * recipe's exposure and light against their upstream defaults. Where a browser is available at dump
 * time, annotateLumenPlateLuminance replaces this estimate with a measurement of the real pixels.
 */
function luminanceAdvice(mode: LumenMode, tuning: LumenDesign["tuning"], colors: readonly string[]): string {
  const inks = colors.slice(0, 4).reduce((sum, color) => sum + srgbLuminance(color), 0) / 4;
  const inkWeight = STRAND_MODES.has(mode) ? 0.45 : 0.7;
  const base = inks * inkWeight + srgbLuminance(colors[4]!) * (1 - inkWeight);
  const lift = ((tuning?.exposure ?? LUMEN_TUNING_DEFAULTS.exposure) / LUMEN_TUNING_DEFAULTS.exposure)
    * ((tuning?.light ?? LUMEN_TUNING_DEFAULTS.light) / LUMEN_TUNING_DEFAULTS.light);
  return scrimAdviceForLuminance(Math.min(1, base * lift));
}

/** Per-role composition deltas: gallery siblings share the register's material but not its framing. */
const ROLE_VARIATIONS: Readonly<Record<string, { scaleFactor: number; lightAngleShift: number }>> = {
  field: { scaleFactor: 1, lightAngleShift: 0 },
  "panel-a": { scaleFactor: 1.45, lightAngleShift: 70 },
  "panel-b": { scaleFactor: 0.7, lightAngleShift: -70 },
};

/**
 * Deterministic per-register composition offsets, for the 92 registers without a hand-authored
 * recipe. Hand-authoring does not scale to 96; a register-id hash over mode-safe axes does, and it
 * is what stops two sibling registers on the default mode from shipping near-identical plates —
 * the structural half of the r13 sameness finding. Hand recipes override entirely: an authored
 * material statement beats a jitter.
 */
function registerJitter(registerId: string): { tuning: LumenDesign["tuning"]; inkRotation: number } {
  const hash = seedFor(`plate-jitter:${registerId}`);
  const unit = (slice: number): number => ((hash >> slice) % 97) / 96; // 0..1, deterministic
  return {
    tuning: {
      warp: LUMEN_TUNING_DEFAULTS.warp + (unit(0) - 0.5) * 0.8,
      scale: LUMEN_TUNING_DEFAULTS.scale * (0.8 + unit(2) * 0.5),
      lightAngle: (LUMEN_TUNING_DEFAULTS.lightAngle + Math.round((unit(4) - 0.5) * 180) + 360) % 360,
      complex: LUMEN_TUNING_DEFAULTS.complex + (unit(6) - 0.5) * 3,
      stretch: Math.max(0, LUMEN_TUNING_DEFAULTS.stretch + (unit(8) - 0.5) * 0.3),
    },
    inkRotation: hash % 4,
  };
}

/** A register's marketing and editorial cells share material, not framing — the same principle as
 *  ROLE_VARIATIONS one level up. r13's sameness complaints paired exactly those cells. */
const PAGE_KIND_DELTAS: Readonly<Record<string, { scaleFactor: number; lightAngleShift: number }>> = {
  marketing: { scaleFactor: 1.15, lightAngleShift: 35 },
  editorial: { scaleFactor: 0.85, lightAngleShift: -35 },
};

/**
 * Three plates per cell: one wide field for MediaSection/Hero work and two siblings for Gallery
 * panels — Gallery's slot minimum is two, so a plan that binds the gallery can always fill it.
 * Siblings differ by seed AND by composition (zoom, light direction, leading ink): one register,
 * one material, three distinct pictures.
 */
export function deriveLumenAssetPlan(options: {
  cellId: string;
  archetypeId: string;
  registerId?: string;
  /** Folded into composition so a register's marketing and editorial cells share material, not
   *  framing. Optional and additive: absent means the pre-r13b framing, unchanged. */
  pageKind?: string;
  palette: LumenAssetPalette;
}): LumenAssetPlan[] {
  const recipe = (options.registerId && REGISTER_PLATE_RECIPES[options.registerId]) || {};
  const jitter = recipe.mode || recipe.tuning || !options.registerId ? undefined : registerJitter(options.registerId);
  const mode = recipe.mode ?? ARCHETYPE_MODES[options.archetypeId] ?? "chrome";
  const inks = [
    options.palette.fg.hex,
    options.palette.muted.hex,
    options.palette.accent.hex,
    options.palette.surface.hex,
  ];
  const roles = [
    { role: "field", width: 1280, height: 720, use: "a full-width media field" },
    { role: "panel-a", width: 1120, height: 720, use: "a gallery panel" },
    { role: "panel-b", width: 1120, height: 720, use: "a gallery panel" },
  ] as const;
  const pageDelta = (options.pageKind && PAGE_KIND_DELTAS[options.pageKind]) || { scaleFactor: 1, lightAngleShift: 0 };
  const baseTuning = jitter ? jitter.tuning : recipe.tuning;
  const baseRotation = jitter ? jitter.inkRotation : (recipe.inkRotation ?? 0);
  const plateFor = (
    role: string, width: number, height: number, use: string, roleIndex: number,
    plateMode: LumenMode, seedKey: string, id: string, phrase: string, plateTuningBase: LumenDesign["tuning"],
  ): LumenAssetPlan => {
    const seed = seedFor(seedKey);
    const rotation = (baseRotation + roleIndex) % inks.length;
    const colors = [
      ...inks.slice(rotation),
      ...inks.slice(0, rotation),
      options.palette.bg.hex,
    ] as [string, string, string, string, string];
    const variation = ROLE_VARIATIONS[role]!;
    const tuning: LumenDesign["tuning"] = {
      ...plateTuningBase,
      scale: (plateTuningBase?.scale ?? LUMEN_TUNING_DEFAULTS.scale) * variation.scaleFactor * pageDelta.scaleFactor,
      lightAngle: ((plateTuningBase?.lightAngle ?? LUMEN_TUNING_DEFAULTS.lightAngle) + variation.lightAngleShift + pageDelta.lightAngleShift + 360) % 360,
    };
    return {
      asset: {
        id,
        kind: "image",
        // Caption-safe on purpose: round 10's board failed a page whose caption paraphrased this
        // very description ("Generated material plate — page palette"). Authors quote manifest
        // descriptions into captions, so the description itself must never narrate provenance.
        description: `${phrase} in the page's own palette, suited to ${use}. ` +
          `${luminanceAdvice(plateMode, tuning, colors)} ` +
          "An original licensed graphic — not photography, never a stand-in for a real product photo. " +
          "In captions, describe the material it shows, never where the image came from.",
        altRequired: true,
        lifecycle: "ready",
      },
      code: encodeLumenDesign({ mode: plateMode, seed, colors, tuning }),
      width,
      height,
    };
  };
  const materialPhrase = recipe.material ? `Abstract plate of ${recipe.material}` : `Abstract ${mode} material plate`;
  return roles.flatMap(({ role, width, height, use }, roleIndex) => {
    const roleId = role.replace(/-/g, "_");
    const lead = plateFor(role, width, height, use, roleIndex, mode, `${options.cellId}:${role}`, `asset_lumen_${roleId}`, materialPhrase, baseTuning);
    // The dealt alternates: two adjacent materials in the same palette, so choosing is cheap and a
    // weak lead plate is a decision the author can walk away from. Alternates never inherit the
    // lead recipe's tuning — those numbers were tuned FOR the lead's material — and they run a
    // deliberately tame blend: the palette-coherence gate holds every plate to the palette's mix
    // segments, and the first r13b dump proved that aura/bloom at default saturation and glow
    // drift past the mean limit (6.1-6.9 vs 6) on soft palettes. Alternates exist to be honest
    // options, so they are generated to sit INSIDE the gate rather than exempted from it.
    const ALTERNATE_TUNING: LumenDesign["tuning"] = { sat: 0.92, glow: 0.15, irid: 0.1 };
    const alternates = MODE_NEIGHBORS[mode].map((neighbor, altIndex) =>
      plateFor(
        role, width, height, use, roleIndex, neighbor,
        `${options.cellId}:${role}:alt${altIndex}`,
        `asset_lumen_${roleId}_alt_${altIndex === 0 ? "a" : "b"}`,
        `Alternate abstract ${neighbor} treatment of the same palette`,
        ALTERNATE_TUNING,
      ));
    return [lead, ...alternates];
  });
}
