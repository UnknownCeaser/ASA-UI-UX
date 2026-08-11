import { type ObjectStore } from "../../storage/index.js";
import { type CatalogLockfile, type CompiledPage, type Diagnostic, type PageDocument } from "./contracts.js";
import type { IntentPlan } from "./intent.js";
import type { RenderableV7Asset, RenderedV7Page } from "./renderer-preact.js";
import type { LayoutStructure } from "../design-system/types.js";
import { type V7CapturedCandidate, type V7RenderedDistinctivenessReport, type V7VisualViewportId } from "./visual-evidence.js";
import { type V7ArtistryRepairRecord } from "./artistry-repair.js";
import { type V7AuthorshipEvidence } from "./authorship.js";
export declare function canonicalV7Json(value: unknown): string;
export declare function v7Sha256(value: string | Buffer): string;
export interface V7ArtifactObjectRef {
    key: string;
    digest: string;
    bytes: number;
    contentType: string;
}
export interface V7ArtifactProvenance {
    schemaVersion: 1 | 2 | 3 | 4;
    runId: string;
    createdAt: string;
    source: {
        mode: "shadow" | "direct";
        legacyDesignId?: string;
        /** Immutable lineage for document-native refinements. */
        parentRunId?: string;
        refinementTurnDigest?: string;
        targetNodeId?: string;
    };
    engine: {
        compilerVersion: 1;
        renderer: "preact-ssr";
        rendererVersion: 1;
    };
    documentId: string;
    identity: PageDocument["identity"];
    style?: PageDocument["style"];
    registerProfileDigest?: string;
    selectionEvidence?: {
        source: PageDocument["style"]["selectionSource"];
        fallbackRegisterId?: string;
        committedRegisterId: string;
        shortlist: readonly {
            registerId: string;
            score: number;
            reasons: readonly string[];
        }[];
    };
    catalogDigest: string;
    inputs: {
        document: string;
        intent: string;
        assets: string;
    };
    outputs: {
        compiled: string;
        html: string;
        artistry?: string;
        captures?: string;
    };
    authoring?: {
        summary: string;
        toolCalls: Array<{
            name: string;
            args: unknown;
        }>;
        /** Cryptographically binds the pre-agent baseline, accepted mutations, and final document. */
        evidence?: V7AuthorshipEvidence;
    };
}
export interface V7ArtifactManifest {
    schemaVersion: 1 | 2 | 3 | 4;
    status: "complete";
    runId: string;
    tenantId: string;
    createdAt: string;
    documentId: string;
    catalogDigest: string;
    objects: {
        document: V7ArtifactObjectRef;
        intent: V7ArtifactObjectRef;
        compiled: V7ArtifactObjectRef;
        catalog: V7ArtifactObjectRef;
        assets: V7ArtifactObjectRef;
        provenance: V7ArtifactObjectRef;
        html: V7ArtifactObjectRef;
        artistry?: V7ArtifactObjectRef;
        captures?: V7ArtifactObjectRef;
    };
}
export interface V7ArtifactCaptureEntry {
    candidateId: string;
    archetypeId: string;
    viewport: V7VisualViewportId;
    kind: "viewport" | "full-page" | "evidence-node";
    nodeId?: string;
    width: number;
    height: number;
    object: V7ArtifactObjectRef;
}
export interface V7ArtifactCaptureIndex {
    schemaVersion: 1;
    entries: readonly V7ArtifactCaptureEntry[];
}
export interface V7ArtifactArtistry {
    schemaVersion: 1;
    decision?: "unassessed" | "accepted" | "rejected";
    static: CompiledPage["distinctiveness"];
    rendered: V7RenderedDistinctivenessReport | null;
    repairs?: readonly V7ArtistryRepairRecord[];
}
export interface PersistV7ArtifactInput {
    runId: string;
    document: PageDocument;
    intent: IntentPlan;
    rendered: RenderedV7Page;
    assets?: readonly RenderableV7Asset[];
    source?: V7ArtifactProvenance["source"];
    authoring?: V7ArtifactProvenance["authoring"];
    visualDistinctiveness?: V7RenderedDistinctivenessReport;
    visualCaptures?: readonly V7CapturedCandidate[];
    artistryRepairs?: readonly V7ArtistryRepairRecord[];
    artistryDecision?: "unassessed" | "accepted" | "rejected";
    layoutStructure?: LayoutStructure;
    selectionEvidence?: V7ArtifactProvenance["selectionEvidence"];
}
export interface PersistV7ArtifactOptions {
    store?: ObjectStore;
    tenantId?: string;
    now?: () => Date;
}
export interface PersistedV7Artifact {
    manifest: V7ArtifactManifest;
    manifestKey: string;
    compiled: CompiledPage;
    provenance: V7ArtifactProvenance;
}
/**
 * Persist a reproducible v7 bundle. Data objects are written first and `manifest.json` last; readers
 * therefore never treat a partially-written run as complete. Failed writes are cleaned up best-effort.
 */
export declare function persistV7Artifact(input: PersistV7ArtifactInput, options?: PersistV7ArtifactOptions): Promise<PersistedV7Artifact>;
export interface LoadedV7Artifact {
    manifest: V7ArtifactManifest;
    document: PageDocument;
    intent: IntentPlan;
    compiled: CompiledPage;
    catalog: CatalogLockfile;
    assets: RenderableV7Asset[];
    provenance: V7ArtifactProvenance;
    html: string;
    artistry: V7ArtifactArtistry;
    captures: V7ArtifactCaptureIndex | null;
}
export type LoadV7ArtifactResult = {
    ok: true;
    artifact: LoadedV7Artifact;
    diagnostics: [];
} | {
    ok: false;
    diagnostics: Diagnostic[];
};
/** Load only committed bundles and verify every byte against the manifest before parsing it. */
export declare function loadV7Artifact(runId: string, options?: Pick<PersistV7ArtifactOptions, "store" | "tenantId">): Promise<LoadV7ArtifactResult>;
/**
 * Explicit erasure boundary for user-requested design deletion. Normal generation/refinement code has
 * no delete path; this removes every object below one verified tenant/run prefix and nothing else.
 */
export declare function purgeV7ArtifactRun(runId: string, options?: Pick<PersistV7ArtifactOptions, "store" | "tenantId">): Promise<number>;
//# sourceMappingURL=artifacts.d.ts.map