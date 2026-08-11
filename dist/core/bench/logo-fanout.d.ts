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
import { type ColorTokenEdit } from "../assets/recolor.js";
import type { DesignSystem } from "../design-system/types.js";
export interface PaletteHexes {
    bg: string;
    fg: string;
    accent: string;
    muted: string;
    surface: string;
}
/** The five palette role hexes of a resolved design system. */
export declare function paletteHexes(ds: DesignSystem): PaletteHexes;
/** Colour-token edits mapping a base palette → a target palette (one per role, by name). */
export declare function buildPaletteEdits(base: PaletteHexes, target: PaletteHexes): ColorTokenEdit[];
/**
 * Recolor the shared logo IR to a target palette. Falls back to the base IR if no palette entry
 * matches (e.g. the mark inlined hexes Sanji's legibility pass adjusted) — better a coherent base
 * mark than none.
 */
export declare function recolorLogoIr(baseIr: string, base: PaletteHexes, target: PaletteHexes): string;
/**
 * A neutral fallback wordmark for when the bespoke Sanji generation fails — a clean centered label in
 * the variant's palette. Because the fan-out embeds each variant's logo URL BEFORE the mark exists (the
 * generation runs off the critical path), a generation failure must still leave a coherent SVG at that
 * stable URL rather than a broken image. `label` is derived from the brief (prompt/name); it's clamped
 * and upper-cased into a scalable serif wordmark.
 */
export declare function placeholderLogoSvg(label: string | undefined, palette: PaletteHexes): string;
//# sourceMappingURL=logo-fanout.d.ts.map