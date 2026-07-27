/**
 * ASA V5 — deterministic content derivation + layout render (the zero-LLM path).
 *
 * Split out of index.ts so the composite template (which binds asset templates onto a layout) can reuse
 * deriveTemplateContent without an import cycle. index.ts re-exports everything here.
 */

import type { DesignSystem } from "../design-system/types.js";
import type { LayoutStance } from "../archetypes/types.js";
import { picsumImageUrl } from "../agent-toolkit/find-image.js";
import { pickTemplate } from "./registry.js";
import type { Template, TemplateContent, TemplateFeature } from "./types.js";

const STOP = new Set(["a", "an", "the", "for", "of", "to", "and", "with", "page", "site", "website", "landing", "app"]);

function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** A serviceable brand name from the prompt's leading content words; falls back to the identity name. */
function deriveBrand(prompt: string, ds: DesignSystem): string {
  const words = prompt.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
  const picked = words.slice(0, 2).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ");
  return picked || ds.meta.name;
}

/**
 * Derive full template content from the prompt + identity — PURE, no LLM. The copy is intentionally
 * generic (a real render swaps in a cheap copy pass); its job here is to prove a complete, on-identity
 * page renders and re-themes with zero model calls. Text is escaped at render time, not here.
 */
export function deriveTemplateContent(prompt: string, ds: DesignSystem): TemplateContent {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  const brandName = deriveBrand(cleaned, ds);
  const headline = cleaned ? titleCase(cleaned) : ds.meta.name;
  const features: TemplateFeature[] = [
    { title: "Made to fit", body: "Every element is drawn from one locked identity, so the whole page reads as a single system." },
    { title: "Yours to edit", body: "Layout, palette, and type are tokens — change one and the page re-themes instantly." },
    { title: "Ready to ship", body: "Semantic, accessible markup with no build step — a standalone document from the first render." },
  ];
  return {
    brandName,
    eyebrow: ds.meta.name,
    headline,
    subhead: "A distinct visual direction, composed from a single design system and ready to make your own.",
    ctaPrimary: "Get started",
    ctaSecondary: "Learn more",
    features,
    // A real, deterministic hero photo (same curated Picsum provider the agent vibes use) so the
    // template hero isn't an empty placeholder. object-fit:cover in the templates handles any aspect.
    heroImageUrl: picsumImageUrl(cleaned || ds.meta.name, "hero"),
    footer: `${brandName} · built with ASA`,
  };
}

export interface RenderTemplateResult {
  html: string;
  templateId: string;
}

/**
 * Pick a skeleton for the stance (rotated by `templateVariant`) and render it against the identity +
 * content. Pure. Pass explicit `content` for a copy-fill render, or omit it for the zero-LLM derived copy.
 */
export function renderTemplatePage(
  ds: DesignSystem,
  stance: LayoutStance,
  opts: { templateVariant?: number; content?: TemplateContent; prompt?: string } = {},
): RenderTemplateResult {
  const template: Template = pickTemplate(stance, opts.templateVariant ?? 0, ds.layout);
  const content = opts.content ?? deriveTemplateContent(opts.prompt ?? ds.meta.name, ds);
  return { html: template.render(ds, content), templateId: template.id };
}
