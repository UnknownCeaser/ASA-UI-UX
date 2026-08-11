/**
 * ASA V5 — DTCG export: the bespoke DesignSystem projected to the W3C Design Tokens (DTCG) format.
 *
 * This is the payoff of the "bespoke typed now, DTCG export as a LATER projection" decision: the
 * token tree was typed by DTCG `kind` (types.ts), so this projection is a generic, mechanical walk
 * — every token leaf becomes `{ $type, $value }`, every group becomes a nested object. The bespoke
 * type stays the source of truth; this is just a portable view (Figma / Style Dictionary / Tokens
 * Studio all consume DTCG).
 *
 * Spec: https://www.designtokens.org/tr/drafts/format/. v1 emits hex-string colors (the most
 * interoperable form); the richer DTCG color OBJECT (colorSpace + components) is a later refinement
 * of this same projection — nothing upstream changes.
 */
import { type Token, type TokenKind } from "./types.js";
import type { DesignSystem } from "./types.js";
export type DtcgValue = string | number | string[] | number[] | {
    value: number;
    unit: string;
};
export interface DtcgToken {
    $type: TokenKind;
    $value: DtcgValue;
    $description?: string;
}
export interface DtcgGroup {
    [key: string]: DtcgToken | DtcgGroup | string | Record<string, unknown> | undefined;
}
export type DtcgDocument = DtcgGroup;
/** A token-tree leaf is a non-null, non-array object whose `kind` is a known DTCG kind. Robust to
 *  the malformed leaves a structural walk over an `unknown`-origin tree can hit (null / primitive). */
export declare function isToken(node: unknown): node is Token;
/** The full ASA identity carried in the DTCG doc's $extensions — everything a `fromDtcg` needs to
 *  reconstruct the DesignSystem except the runtime `assets` (regenerated on click-in). This makes the
 *  single DTCG file both an interop token export AND ASA's portable, importable identity file. */
export interface AsaDtcgExtension {
    id: string;
    name: string;
    archetypeId: string;
    version: 1;
    prompt?: string;
    brief?: string;
    voice?: DesignSystem["voice"];
    antiPatterns?: string[];
    layout?: DesignSystem["layout"];
}
/** Project a resolved DesignSystem into a DTCG token document. The closed token groups are walked
 *  structurally; the non-token identity fields (name/brief/voice/anti-patterns/meta) ride in $extensions so
 *  the file round-trips back to a DesignSystem via `fromDtcg` (assets excepted — they regenerate). */
export declare function toDtcg(ds: DesignSystem): DtcgDocument;
/**
 * Reconstruct a DesignSystem from a DTCG document produced by `toDtcg` (the import path). Tokens come from
 * the structural tree; meta/brief/voice/anti-patterns from $extensions["com.asa.designSystem"]; `assets`
 * defaults to {} (they regenerate on click-in). Callers MUST pass the result through `validateDesignSystem`
 * — this only reshapes, it does not validate token values. Throws if the ASA extension block is absent.
 */
export declare function fromDtcg(doc: DtcgDocument): DesignSystem;
//# sourceMappingURL=dtcg.d.ts.map