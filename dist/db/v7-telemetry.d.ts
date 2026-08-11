/**
 * Searchable Postgres index over immutable ASA v7 shadow artifacts.
 *
 * Object storage remains authoritative for the full PageDocument, HTML, screenshots, judge findings,
 * and repair evidence. These tables intentionally contain only bounded metadata needed for operational
 * comparison and corpus calibration. Prompts are represented by a digest, never copied into telemetry.
 */
import type { V7DistinctivenessMode, V7AuthorMode } from "../config.js";
import type { DistinctivenessAssessment } from "../core/v7/contracts.js";
import type { V7ShadowGenerationInput, V7ShadowGenerationResult } from "../core/v7/shadow-generation.js";
import type { V7VisualCandidateResult } from "../core/v7/visual-evidence.js";
import type { V7CalibrationSamples } from "../core/v7/calibration.js";
export type V7ShadowOutcome = "complete" | "rejected" | "failed" | "skipped";
export type V7ArtistryDecision = "unassessed" | "accepted" | "rejected";
export interface V7ShadowCostTelemetry {
    costUsd: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
}
export interface V7CandidateTelemetryRecord {
    candidateId: string;
    archetypeId: string;
    status: V7VisualCandidateResult["status"];
    staticScore: number;
    staticMinimumScore: number;
    staticPassed: boolean;
    signatureMoveId: string;
    compositionFingerprint: string;
    escapeCapabilityId: string | null;
    escapeCapabilityVersion: number | null;
    verifierScore: number | null;
    signatureLegibilityScore: number | null;
    genericityScore: number | null;
    minimumPairwiseDistance: number | null;
    captureCount: number;
    pairwiseDistances: Readonly<Record<string, number>>;
    findingCount: number;
}
export interface V7ComponentUsageRecord {
    component: string;
    componentVersion: number;
    variant: string;
    uses: number;
}
export interface V7ShadowTelemetryRecord {
    tenantId: string;
    runId: string;
    legacyDesignId: string;
    outcome: V7ShadowOutcome;
    artistryDecision: V7ArtistryDecision | null;
    failureReason: string | null;
    artifactManifestKey: string | null;
    artifactCreatedAt: string | null;
    documentId: string | null;
    pageKind: string | null;
    authoredArchetypeId: string | null;
    promptDigest: string;
    authorMode: V7AuthorMode;
    distinctivenessMode: V7DistinctivenessMode;
    latencyMs: number;
    repairCount: number;
    candidateCount: number;
    acceptedCandidateCount: number;
    eliminatedCandidateCount: number;
    pendingCandidateCount: number;
    visualAlgorithm: string | null;
    staticAssessment: DistinctivenessAssessment | null;
    cost: V7ShadowCostTelemetry | null;
    candidates: readonly V7CandidateTelemetryRecord[];
    components: readonly V7ComponentUsageRecord[];
}
export interface BuildV7ShadowTelemetryOptions {
    tenantId: string;
    authorMode: V7AuthorMode;
    distinctivenessMode: V7DistinctivenessMode;
    latencyMs: number;
    cost?: V7ShadowCostTelemetry;
}
/** Convert a shadow result into bounded, PII-minimized index rows. Disabled mode is deliberately absent. */
export declare function buildV7ShadowTelemetryRecord(input: V7ShadowGenerationInput, result: Exclude<V7ShadowGenerationResult, {
    status: "disabled";
}>, options: BuildV7ShadowTelemetryOptions): V7ShadowTelemetryRecord;
/** Idempotent boot schema; mirrored in schema.sql for deploy/migrate. */
export declare function ensureV7TelemetrySchema(): Promise<void>;
/** Replace one run and all of its normalized children atomically. Safe for retry after process recovery. */
export declare function upsertV7ShadowTelemetry(record: V7ShadowTelemetryRecord): Promise<void>;
export interface V7TelemetrySummary {
    windowDays: number;
    totals: {
        runs: number;
        complete: number;
        rejected: number;
        failed: number;
        skipped: number;
        accepted: number;
        unassessed: number;
    };
    averages: {
        latencyMs: number | null;
        costUsd: number | null;
        staticScore: number | null;
        verifierScore: number | null;
        signatureLegibilityScore: number | null;
        genericityScore: number | null;
        minimumPairwiseDistance: number | null;
        repairs: number | null;
    };
    costMeasuredRuns: number;
    byArchetype: Array<{
        archetypeId: string;
        candidates: number;
        accepted: number;
        eliminated: number;
        pending: number;
        averageStaticScore: number | null;
        averageVerifierScore: number | null;
        averageSignatureLegibilityScore: number | null;
        averageGenericityScore: number | null;
        averageMinimumPairwiseDistance: number | null;
        uniqueFingerprints: number;
        escapeCapabilityUses: number;
    }>;
    componentUsage: Array<{
        component: string;
        componentVersion: number;
        runs: number;
        uses: number;
    }>;
    recent: Array<Record<string, unknown>>;
}
export interface V7DesignRunTelemetry {
    runId: string;
    legacyDesignId: string;
    outcome: V7ShadowOutcome;
    artistryDecision: V7ArtistryDecision | null;
    failureReason: string | null;
    artifactManifestKey: string | null;
    archetypeId: string | null;
    pageKind: string | null;
    latencyMs: number;
    costUsd: number | null;
    repairCount: number;
    createdAt: string;
}
/** Latest shadow/direct run for one owned v6 design. Artifact storage remains authoritative. */
export declare function readV7RunForLegacyDesign(tenantId: string, legacyDesignId: string): Promise<V7DesignRunTelemetry | null>;
/** Inventory every immutable run linked to a design, including rejected refinements and publication history. */
export declare function listV7RunIdsForLegacyDesign(tenantId: string, legacyDesignId: string): Promise<string[]>;
/** Delete only metadata after the corresponding object prefixes have been successfully erased. */
export declare function purgeV7MetadataForLegacyDesign(tenantId: string, legacyDesignId: string): Promise<void>;
/** Tenant-scoped comparison view used by the v7 operations dashboard. */
export declare function readV7TelemetrySummary(tenantId: string, options?: {
    windowDays?: number;
    recentLimit?: number;
}): Promise<V7TelemetrySummary>;
/** Raw, bounded telemetry export for the source-controlled calibration corpus. No prompt text leaves core. */
export declare function readV7CalibrationSamples(tenantId: string, promptDigests: readonly string[], options?: {
    windowDays?: number;
}): Promise<V7CalibrationSamples>;
//# sourceMappingURL=v7-telemetry.d.ts.map