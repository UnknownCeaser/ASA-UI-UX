/**
 * Pure recolor primitives for bench assets — the deterministic "reproject" building blocks.
 *
 * These live in the assets layer (not workbench/repropagate) so BOTH the `AssetGenerator` registry
 * and the workbench re-propagation orchestrator can depend on them without a cycle: the dependency
 * direction is orchestration → assets, never the reverse. `repropagate.ts` re-exports
 * `remapSanjiPalette` / `ColorTokenEdit` for back-compat with existing importers.
 */
export declare const PALETTE_KEYS: readonly ["bg", "fg", "accent", "muted", "surface"];
export type PaletteKey = (typeof PALETTE_KEYS)[number];
/** One colour token's change, as the recolor matcher needs it. */
export interface ColorTokenEdit {
    /** Semantic token name (bg/fg/accent/muted/surface). */
    key: PaletteKey;
    /** The hex the logo was briefed with (lowercased) — what to find in the IR's palette. */
    oldHex: string;
    /** The new hex. */
    newHex: string;
}
/**
 * Remap a Sanji IR's named palette to a set of colour-token edits, returning new IR JSON — or null
 * when deterministic recolor isn't possible (no palette, or no entry matches, i.e. the source
 * inlined hexes / legibility-adjusted them → caller falls back to regenerate).
 *
 * Sanji names palette entries however it likes — by SEMANTIC role ("accent") OR by colour DESCRIPTION
 * ("copper") — so an entry is matched by EITHER its key (== the token name) OR its current hex value
 * (== the briefed token hex). This is robust to both naming conventions seen in real Sanji output.
 */
export declare function remapSanjiPalette(irJson: string, edits: ColorTokenEdit[]): string | null;
//# sourceMappingURL=recolor.d.ts.map