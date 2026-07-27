/**
 * Asset direction (ASA V5, Wave 4 — cross-asset coherence) — resolves ONE coherent set of premium
 * page treatments per archetype, so every generated page actually exercises the Lens page-effects, the
 * award-craft pack, and the freeze-warp transition (they were plumbed through composeVibe but never
 * switched on by the pipeline). The choices derive from the SAME archetype identity that drives the
 * design system, so the whole page reads as one deliberate direction rather than a random pile of
 * effects: a terminal identity gets a marquee + grain, an ethereal one gets glass + slow reveals, a
 * cinematic one gets the warp-in — never chroma on running body copy, never motion on a minimal stance.
 *
 * Deterministic + pure: same archetype → same direction. Everything stays a11y-safe (the effects/craft
 * carry their own reduced-motion + legibility guards; this only chooses WHICH to enable).
 */

import type { Archetype } from "../archetypes/types.js";
import { PAGE_EFFECTS, type PageEffect } from "../bench/lens.js";
import { CRAFT_FEATURES, type CraftFeature } from "../bench/craft-pack.js";
import type { ScreenFxPreset } from "../bench/screen-fx.js";

export interface AssetDirection {
  /** Opt-in page-scope SVG post-effects (Lens). */
  filterPresets: PageEffect[];
  /** Opt-in interaction-craft (award-craft pack). */
  craftFeatures: CraftFeature[];
  /** Whether the hero/main gets the one-shot freeze-warp entrance. */
  warpIn: boolean;
  /** The director's cinematic hero FINISH (screen-fx). Absent → this identity takes no cinematic finish
   *  (restraint / live-canvas / legibility-critical archetypes deliberately get none). The prompt turns
   *  this into a <finishing_touch> block that nudges the agent to apply it to the hero via add_screen_fx. */
  screenFx?: { preset: ScreenFxPreset; intensity: number };
}

/**
 * The cinematic hero FINISH per archetype — an editorial choice (not a mechanical derivation), so it is
 * keyed by id. The k-dial: low ≈ 0.5, med ≈ 0.8–1.0, high ≈ 1.1–1.3 (screen-fx clamps to 0.2–1.5).
 * Restraint / live-canvas / legibility-critical identities are deliberately ABSENT → they take no finish.
 */
const SCREEN_FX_BY_ARCHETYPE: Partial<Record<string, { preset: ScreenFxPreset; intensity: number }>> = {
  "editorial-kinetic": { preset: "film", intensity: 0.6 },
  "brutalist-maximalist": { preset: "grade", intensity: 0.4 },
  "y2k-vaporwave": { preset: "vhs", intensity: 1.1 },
  "webgl-experience": { preset: "bloom", intensity: 1.0 },
  "collage-motion": { preset: "film", intensity: 0.9 },
  "terminal-interactive": { preset: "crt", intensity: 1.0 },
  "glitch-broken": { preset: "vhs", intensity: 1.3 },
  "liquid-text": { preset: "dreamy", intensity: 0.6 },
  "art-deco-luxe": { preset: "film", intensity: 0.7 },
  "cyberpunk-hud": { preset: "crt", intensity: 1.1 },
  "soft-organic": { preset: "dreamy", intensity: 0.7 },
  "newsprint-broadsheet": { preset: "film", intensity: 0.5 },
  // The Scopper-required motion family — cinematic by construction:
  "fantasy-mythic": { preset: "bloom", intensity: 1.0 }, // ember-lit atmospheric bloom
  "living-poster": { preset: "film", intensity: 0.9 }, //    teal/amber cinematic grade
  "diorama-aquarium": { preset: "dreamy", intensity: 0.7 }, // cool underwater wash
  "solarpunk": { preset: "bloom", intensity: 0.8 }, //       golden-hour sun bloom through the glass
  "steampunk": { preset: "film", intensity: 0.6 }, //        aged-analog sepia warmth
  // OMITTED (NONE): generative-procedural (live canvas), swiss-modernist + neubrutalism-pop +
  //   bauhaus-constructivist (flat/restraint), data-editorial (legibility over data),
  //   technical-blueprint (a clean drawing — a filmic finish would fight its precision).
};

