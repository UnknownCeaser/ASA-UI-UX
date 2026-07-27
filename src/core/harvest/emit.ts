/**
 * Harvest emitter — re-render a harvested template as a standalone page under ANY identity and (optionally)
 * a reordered section layout. Pure + deterministic + $0: re-theming is free because the harvested css +
 * section html reference `var(--asa-*)`; the fresh identity's vars in :root drive the new look. Re-layout
 * (V1) reorders the sections by role; slotting them into a shell frame is the next slice.
 */

import type { DesignSystem } from "../design-system/types.js";
import { toCssVars } from "../design-system/index.js";
import { esc } from "../templates/registry.js";
import { finalizeDesignHtml } from "../generation/css-compat.js";
import type { HarvestedTemplate, HarvestedSection, SectionRole, HarvestedComponent } from "./types.js";

export interface EmitOptions {
  /** Reorder the sections so their roles follow this order (unknown roles sink to the end, source order
   *  preserved among equals). Omit to keep the harvested source order. */
  roleOrder?: SectionRole[];
  /** Explicit reorder by section INDEX (precedence over roleOrder) — needed when roles repeat (two
   *  "content" sections) and to rotate individual sections. Unlisted sections append in source order. */
  sectionOrder?: number[];
}

/** Stable reorder of sections by a target role order (V8 Array.sort is stable). */
function reorderByRole(sections: HarvestedSection[], order: SectionRole[]): HarvestedSection[] {
  const rank = new Map(order.map((r, i) => [r, i]));
  return [...sections].sort((a, b) => (rank.get(a.role) ?? 999) - (rank.get(b.role) ?? 999));
}

/** Reorder by explicit section index; sections not listed keep their source position at the end. */
function reorderByIndex(sections: HarvestedSection[], order: number[]): HarvestedSection[] {
  const byIndex = new Map(sections.map((s) => [s.index, s]));
  const listed = new Set(order);
  const picked = order.map((i) => byIndex.get(i)).filter((s): s is HarvestedSection => s !== undefined);
  return [...picked, ...sections.filter((s) => !listed.has(s.index))];
}

/** Re-emit a harvested template under `ds` (re-theme) with an optional reorder (re-layout). */
export function emitHarvested(template: HarvestedTemplate, ds: DesignSystem, opts: EmitOptions = {}): string {
  const ordered = opts.sectionOrder
    ? reorderByIndex(template.sections, opts.sectionOrder)
    : opts.roleOrder
      ? reorderByRole(template.sections, opts.roleOrder)
      : template.sections;
  const body = ordered.map((s) => s.html).join("\n");
  const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(template.title || ds.meta.name)}</title>
<style>
${toCssVars(ds, { selector: ":root" }).trim()}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
${template.css}
</style>
</head>
<body>
${body}
</body>
</html>
`;
  return finalizeDesignHtml(doc, ds);
}

/** Re-emit a single harvested component in a minimal, centered harness under `ds` (re-themed). */
export function emitComponent(c: HarvestedComponent, ds: DesignSystem): string {
  const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(c.type)} — ${esc(ds.meta.name)}</title>
<style>
${toCssVars(ds, { selector: ":root" }).trim()}
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 48px;
  background: var(--asa-color-bg); color: var(--asa-color-fg);
  font-family: var(--asa-typography-bodyFamily, system-ui, sans-serif); }
${c.css}
</style>
</head>
<body>
${c.html}
</body>
</html>
`;
  return finalizeDesignHtml(doc, ds);
}
