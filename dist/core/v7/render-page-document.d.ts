import type { Diagnostic } from "./contracts.js";
import { type RenderableDesignSystem, type RenderableV7Asset, type RenderedV7Page } from "./renderer-preact.js";
export type RenderPageDocumentResult = {
    ok: true;
    rendered: RenderedV7Page;
    diagnostics: Diagnostic[];
} | {
    ok: false;
    diagnostics: Diagnostic[];
};
/** Server-side convenience boundary. Kept outside the hydration renderer to avoid bundling the compiler. */
export declare function renderPageDocument(input: unknown, ds: RenderableDesignSystem, options?: {
    assets?: readonly RenderableV7Asset[];
}): RenderPageDocumentResult;
//# sourceMappingURL=render-page-document.d.ts.map