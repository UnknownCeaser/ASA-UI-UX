import type { ArchetypeProfile, ArtistryCapabilityDefinition, ArtistryIntent, CompiledEscapeFragment, CompiledNode, Diagnostic, DistinctivenessAssessment, PageDocument, PageNode, VisualDistinctivenessAssessment, VisualDistinctivenessEvidence } from "./contracts.js";
import type { HarvestedTemplate } from "../harvest/types.js";
/**
 * Identity-free fingerprint of the ordered component tree and the variants the AUTHOR chose within
 * it. Two pages that inherit everything collide by design — that collision is the finding.
 */
export declare function createCompositionFingerprint(nodes: readonly CompiledNode[]): string;
export declare class ArtistryCapabilityCatalog {
    #private;
    constructor(definitions?: readonly ArtistryCapabilityDefinition[]);
    get(id: string, version: number): ArtistryCapabilityDefinition | undefined;
    list(): readonly ArtistryCapabilityDefinition[];
}
/** Production is fail-closed: promoted capabilities must be injected by the owning catalog. */
export declare const EMPTY_ARTISTRY_CAPABILITY_CATALOG: ArtistryCapabilityCatalog;
export interface FragmentSanitizationResult {
    ok: boolean;
    findings: readonly string[];
}
/**
 * Fail-closed sanitization of a governed fragment. This is an allowlist, not a blocklist: anything
 * not explicitly permitted is a finding, so an unanticipated construction is rejected rather than
 * silently admitted. A fragment that produces any finding never reaches a compiled page.
 */
export declare function sanitizeArtistryFragment(html: string, css: string): FragmentSanitizationResult;
/**
 * Telemetry's view of an escape, so BOTH rungs are countable in the existing columns without a
 * schema migration. Counting escapes is the point: thirteen rounds counted refusals and never once
 * counted how often an author had to leave the system.
 */
export declare function escapeTelemetryRef(escape: DistinctivenessAssessment["escapeHatch"]): {
    id: string | null;
    version: number | null;
};
/** Digest over the sanitized payload, pinned into the compiled page so a fragment is traceable. */
export declare function artistryFragmentDigest(html: string, css: string): string;
/**
 * The return path — an authored fragment that shipped becomes a CANDIDATE others could reuse.
 *
 * This is what closes the ladder into a loop. Before Rung 4 the escape hatch could only spend
 * capabilities the catalog already held, so the vocabulary could never grow from use: an author's
 * best work stayed on one page. A fragment that survived sanitization, the gates and capture is
 * evidence, and evidence is what promotion should be argued from.
 *
 * Deliberately `status: "experimental"`. Promotion stays a decision a person or a board makes — this
 * function makes the case, it does not grant it. Compatibility is scoped to the archetype and target
 * component it actually shipped against, because that is all the evidence covers.
 */
export declare function artistryCapabilityFromAuthoredEscape(fragment: CompiledEscapeFragment, options: {
    archetypeId: string;
    targetComponent: string;
    owner: string;
    description: string;
    registerId?: string;
}): ArtistryCapabilityDefinition;
/** The sole automated bridge from harvest evidence into the governed artistry capability catalog. */
export declare function artistryCapabilityFromApprovedHarvest(template: HarvestedTemplate, allowedTargetComponents: readonly string[], owner: string): ArtistryCapabilityDefinition;
/**
 * Resolves an approved escape hatch into a renderable fragment at compile time, or returns undefined
 * so the target renders as an ordinary governed node. Every rejection path is silent-by-design and
 * safe: the document's required `fallbackNodeId` guarantees the page carries the same information
 * whether or not the fragment renders.
 */
export interface EscapeFragmentResolution {
    fragment?: CompiledEscapeFragment;
    /**
     * Set when an approved capability was refused on integrity grounds. Governance refusals (status,
     * archetype/register, target component) are already hard compile errors from assessDistinctiveness;
     * integrity refusals fall back to the governed node, but must never do so silently — a tampered or
     * unsafe catalog is an operational fault that has to surface somewhere.
     */
    finding?: string;
}
export declare function resolveEscapeFragment(document: PageDocument, assessment: DistinctivenessAssessment, capabilities: ArtistryCapabilityCatalog): EscapeFragmentResolution;
export interface DistinctivenessGateResult {
    assessment: DistinctivenessAssessment;
    diagnostics: Diagnostic[];
}
export declare function assessDistinctiveness(document: PageDocument, compiledNodes: readonly CompiledNode[], profile: ArchetypeProfile, capabilities?: ArtistryCapabilityCatalog): DistinctivenessGateResult;
export declare function createDefaultArtistryIntent(archetypeId: string, nodes: readonly PageNode[], registerId?: string): ArtistryIntent;
export interface VisualDistinctivenessGateResult {
    assessment: VisualDistinctivenessAssessment;
    diagnostics: Diagnostic[];
}
/** Phase 3 gate. Measurements come from the browser/visual verifier; this policy owns acceptance. */
export declare function assessVisualDistinctiveness(staticAssessment: DistinctivenessAssessment, evidence: VisualDistinctivenessEvidence): VisualDistinctivenessGateResult;
//# sourceMappingURL=artistry.d.ts.map