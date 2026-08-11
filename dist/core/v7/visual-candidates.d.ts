import type { DesignSystem } from "../design-system/types.js";
import type { PageDocument } from "./contracts.js";
import { type RenderableV7Asset } from "./renderer-preact.js";
import type { V7VisualCandidate } from "./visual-evidence.js";
export interface PreparedV7VisualCandidate extends V7VisualCandidate {
    document: PageDocument;
    designSystem: DesignSystem;
}
export interface PreparedV7VisualCandidateSet {
    currentCandidateId: string;
    candidates: readonly PreparedV7VisualCandidate[];
}
/**
 * Reproject one semantic document through every supported identity. The authored candidate
 * remains untouched; sibling projections discard explicit variants so each archetype's governed
 * recipes, not incompatible source choices, determine its composition.
 */
export declare function prepareV7VisualCandidateSet(document: PageDocument, prompt: string, currentDesignSystem: DesignSystem, assets?: readonly RenderableV7Asset[]): PreparedV7VisualCandidateSet;
//# sourceMappingURL=visual-candidates.d.ts.map