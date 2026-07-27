/**
 * ASA V5 — templates entry point (barrel). The deterministic (zero-LLM) generation surface:
 *
 *   resolveDesignSystem(archetype, {paletteVariant})   → identity tokens   (deterministic)
 *   pickTemplate(layoutStance, templateVariant)        → layout skeleton   (deterministic)
 *   deriveTemplateContent(prompt, ds)                  → copy slots        (deterministic)
 *   template.render(ds, content)                       → standalone HTML   ($0.00)
 *
 * A COMPOSITE template (composite.ts) goes further: it binds the design-as-code ASSET templates (a logo
 * mark, a hero motif) onto a layout, so a whole design package — page + logo + hero art — renders with no
 * LLM and no external assets. A higher-quality copy mode swaps deriveTemplateContent for one cheap call.
 */

export type { Template, TemplateContent, TemplateFeature } from "./types.js";
export { TEMPLATES, getTemplate, pickTemplate, esc } from "./registry.js";
export { deriveTemplateContent, renderTemplatePage, type RenderTemplateResult } from "./render.js";
export {
  CODE_NATIVE_COMPOSITE,
  COMPOSITES,
  renderCompositePage,
  type CompositeTemplate,
  type CompositeRender,
  type CompositeRenderOptions,
} from "./composite.js";
export { renderLogoMark } from "./assets/logo-mark.js";
export { renderHeroMotif } from "./assets/hero-motif.js";

// UI templates — the "AI UI designer" surface (shell × region composition). See ui/types.ts.
export * from "./ui/index.js";
