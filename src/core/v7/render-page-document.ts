import type { Diagnostic } from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import {
  renderCompiledPage,
  v7BodyFontFamily,
  validateRenderableAssets,
  type RenderableDesignSystem,
  type RenderableV7Asset,
  type RenderedV7Page,
} from "./renderer-preact.js";

export type RenderPageDocumentResult =
  | { ok: true; rendered: RenderedV7Page; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };

/** Server-side convenience boundary. Kept outside the hydration renderer to avoid bundling the compiler. */
export function renderPageDocument(
  input: unknown,
  ds: RenderableDesignSystem,
  options: { assets?: readonly RenderableV7Asset[] } = {},
): RenderPageDocumentResult {
  const compiled = compilePageDocument(input, { bodyFamily: v7BodyFontFamily(ds), ...(ds.layout ? { layoutStructure: ds.layout } : {}) });
  if (!compiled.ok || !compiled.page) return { ok: false, diagnostics: compiled.diagnostics };
  const assets = options.assets ?? [];
  const assetDiagnostics = validateRenderableAssets(compiled.page, assets);
  if (assetDiagnostics.length > 0) return { ok: false, diagnostics: [...compiled.diagnostics, ...assetDiagnostics] };
  return { ok: true, rendered: renderCompiledPage(compiled.page, ds, assets), diagnostics: compiled.diagnostics };
}
