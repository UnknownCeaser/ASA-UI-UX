/**
 * BenchClient — the seam between ASA and the Davinci's Bench asset generators (Sanji, later Picasso /
 * Scopper / ascii). ASA projects the design system into a per-tool brief (design-system/projections/*)
 * and hands it to a BenchClient; the client returns the bespoke asset as both a rendered output (SVG)
 * and an editable SOURCE (the bench IR) that can be re-themed / regenerated later.
 *
 * The V5 implementation spawns the bench CLI in-process (inprocess.ts). A future BenchHttpClient
 * (M-Ingress POST /v1/nodes/:id/call) drops in behind THIS interface with no caller changes — the
 * transport decision lives here, not in the pipeline.
 */
import type { DesignSystem } from "../design-system/types.js";
export interface LogoResult {
    /** Optimized SVG markup, ready to inline or write to a sidecar. */
    svg: string;
    /** The editable Sanji IR (ir.json text) — the regenerable, re-themeable SOURCE stored on the asset. */
    source: string;
    /** Token dot-paths the brief consumed (→ AssetSource.tokensConsumed). */
    tokensConsumed: string[];
}
export interface GenerateLogoOptions {
    /** Critique rounds (Sanji default applies when omitted). */
    rounds?: number;
}
export interface GenerateIllustrationOptions {
    /** What to illustrate (the subject). */
    subject: string;
    /** Critique rounds (default applies when omitted). */
    rounds?: number;
    /** Brief the artwork with a TRANSPARENT background (no bg fill) so it composites over the page. */
    transparent?: boolean;
}
/** A generated vector asset (svg + editable source + the token dot-paths it consumed). */
export type AssetResult = LogoResult;
export interface BenchClient {
    /** Generate a bespoke logo coherent with the design system. Requires the bench's API key. */
    generateLogo(ds: DesignSystem, opts?: GenerateLogoOptions): Promise<LogoResult>;
    /** Generate a bespoke vector illustration (Picasso) coherent with the design system. Requires the key. */
    generateIllustration(ds: DesignSystem, opts: GenerateIllustrationOptions): Promise<AssetResult>;
    /** Deterministically recompile an edited Sanji/Picasso IR to SVG (NO API key) — the recolor path. */
    recolorFromIr(irJson: string): Promise<string>;
}
//# sourceMappingURL=client.d.ts.map