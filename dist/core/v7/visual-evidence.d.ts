import type { DistinctivenessAssessment, VisualDistinctivenessAssessment, VisualDistinctivenessEvidence } from "./contracts.js";
import { type V7GlyphBoundsReport } from "./glyph-bounds.js";
import { type V7LayoutAlignmentReport } from "./layout-alignment.js";
export type V7VisualViewportId = "narrow" | "medium" | "wide";
export interface V7VisualViewport {
    id: V7VisualViewportId;
    width: number;
    height: number;
}
export declare const V7_VISUAL_VIEWPORTS: readonly V7VisualViewport[];
export interface V7VisualCandidate {
    candidateId: string;
    archetypeId: string;
    registerId?: string;
    html: string;
    staticAssessment: DistinctivenessAssessment;
    verifierRubric: readonly string[];
}
export interface V7CapturedViewport {
    viewport: V7VisualViewport;
    png: Buffer;
    /** Complete page evidence for audit/replay; the fixed viewport PNG remains the distance input. */
    fullPagePng?: Buffer;
    evidenceNodes?: readonly V7CapturedEvidenceNode[];
    /** Every direct PageDocument node, used to build auditable whole-page review packets. */
    reviewSections?: readonly V7CapturedEvidenceNode[];
    /** Deterministic pre-capture glyph-ink and overlap inspection. Findings must be empty. */
    glyphBounds?: V7GlyphBoundsReport;
    /** Governed column-baseline and heading/body flow inspection. Findings must be empty. */
    layoutAlignment?: V7LayoutAlignmentReport;
}
export interface V7CapturedEvidenceNode {
    nodeId: string;
    png: Buffer;
}
export interface V7CapturedCandidate {
    candidateId: string;
    archetypeId: string;
    registerId?: string;
    captures: readonly V7CapturedViewport[];
}
export interface V7VisualJudgement {
    verifierScore: number;
    signatureLegibilityScore: number;
    genericityScore: number;
    /** Rubric-v2 calibration dimensions. Optional only for immutable rubric-v1 evidence. */
    hierarchyUsabilityScore?: number;
    responsiveCoherenceScore?: number;
    /** Model recommendation for calibration; source-controlled Phase 3 policy remains authoritative. */
    releaseRecommendation?: boolean;
    findings: readonly V7VisualFinding[];
    provenance?: V7VisualJudgeProvenance;
}
export interface V7VisualJudgeProvenance {
    judgeKind: "model" | "human";
    provider: string;
    modelId: string;
    api: string;
    rubricVersion: 1 | 2;
    promptDigest: string;
    judgedAt: string;
}
export interface V7VisualFinding {
    category: "signature" | "genericity" | "composition" | "responsive";
    severity: "major" | "minor";
    message: string;
    evidenceNodeIds: readonly string[];
    viewports: readonly V7VisualViewportId[];
    suggestedAction: "adjust_variant" | "adjust_props" | "move_node" | "revise_composition";
}
export interface V7VisualJudgementInput {
    candidate: V7VisualCandidate;
    captures: readonly V7CapturedViewport[];
    pairwiseArchetypeDistance: Readonly<Record<string, number>>;
}
export type V7VisualBatchJudge = (inputs: readonly V7VisualJudgementInput[]) => Promise<ReadonlyMap<string, V7VisualJudgement>>;
export interface V7VisualJudge {
    (input: V7VisualJudgementInput): Promise<V7VisualJudgement>;
    /** Optional cost-optimized path. It must return one independent judgement for every input ID. */
    batch?: V7VisualBatchJudge;
}
export type V7CandidateCapturer = (candidates: readonly V7VisualCandidate[], viewports: readonly V7VisualViewport[]) => Promise<readonly V7CapturedCandidate[]>;
export interface V7CaptureEvidence {
    viewport: V7VisualViewportId;
    width: number;
    height: number;
    digest: string;
    bytes: number;
    fullPage?: V7CaptureImageEvidence;
    evidenceNodes?: readonly (V7CaptureImageEvidence & {
        nodeId: string;
    })[];
}
export interface V7CaptureImageEvidence {
    width: number;
    height: number;
    digest: string;
    bytes: number;
}
export interface V7PairwiseMeasurement {
    archetypeId: string;
    /** Strict aggregation: the least-distinct responsive view is the candidate's distance. */
    distance: number;
    byViewport: Readonly<Record<V7VisualViewportId, number>>;
}
export type V7VisualCandidateStatus = "pending_judgement" | "accepted" | "eliminated";
export interface V7VisualCandidateResult {
    candidateId: string;
    archetypeId: string;
    registerId?: string;
    status: V7VisualCandidateStatus;
    staticAssessment: DistinctivenessAssessment;
    captures: readonly V7CaptureEvidence[];
    pairwise: readonly V7PairwiseMeasurement[];
    judgement?: V7VisualJudgement;
    evidence?: VisualDistinctivenessEvidence;
    assessment?: VisualDistinctivenessAssessment;
}
export interface V7RenderedDistinctivenessReport {
    schemaVersion: 1 | 2 | 3;
    algorithm: "asa-structural-distance-v1";
    viewports: readonly V7VisualViewport[];
    candidates: readonly V7VisualCandidateResult[];
    acceptedCandidateIds: readonly string[];
    eliminatedCandidateIds: readonly string[];
    pendingCandidateIds: readonly string[];
    /** Comparison foils whose reprojection could not be captured; they lose by absence. */
    forfeitedCandidates?: readonly {
        candidateId: string;
        reason: string;
    }[];
}
/** Runtime guard for direct persistence callers and immutable artifact reads. */
export declare function isV7RenderedDistinctivenessReport(value: unknown): value is V7RenderedDistinctivenessReport;
/**
 * A bounded perceptual distance designed for archetype comparison, not screenshot regression.
 * Structural edge displacement owns 82% of the score, so a palette swap alone cannot clear the
 * product's 0.20 distinctiveness threshold. Tone and chroma catch meaningful surface divergence.
 */
