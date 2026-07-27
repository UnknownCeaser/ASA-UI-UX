/**
 * Fan-out logo (Phase 3) — one Sanji wordmark per /generate job, recolored per variant.
 *
 * Generating a bespoke mark per vibe would be N LLM calls; instead the pipeline generates ONE Sanji
 * IR for the job (from the top direction's identity) and each variant recolors that IR to its own
 * palette DETERMINISTICALLY (no LLM, no key) — the same palette-by-name remap the workbench uses for
 * re-propagation. So every fan-out variant shows a coherent brand mark for the cost of one gen.
 *
 * These helpers are the pure, testable core; the pipeline wires them to the bench client + a sidecar
 * host, and composeVibe consumes the resulting URL via find_image's "logo" slot (brandLogoUrl).
 */

import { remapSanjiPalette, type ColorTokenEdit } from "../assets/recolor.js";
import type { DesignSystem } from "../design-system/types.js";

export interface PaletteHexes {
  bg: string;
  fg: string;
  accent: string;
  muted: string;
  surface: string;
}

const KEYS = ["bg", "fg", "accent", "muted", "surface"] as const;

/** The five palette role hexes of a resolved design system. */
export function paletteHexes(ds: DesignSystem): PaletteHexes {
  const c = ds.tokens.color;
  return { bg: c.bg.hex, fg: c.fg.hex, accent: c.accent.hex, muted: c.muted.hex, surface: c.surface.hex };
}

/** Colour-token edits mapping a base palette → a target palette (one per role, by name). */
export function buildPaletteEdits(base: PaletteHexes, target: PaletteHexes): ColorTokenEdit[] {
  return KEYS.map((k) => ({ key: k, oldHex: base[k].toLowerCase(), newHex: target[k].toLowerCase() }));
}

/**
 * Recolor the shared logo IR to a target palette. Falls back to the base IR if no palette entry
 * matches (e.g. the mark inlined hexes Sanji's legibility pass adjusted) — better a coherent base
 * mark than none.
 */
export function recolorLogoIr(baseIr: string, base: PaletteHexes, target: PaletteHexes): string {
  return remapSanjiPalette(baseIr, buildPaletteEdits(base, target)) ?? baseIr;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/**
 * A neutral fallback wordmark for when the bespoke Sanji generation fails — a clean centered label in
 * the variant's palette. Because the fan-out embeds each variant's logo URL BEFORE the mark exists (the
 * generation runs off the critical path), a generation failure must still leave a coherent SVG at that
 * stable URL rather than a broken image. `label` is derived from the brief (prompt/name); it's clamped
 * and upper-cased into a scalable serif wordmark.
 */
export function placeholderLogoSvg(label: string | undefined, palette: PaletteHexes): string {
  const text = (label ?? "").trim().replace(/\s+/g, " ").slice(0, 16).toUpperCase() || "LOGO";
  // Width scales with the label so it isn't clipped; height is fixed for a stable aspect ratio.
  const w = Math.max(120, text.length * 22 + 32);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 64" role="img" aria-label="${escapeXml(text)}">` +
    `<text x="${w / 2}" y="42" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" ` +
    `font-size="30" font-weight="700" letter-spacing="1.5" fill="${escapeXml(palette.fg)}">${escapeXml(text)}</text>` +
    `</svg>`
  );
}
