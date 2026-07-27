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
 * tokens, shader mode from the archetype's material language, seeds hashed from the cell id.
 */
import { createHash } from "node:crypto";
import type { AvailableAuthoringAsset } from "./authoring-session.js";
import { encodeLumenDesign, type LumenMode } from "../assets/lumen-picture-service.js";

export interface LumenAssetPlan {
  asset: AvailableAuthoringAsset;
  code: string;
  width: number;
  height: number;
}

/**
 * Shader family by archetype material language; chrome is the default because a liquid-metal plate
 * reads as intentional in more identities than any other abstract mode. Deliberately a starting
 * catalog: families earn better mappings when their boards ask for them.
 */
const ARCHETYPE_MODES: Readonly<Record<string, LumenMode>> = {
  "dimensional-chrome": "chrome",
  "liquid-text": "chrome",
  "soft-organic": "bloom",
  "diorama-aquarium": "bloom",
  "y2k-vaporwave": "aura",
  "cyberpunk-hud": "glyphs",
  "technical-blueprint": "glyphs",
  "terminal-interactive": "glyphs",
  "newsprint-broadsheet": "halftone",
  "collage-motion": "halftone",
  "art-deco-luxe": "rays",
  "fantasy-mythic": "rays",
  "generative-procedural": "mosaic",
  "glitch-broken": "mosaic",
  "bauhaus-constructivist": "reeded",
  "swiss-modernist": "reeded",
  "editorial-kinetic": "silk",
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

/**
 * Three plates per cell: one wide field for MediaSection/Hero work and two siblings for Gallery
 * panels — Gallery's slot minimum is two, so a plan that binds the gallery can always fill it. Same
 * mode and palette, different seeds: the "gradient set" idea, consistent art across one page.
 */
export function deriveLumenAssetPlan(options: {
  cellId: string;
  archetypeId: string;
  palette: LumenAssetPalette;
}): LumenAssetPlan[] {
  const mode = ARCHETYPE_MODES[options.archetypeId] ?? "chrome";
  const colors: [string, string, string, string, string] = [
    options.palette.fg.hex,
    options.palette.muted.hex,
    options.palette.accent.hex,
    options.palette.surface.hex,
    options.palette.bg.hex,
  ];
  const roles = [
    { role: "field", width: 1280, height: 720, use: "a full-width media field" },
    { role: "panel-a", width: 1120, height: 720, use: "a gallery panel" },
    { role: "panel-b", width: 1120, height: 720, use: "a gallery panel" },
  ] as const;
  return roles.map(({ role, width, height, use }) => {
    const seed = seedFor(`${options.cellId}:${role}`);
    return {
      asset: {
        id: `asset_lumen_${role.replace(/-/g, "_")}`,
        kind: "image",
        description: `Abstract ${mode} material plate in the page's own palette, suited to ${use}. ` +
          "Generated, deterministic, and licensed for use; not photography and never a stand-in for a real product photo.",
        altRequired: true,
        lifecycle: "ready",
      },
      code: encodeLumenDesign({ mode, seed, colors }),
      width,
      height,
    };
  });
}
