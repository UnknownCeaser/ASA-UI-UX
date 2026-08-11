/**
 * Re-propagation — the editability payoff (Phase 4).
 *
 * Editing the design system's tokens flows through every consumer, cheapest-first:
 *   Tier 1 — pages RE-THEME for free: every page builds from var(--asa-*), so rewriting the page's
 *            :root token block re-skins it with no regeneration (rethemePageHtml).
 *   Tier 2 — assets RECOLOR deterministically when only colours changed: a Sanji logo that references
 *            its palette BY NAME (the toSanjiBrief contract) recolors by remapping the IR's palette
 *            and recompiling — no LLM, no API key (remapSanjiPalette → BenchClient.recolorFromIr).
 *   Tier 3 — assets REGENERATE (LLM) only on a structural change, or when the source inlined hexes
 *            instead of palette refs (deterministic recolor impossible) — surfaced as needs-regen.
 *
 * An asset with no `source` is a forked/manual override — re-propagation never clobbers it.
 *
 * Deps are injected (recolor + sidecar write) so the orchestration is unit-testable; the pure
 * transforms (rethemePageHtml, remapSanjiPalette) are tested directly.
 */
import type { DesignSystem, DesignTokens } from "../design-system/types.js";
import type { WorkbenchSessionManager } from "./session.js";
import { remapSanjiPalette, type ColorTokenEdit } from "../assets/recolor.js";
export { remapSanjiPalette, type ColorTokenEdit };
export interface ColorEdit {
    bg?: string;
    fg?: string;
    accent?: string;
    muted?: string;
    surface?: string;
}
/**
 * A token edit. Colours use the hex-string `ColorEdit` convenience; the other groups carry partial
 * token objects (same shape as `DesignTokens`), so a style-drop can transfer whole groups verbatim
 * and a manual edit (Phase 7 token panel) can set a single field. All groups are optional.
 */
export interface TokenEdit {
    color?: ColorEdit;
    typography?: Partial<DesignTokens["typography"]>;
    space?: Partial<DesignTokens["space"]>;
    radius?: Partial<DesignTokens["radius"]>;
    motion?: Partial<DesignTokens["motion"]>;
    grid?: Partial<DesignTokens["grid"]>;
    illustration?: Partial<DesignTokens["illustration"]>;
}
/** Rewrite a page's :root design-token block with the design system's current tokens. Pages build
 *  from var(--asa-*), so this re-skins the page with zero regeneration. */
export declare function rethemePageHtml(html: string, ds: DesignSystem): string;
export interface RepropagateDeps {
    sessions: WorkbenchSessionManager;
    /** Deterministically recompile an (already-recolored) Sanji IR to SVG — no API key. */
    recolorFromIr(irJson: string): Promise<string>;
    /** Persist a recolored asset's SVG to its sidecar; returns the served renderedPath URL. */
    writeAssetSidecar(systemId: string, slot: string, svg: string): Promise<string>;
}
export interface RepropagateResult {
    pagesRethemed: number;
    assetsRecolored: string[];
    /** Assets that need an LLM regenerate (non-Sanji, or hexes inlined so no deterministic recolor). */
    assetsNeedingRegen: string[];
}
export declare class RepropagateError extends Error {
}
/** Apply a token edit and propagate it across pages + bench assets (Tier 1 + Tier 2). */
export declare function applyTokenEdit(systemId: string, edit: TokenEdit, deps: RepropagateDeps): Promise<RepropagateResult>;
/** Pure: return a NEW DesignSystem with the token edit applied (colours by hex, other groups merged).
 *  No propagation, no assets — used by applyTokenEdit (workbench) AND the feed re-theme (no session). */
export declare function applyTokenEditToDs(ds: DesignSystem, edit: TokenEdit): DesignSystem;
export type TokenGroup = "color" | "typography" | "space" | "radius" | "motion" | "grid" | "illustration";
/** Build a TokenEdit copying the chosen token GROUPS verbatim from a source design system. Colours
 *  become hex strings (the ColorEdit shape); other groups are deep-cloned so target ≠ source by ref. */
export declare function buildTokenEditFromDs(source: DesignSystem, groups?: TokenGroup[]): TokenEdit;
/**
 * Style-drop: copy a SOURCE identity's visual tokens onto the TARGET workbench system and propagate
 * (Tier 1 re-themes every page for free; Tier 2 recolors vectors on a colour-only drop; type /
 * illustration / motion changes flag the affected assets for regen). The target keeps its own brief
 * + content — only the visual identity transfers. The lossless analogue of Variant's Style Dropper,
 * made possible by ASA's explicit token tree.
 */
export declare function styleDrop(targetSystemId: string, source: DesignSystem, deps: RepropagateDeps, groups?: TokenGroup[]): Promise<RepropagateResult>;
//# sourceMappingURL=repropagate.d.ts.map