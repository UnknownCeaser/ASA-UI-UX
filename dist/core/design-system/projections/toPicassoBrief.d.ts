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
export declare const PICASSO_ILLUSTRATION_TOKENS: readonly ["color.bg", "color.fg", "color.accent", "color.muted", "color.surface", "typography.displayFamily", "illustration.lineWeight", "illustration.cornerRadius", "illustration.detail"];
/**
 * Where the illustration sits on the flat ↔ skeuomorphic axis — the MATERIAL of the drawing, which
 * the palette + line tokens cannot say. Most identities are flat vector; a few are DEFINED by depth
 * and read as generic stock when drawn flat, so they opt into a material construction.
 */
export type PicassoRenderStyle = "flat" | "soft-dimensional" | "glossy-chrome" | "gilded-metallic" | "glass-refractive" | "dimensional-3d" | "leaded-glass-gilt" | "technical-linework";
export interface PicassoBrief {
    brief: string;
    /** Where the illustration landed on the flat ↔ skeuomorphic axis (from the archetype). */
    renderStyle: PicassoRenderStyle;
    tokensConsumed: string[];
}
export declare function toPicassoBrief(ds: DesignSystem, subject: string, transparent?: boolean): PicassoBrief;
//# sourceMappingURL=toPicassoBrief.d.ts.map