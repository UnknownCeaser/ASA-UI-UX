/**
 * ASA V5 — the COMPOSITE TEMPLATE.
 *
 * A layout template is only half a design. Because ASA's design ASSETS are also code (design-as-code),
 * they template too — a logo mark, a hero motif. A *composite* template is the recipe that binds those
 * asset templates onto a layout template so one render produces a COMPLETE, coherent, fully deterministic
 * design package: a page whose logo, hero art, palette, type, and copy all flow from one design system —
 * with ZERO LLM calls and no external assets.
 *
 * This is the purest point of the cost spectrum: the layout template still fetches a stock hero photo;
 * the composite replaces even that with a code-native motif, so nothing is generated, fetched, or paid for.
 */
import type { DesignSystem } from "../design-system/types.js";
import type { LayoutStance } from "../archetypes/types.js";
import type { TemplateContent } from "./types.js";
export interface CompositeRender {
    html: string;
    /** Which layout skeleton was used. */
    templateId: string;
    /** The rendered asset templates, kept for provenance / reuse. */
    assets: {
        logoSvg: string;
        heroSvg: string;
    };
}
export interface CompositeRenderOptions {
    content?: TemplateContent;
    prompt?: string;
    /** Which layout-family member to render. */
    templateVariant?: number;
    /** Override the motif seed (default: hashed from the headline, so it's stable per design). */
    motifSeed?: number;
}
/**
 * A named recipe binding asset templates + a layout into a full design-as-code page. Pure: same
 * (ds, stance, options) → identical output.
 */
export interface CompositeTemplate {
    id: string;
    name: string;
    /** The asset templates this composite binds (provenance). */
    assetTemplates: readonly string[];
    render(ds: DesignSystem, stance: LayoutStance, opts?: CompositeRenderOptions): CompositeRender;
}
/** The v1 composite: templated logo mark + templated hero motif + a stance-matched layout. */
export declare const CODE_NATIVE_COMPOSITE: CompositeTemplate;
export declare const COMPOSITES: readonly CompositeTemplate[];
/** Render the default composite (code-native) — the convenience entry mirroring renderTemplatePage. */
export declare function renderCompositePage(ds: DesignSystem, stance: LayoutStance, opts?: CompositeRenderOptions): CompositeRender;
//# sourceMappingURL=composite.d.ts.map