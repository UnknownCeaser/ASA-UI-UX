import type { DesignSystem } from "../design-system/types.js";
import type { JobCostMeter } from "../generation/cost-meter.js";
import { type AvailableAuthoringAsset, type RunAuthoringAgent } from "./authoring-session.js";
import type { PageDocument } from "./contracts.js";
import type { IntentPlan } from "./intent.js";
import type { RenderableV7Asset } from "./renderer-preact.js";
import { evaluateRenderedDistinctiveness, type V7CapturedCandidate, type V7RenderedDistinctivenessReport, type V7VisualCandidateResult, type V7VisualFinding, type V7VisualJudge } from "./visual-evidence.js";
export interface V7ArtistryRepairRecord {
    schemaVersion: 1;
    iteration: number;
    targetNodeIds: readonly string[];
    findings: readonly V7VisualFinding[];
    operations: readonly {
        name: string;
        args: unknown;
    }[];
    summary: string;
    beforeDocumentDigest: string;
    afterDocumentDigest: string;
}
export interface V7ArtistryRepairResult {
    document: PageDocument;
    record: V7ArtistryRepairRecord;
    changed: boolean;
}
export interface RepairPageDocumentOptions {
    document: PageDocument;
    intent: IntentPlan;
    findings: readonly V7VisualFinding[];
    iteration: number;
    assets?: readonly AvailableAuthoringAsset[];
    maxToolCalls?: number;
    meter?: JobCostMeter;
}
export declare function v7ArtistryDocumentDigest(document: PageDocument): string;
export declare function isV7ArtistryRepairRecord(value: unknown): value is V7ArtistryRepairRecord;
/** One bounded repair turn. The agent receives no HTML and can mutate only declared evidence nodes. */
export declare function repairPageDocument(options: RepairPageDocumentOptions, deps?: {
    runAgent?: RunAuthoringAgent;
}): Promise<V7ArtistryRepairResult>;
export interface V7DistinctivenessRepairLoopResult {
    document: PageDocument;
    report: V7RenderedDistinctivenessReport;
    currentCandidate: V7VisualCandidateResult;
    repairs: readonly V7ArtistryRepairRecord[];
    exhausted: boolean;
    stalled: boolean;
    captures: readonly V7CapturedCandidate[];
}
export interface V7DistinctivenessRepairLoopOptions {
    document: PageDocument;
    intent: IntentPlan;
    prompt: string;
    designSystem: DesignSystem;
    assets?: readonly RenderableV7Asset[];
    authoringAssets?: readonly AvailableAuthoringAsset[];
    judge?: V7VisualJudge;
    maxIterations?: number;
    maxToolCallsPerRepair?: number;
    meter?: JobCostMeter;
}
export interface V7DistinctivenessRepairLoopDeps {
    evaluateVisual?: typeof evaluateRenderedDistinctiveness;
    repair?: typeof repairPageDocument;
    runAgent?: RunAuthoringAgent;
}
/** Render → judge → targeted repair → rerender, with a hard iteration cap and no HTML mutation. */
export declare function runV7DistinctivenessRepairLoop(options: V7DistinctivenessRepairLoopOptions, deps?: V7DistinctivenessRepairLoopDeps): Promise<V7DistinctivenessRepairLoopResult>;
//# sourceMappingURL=artistry-repair.d.ts.map