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
import { pickTemplate } from "./registry.js";
import { deriveTemplateContent } from "./render.js";
import { renderLogoMark } from "./assets/logo-mark.js";
import { renderHeroMotif } from "./assets/hero-motif.js";
/** djb2 → unsigned 32-bit, to seed the motif deterministically from the design's own copy. */
function hashSeed(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++)
        h = (Math.imul(h, 33) + s.charCodeAt(i)) | 0;
    return h >>> 0;
}
/** The v1 composite: templated logo mark + templated hero motif + a stance-matched layout. */
export const CODE_NATIVE_COMPOSITE = {
    id: "code-native",
    name: "Code-Native (logo mark + hero motif + layout)",
    assetTemplates: ["logo-mark", "hero-motif"],
    render(ds, stance, opts = {}) {
        const base = opts.content ?? deriveTemplateContent(opts.prompt ?? ds.meta.name, ds);
        const logoSvg = renderLogoMark(ds, base.brandName);
        const heroSvg = renderHeroMotif(ds, opts.motifSeed ?? hashSeed(base.headline));
        // The asset templates fill the layout's brand + hero slots — everything from one design system.
        const content = { ...base, brandMarkSvg: logoSvg, heroSvg };
        const template = pickTemplate(stance, opts.templateVariant ?? 0);
        return { html: template.render(ds, content), templateId: template.id, assets: { logoSvg, heroSvg } };
    },
};
export const COMPOSITES = [CODE_NATIVE_COMPOSITE];
/** Render the default composite (code-native) — the convenience entry mirroring renderTemplatePage. */
export function renderCompositePage(ds, stance, opts = {}) {
    return CODE_NATIVE_COMPOSITE.render(ds, stance, opts);
}
//# sourceMappingURL=composite.js.map