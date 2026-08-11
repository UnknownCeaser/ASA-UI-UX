/**
 * ASA V5 — deterministic content derivation + layout render (the zero-LLM path).
 *
 * Split out of index.ts so the composite template (which binds asset templates onto a layout) can reuse
 * deriveTemplateContent without an import cycle. index.ts re-exports everything here.
 */
import type { DesignSystem } from "../design-system/types.js";
import type { LayoutStance } from "../archetypes/types.js";
import type { TemplateContent } from "./types.js";
/**
 * Derive full template content from the prompt + identity — PURE, no LLM. The copy is intentionally
 * generic (a real render swaps in a cheap copy pass); its job here is to prove a complete, on-identity
 * page renders and re-themes with zero model calls. Text is escaped at render time, not here.
 */
export declare function deriveTemplateContent(prompt: string, ds: DesignSystem): TemplateContent;
export interface RenderTemplateResult {
    html: string;
    templateId: string;
}
/**
 * Pick a skeleton for the stance (rotated by `templateVariant`) and render it against the identity +
 * content. Pure. Pass explicit `content` for a copy-fill render, or omit it for the zero-LLM derived copy.
 */
export declare function renderTemplatePage(ds: DesignSystem, stance: LayoutStance, opts?: {
    templateVariant?: number;
    content?: TemplateContent;
    prompt?: string;
}): RenderTemplateResult;
//# sourceMappingURL=render.d.ts.map