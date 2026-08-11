import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage, v7BodyFontFamily, validateRenderableAssets, } from "./renderer-preact.js";
/** Server-side convenience boundary. Kept outside the hydration renderer to avoid bundling the compiler. */
export function renderPageDocument(input, ds, options = {}) {
    const compiled = compilePageDocument(input, { bodyFamily: v7BodyFontFamily(ds), ...(ds.layout ? { layoutStructure: ds.layout } : {}) });
    if (!compiled.ok || !compiled.page)
        return { ok: false, diagnostics: compiled.diagnostics };
    const assets = options.assets ?? [];
    const assetDiagnostics = validateRenderableAssets(compiled.page, assets);
    if (assetDiagnostics.length > 0)
        return { ok: false, diagnostics: [...compiled.diagnostics, ...assetDiagnostics] };
    return { ok: true, rendered: renderCompiledPage(compiled.page, ds, assets), diagnostics: compiled.diagnostics };
}
//# sourceMappingURL=render-page-document.js.map