const has = (a: Archetype, p: string): boolean => a.permissions.includes(p as never);
/** Lowercased "mood + type stance + layout stance" haystack for keyword routing. */
const moodBlob = (a: Archetype): string =>
  `${a.colorMood} ${a.typographyStance} ${a.layoutStance}`.toLowerCase();

/**
 * Resolve the coherent premium treatment for an archetype. Base treatments (page-safe grain+vignette,
 * scroll-reveal+smooth-scroll) apply to every page; the distinctive ones are unlocked by the archetype's
 * own permissions/mood so they never fight the identity or the legibility floor.
 */
export function resolveAssetDirection(archetype: Archetype): AssetDirection {
  const blob = moodBlob(archetype);

  // ── Page effects ──────────────────────────────────────────────────────────────────────────────
  // grain + vignette are page-safe texture/depth — a universal premium base. The distorting media-only
  // effects are added ONLY when the archetype invites them (so they land on media/display, per the Lens
  // legibility guard the composer prompt already enforces).
  const effects: PageEffect[] = ["grain", "vignette"];
  if (has(archetype, "allow-chromatic-aberration") || /rgb-split|glitch|chrome|y2k/.test(blob)) {
    effects.push("chroma");
  }
  if (has(archetype, "violate-saturation-ceiling") || /neon|phosphor|void|glow/.test(blob)) {
    effects.push("halo");
  }
  if (/glass|ethereal|soft|chrome|liquid|aurora/.test(blob)) {
    effects.push("glass");
  }
  const filterPresets = PAGE_EFFECTS.filter((e) => effects.includes(e)); // canonical order, de-duped

  // ── Award-craft ───────────────────────────────────────────────────────────────────────────────
  // scroll-reveal + smooth-scroll are the universal "premium feel" base. The rest track the identity.
  const craft: CraftFeature[] = ["scroll-reveal", "smooth-scroll"];
  // Kinetic type wants DISPLAY headlines — great for editorial/expressive/chrome, wrong for a dense
  // monospace terminal wall (where every word-span would fight the grid).
  if (/editorial|display|serif|expressive|kinetic|chrome/.test(blob) && !/monospace|terminal/.test(blob)) {
    craft.push("kinetic-type");
  }
  // Marquee suits packed/ticker/terminal/retro identities.
  if (has(archetype, "allow-marquee-and-legacy-tags") || /packed|info-overload|terminal|ticker|marquee/.test(blob)) {
    craft.push("marquee");
  }
  // A bespoke magnetic cursor reads premium on JS-forward / motion-forward / experimental identities.
  if (has(archetype, "allow-js-dependency") || has(archetype, "violate-motion-restraint") || archetype.primitives.includes("threejs")) {
    craft.push("magnetic-cursor");
  }
  const craftFeatures = CRAFT_FEATURES.filter((c) => craft.includes(c)); // canonical order, de-duped

  // ── Freeze-warp ───────────────────────────────────────────────────────────────────────────────
  // The cinematic one-shot entrance suits motion/experimental/3d identities; a minimal or utilitarian
  // stance should open crisp, not warp.
  const warpIn =
    has(archetype, "violate-motion-restraint") ||
    has(archetype, "violate-layout-stability") ||
    archetype.primitives.includes("threejs") ||
    /cinematic|immersive|full-bleed|3d|experience/.test(blob);

  // ── Cinematic finish ────────────────────────────────────────────────────────────────────────────
  // A deterministic per-archetype screen-fx choice (or none). The agent applies it to the hero via
  // add_screen_fx — the prompt's <finishing_touch> block names the exact preset.
  const screenFx = SCREEN_FX_BY_ARCHETYPE[archetype.id];

  return { filterPresets, craftFeatures, warpIn, ...(screenFx ? { screenFx } : {}) };
}
