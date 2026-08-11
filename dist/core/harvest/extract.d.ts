/**
 * Harvest extractor — agent HTML → the structural IR. Dependency-free (a balanced-tag scanner over the
 * `data-asa-section` markers finalize already stamps, plus regex component signals — the same
 * regex-first discipline as layoutFingerprint). Deterministic.
 */
import type { DesignSystem } from "../design-system/types.js";
import type { HarvestedTemplate, SectionRole, ComponentType } from "./types.js";
interface RawSection {
    index: number;
    tag: string;
    start: number;
    end: number;
    outer: string;
}
/** Find the index just past the tag's matching close, from its opening `<tag …>` at `openStart`. */
export declare function matchingClose(html: string, openStart: number, tag: string): number;
/** Every stamped structural element with its byte range + outer html. */
export declare function sliceSections(html: string): RawSection[];
/** Keep the TOP-LEVEL content sections: drop `<main>` wrappers and unwrap them (a section whose only
 *  stamped ancestor is a `main` is still top-level). Sorted in source order. */
export declare function selectSections(all: RawSection[]): RawSection[];
/** Classify a section's role from its tag + contents. Heuristic, deterministic, closed-vocab. */
export declare function classifyRole(tag: string, outer: string): SectionRole;
/** Recognize the component types present (micro layout — the leaves). */
export declare function recognizeComponents(outer: string): ComponentType[];
/** Pull every <style> block, and strip the source identity's `:root { --asa-* }` (the emitter supplies
 *  a fresh one) so re-theming isn't shadowed by the harvested page's own vars. */
export declare function extractCss(html: string): string;
/** Rebind the source palette's LITERAL hexes to `var(--asa-color-*)` so the fragment re-themes under
 *  any identity. (ASA pages are mostly token-bound already; this catches the residual literals.) */
export declare function tokenBind(text: string, ds: DesignSystem): string;
/**
 * Harvest a design's HTML into the reusable structural IR. `ds` is the identity it was generated under
 * (drives the token-binding). Pure + deterministic — the (optional) LLM classify would live upstream.
 */
export declare function harvestTemplate(html: string, ds: DesignSystem, opts: {
    id: string;
    sourceDesignId?: string;
}): HarvestedTemplate;
export {};
//# sourceMappingURL=extract.d.ts.map