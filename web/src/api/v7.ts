import { asaFetch, del, getJson, postJson } from "./client";

export interface V7RunView {
  runId: string;
  outcome: "complete" | "rejected" | "failed" | "skipped";
  artistryDecision: "unassessed" | "accepted" | "rejected" | null;
  failureReason: string | null;
  latencyMs: number;
  costUsd: number | null;
  repairCount: number;
  createdAt: string;
}

export interface V7PublicationView {
  publicationId: string;
  runId: string;
  publishedAt: string;
  publishedBy: string;
}

export interface V7FindingView {
  category?: string;
  severity?: string;
  message?: string;
  viewports?: string[];
}

export interface V7ReadyComparison {
  state: "ready";
  designId: string;
  activeSource: "v6" | "v7";
  run: V7RunView;
  publication: V7PublicationView | null;
  artifact: {
    document: {
      id: string;
      title: string;
      kind: string;
      archetypeId: string;
      componentCount: number;
      catalogDigest: string;
    };
    artistry: {
      decision: "unassessed" | "accepted" | "rejected";
      publishable: boolean;
      blockers: string[];
      static: {
        score: number;
        minimumScore: number;
        passed: boolean;
        signatureMoveId: string;
        compositionFingerprint: string;
      };
      rendered: null | {
        candidateId: string;
        status: "pending_judgement" | "accepted" | "eliminated";
        verifierScore: number | null;
        signatureLegibilityScore: number | null;
        genericityScore: number | null;
        minimumPairwiseDistance: number | null;
        findings: Array<string | V7FindingView>;
      };
      repairs: Array<{
        iteration: number;
        summary: string;
        targetNodeIds: string[];
        operationCount: number;
        findings: V7FindingView[];
      }>;
    };
  };
}

export type V7Comparison = V7ReadyComparison | {
  state: "pending" | "failed";
  designId: string;
  activeSource: "v6" | "v7";
  run?: V7RunView;
  publication: V7PublicationView | null;
};

export function getV7Comparison(designId: string): Promise<V7Comparison> {
  return getJson<V7Comparison>(`/v7/designs/${designId}`);
}

export async function getV7PreviewBlobUrl(designId: string, source: "v6" | "v7"): Promise<string> {
  const suffix = source === "v6" ? "/v6-preview" : "/preview";
  const response = await asaFetch(`/v7/designs/${designId}${suffix}`);
  if (!response.ok) throw new Error(`Could not load the ${source} preview (HTTP ${response.status})`);
  return URL.createObjectURL(new Blob([await response.text()], { type: "text/html" }));
}

export function publishV7Design(designId: string): Promise<{ activeSource: "v7"; publication: V7PublicationView }> {
  return postJson(`/v7/designs/${designId}/publish`, {});
}

export function revertV7Design(designId: string): Promise<void> {
  return del(`/v7/designs/${designId}/publish`);
}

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
  componentUsage: Array<{ component: string; componentVersion: number; runs: number; uses: number }>;
  recent: Array<{
    runId: string;
    legacyDesignId: string;
    outcome: "complete" | "rejected" | "failed" | "skipped";
    artistryDecision: "unassessed" | "accepted" | "rejected" | null;
    failureReason: string | null;
    archetypeId: string | null;
    pageKind: string | null;
    latencyMs: number;
    costUsd: number | null;
    repairCount: number;
    createdAt: string;
  }>;
}

export function getV7Telemetry(days = 30, limit = 25): Promise<V7TelemetrySummary> {
  return getJson<V7TelemetrySummary>(`/v7/telemetry?days=${days}&limit=${limit}`);
}