export declare function structuralImageDistance(left: Buffer, right: Buffer): Promise<number>;
export interface V7CandidateCaptureOptions {
    /**
     * Permit hatched authored-fallback media in an ONLINE capture. Only for deliberate
     * authoring-stage captures; release captures must never set this.
     */
    allowUnboundMedia?: boolean;
    /**
     * Decide what a candidate's capture failure means. The default rethrows — the historical
     * fail-closed contract, right for packets and smokes where every candidate is a real page. The
     * distinctiveness tournament passes a handler that forfeits comparison FOILS instead: a
     * reprojection that cannot render cleanly loses by absence, it does not abort the authored page's
     * run. Twenty-six standalone runs failed to complete before this distinction existed.
     */
    onCandidateError?: (candidateId: string, error: Error) => "forfeit" | "rethrow";
}
/** Capture every candidate in one isolated browser using fixed viewports and frozen motion. */
export declare function captureVisualCandidates(candidates: readonly V7VisualCandidate[], viewports?: readonly V7VisualViewport[], options?: V7CandidateCaptureOptions): Promise<readonly V7CapturedCandidate[]>;
/** Strict localhost smoke capturer: any HTTP(S) attempt fails before a screenshot can be accepted. */
export declare function captureVisualCandidatesOffline(candidates: readonly V7VisualCandidate[], viewports?: readonly V7VisualViewport[], options?: V7CandidateCaptureOptions): Promise<readonly V7CapturedCandidate[]>;
/** Provider-free mechanical sweep without materializing full-page and per-section review evidence. */
export declare function inspectVisualCandidatesOffline(candidates: readonly V7VisualCandidate[], viewports?: readonly V7VisualViewport[], options?: V7CandidateCaptureOptions): Promise<readonly V7CapturedCandidate[]>;
export declare function isV7VisualFinding(finding: unknown): finding is V7VisualFinding;
export declare function isV7VisualJudgement(value: unknown): value is V7VisualJudgement;
export declare function isV7VisualJudgeProvenance(value: unknown): value is V7VisualJudgeProvenance;
/**
 * Measure a bounded candidate set and apply Phase 3 only when a real visual judge is present.
 * Without a judge the report is useful shadow telemetry, but its status is explicitly pending and
 * cannot enter ranking or acceptance.
 */
export declare function evaluateRenderedDistinctiveness(candidates: readonly V7VisualCandidate[], options?: {
    capture?: V7CandidateCapturer;
    judge?: V7VisualJudge;
    onCaptured?: (captured: readonly V7CapturedCandidate[]) => void | Promise<void>;
    /**
     * The authored candidate's id. When set, a comparison foil whose capture fails FORFEITS the
     * tournament (it is dropped from the field and recorded) instead of aborting the run; the
     * authored candidate itself stays fail-closed. Without it, every capture failure rethrows —
     * the packet/smoke contract, where every candidate is a real page.
     */
    requiredCandidateId?: string;
}): Promise<V7RenderedDistinctivenessReport>;
/** Ranking is a separate concern and can consume only candidates that passed Phase 3. */
export declare function phase3AcceptedCandidateIds(report: V7RenderedDistinctivenessReport): readonly string[];
//# sourceMappingURL=visual-evidence.d.ts.map