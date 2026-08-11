/**
 * Searchable Postgres index over immutable ASA v7 shadow artifacts.
 *
 * Object storage remains authoritative for the full PageDocument, HTML, screenshots, judge findings,
 * and repair evidence. These tables intentionally contain only bounded metadata needed for operational
 * comparison and corpus calibration. Prompts are represented by a digest, never copied into telemetry.
 */

import { createHash } from "node:crypto";
import { getPool } from "./client.js";
import type { V7DistinctivenessMode, V7AuthorMode } from "../config.js";
import type { CompiledNode, DistinctivenessAssessment } from "../core/v7/contracts.js";
import { escapeTelemetryRef } from "../core/v7/artistry.js";
import type { V7ShadowGenerationInput, V7ShadowGenerationResult } from "../core/v7/shadow-generation.js";
import type { V7VisualCandidateResult } from "../core/v7/visual-evidence.js";
import { v7PromptDigest } from "../core/v7/calibration-corpus.js";
import type {
  V7CalibrationCandidateSample,
  V7CalibrationRunSample,
  V7CalibrationSamples,
} from "../core/v7/calibration.js";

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

function fallbackRunId(legacyDesignId: string): string {
  const normalized = legacyDesignId.replace(/[^A-Za-z0-9_-]/g, "_");
  const digest = createHash("sha256").update(legacyDesignId).digest("hex").slice(0, 12);
  if (!normalized) return `v7_${digest}`;
  if (normalized === legacyDesignId && normalized.length <= 125) return `v7_${normalized}`;
  return `v7_${normalized.slice(0, 108)}_${digest}`;
}

function boundedReason(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 2_000) || "unknown";
}

function minimumPairwise(candidate: V7VisualCandidateResult): number | null {
  if (candidate.assessment) return candidate.assessment.minimumPairwiseDistance;
  if (candidate.pairwise.length === 0) return null;
  return Math.min(...candidate.pairwise.map((measurement) => measurement.distance));
}

function candidateTelemetry(candidate: V7VisualCandidateResult): V7CandidateTelemetryRecord {
  const scores = candidate.judgement ?? candidate.evidence;
  return {
    candidateId: candidate.candidateId,
    archetypeId: candidate.archetypeId,
    status: candidate.status,
    staticScore: candidate.staticAssessment.score,
    staticMinimumScore: candidate.staticAssessment.minimumScore,
    staticPassed: candidate.staticAssessment.passed,
    signatureMoveId: candidate.staticAssessment.signatureMoveId,
    compositionFingerprint: candidate.staticAssessment.compositionFingerprint,
    escapeCapabilityId: escapeTelemetryRef(candidate.staticAssessment.escapeHatch).id,
    escapeCapabilityVersion: escapeTelemetryRef(candidate.staticAssessment.escapeHatch).version,
    verifierScore: scores?.verifierScore ?? null,
    signatureLegibilityScore: scores?.signatureLegibilityScore ?? null,
    genericityScore: scores?.genericityScore ?? null,
    minimumPairwiseDistance: minimumPairwise(candidate),
    captureCount: candidate.captures.length,
    pairwiseDistances: Object.fromEntries(candidate.pairwise.map((measurement) => [measurement.archetypeId, measurement.distance])),
    findingCount: candidate.judgement?.findings.length ?? candidate.assessment?.findings.length ?? 0,
  };
}

function componentUsage(nodes: readonly CompiledNode[]): V7ComponentUsageRecord[] {
  const counts = new Map<string, V7ComponentUsageRecord>();
  const visit = (node: CompiledNode): void => {
    const key = `${node.component}\u0000${node.componentVersion}\u0000${node.variant}`;
    const current = counts.get(key);
    if (current) current.uses += 1;
    else counts.set(key, {
      component: node.component,
      componentVersion: node.componentVersion,
      variant: node.variant,
      uses: 1,
    });
    for (const children of Object.values(node.slots)) children.forEach(visit);
  };
  nodes.forEach(visit);
  return [...counts.values()].sort((left, right) =>
    left.component.localeCompare(right.component) || left.variant.localeCompare(right.variant)
  );
}

/** Convert a shadow result into bounded, PII-minimized index rows. Disabled mode is deliberately absent. */
export function buildV7ShadowTelemetryRecord(
  input: V7ShadowGenerationInput,
  result: Exclude<V7ShadowGenerationResult, { status: "disabled" }>,
  options: BuildV7ShadowTelemetryOptions,
): V7ShadowTelemetryRecord {
  const hasArtifact = result.status === "complete" || result.status === "rejected";
  const artifact = hasArtifact ? result.artifact : null;
  const report = hasArtifact ? result.visualDistinctiveness : null;
  const candidates = report?.candidates.map(candidateTelemetry) ?? [];
  const staticAssessment = artifact?.compiled.distinctiveness ?? null;
  const measuredCost = "cost" in result && result.cost && result.cost.roles.length > 0
    ? {
        costUsd: result.cost.totalUsd,
        inputTokens: result.cost.roles.reduce((sum, role) => sum + role.input, 0),
        outputTokens: result.cost.roles.reduce((sum, role) => sum + role.output, 0),
        cacheReadTokens: result.cost.roles.reduce((sum, role) => sum + role.cacheRead, 0),
        cacheWriteTokens: result.cost.roles.reduce((sum, role) => sum + role.cacheWrite, 0),
      }
    : null;
  const decision: V7ArtistryDecision | null = result.status === "rejected"
    ? "rejected"
    : result.status === "complete"
      ? options.distinctivenessMode === "gate" ? "accepted" : "unassessed"
      : null;
  const failureReason = result.status === "failed"
    ? boundedReason(result.error)
    : result.status === "skipped" || result.status === "rejected"
      ? boundedReason(result.reason)
      : null;

  return {
    tenantId: options.tenantId,
    runId: artifact?.manifest.runId ?? fallbackRunId(input.legacyDesignId),
    legacyDesignId: input.legacyDesignId,
    outcome: result.status,
    artistryDecision: decision,
    failureReason,
    artifactManifestKey: artifact?.manifestKey ?? null,
    artifactCreatedAt: artifact?.manifest.createdAt ?? null,
    documentId: artifact?.compiled.documentId ?? null,
    pageKind: artifact?.compiled.kind ?? null,
    authoredArchetypeId: artifact?.compiled.identity.archetypeId ?? input.designSystem?.meta.archetypeId ?? null,
    promptDigest: v7PromptDigest(input.prompt),
    authorMode: options.authorMode,
    distinctivenessMode: options.distinctivenessMode,
    latencyMs: Math.max(0, Math.round(options.latencyMs)),
    repairCount: hasArtifact ? result.artistryRepairs.length : 0,
    candidateCount: report?.candidates.length ?? 0,
    acceptedCandidateCount: report?.acceptedCandidateIds.length ?? 0,
    eliminatedCandidateCount: report?.eliminatedCandidateIds.length ?? 0,
    pendingCandidateCount: report?.pendingCandidateIds.length ?? 0,
    visualAlgorithm: report?.algorithm ?? null,
    staticAssessment,
    cost: options.cost ?? measuredCost,
    candidates,
    components: artifact ? componentUsage(artifact.compiled.nodes) : [],
  };
}

/** Idempotent boot schema; mirrored in schema.sql for deploy/migrate. */
export async function ensureV7TelemetrySchema(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS v7_shadow_runs (
      tenant_id                    TEXT NOT NULL,
      run_id                       TEXT NOT NULL,
      legacy_design_id             TEXT NOT NULL,
      outcome                      TEXT NOT NULL CHECK (outcome IN ('complete', 'rejected', 'failed', 'skipped')),
      artistry_decision            TEXT CHECK (artistry_decision IN ('unassessed', 'accepted', 'rejected')),
      failure_reason               TEXT,
      artifact_manifest_key        TEXT,
      artifact_created_at          TIMESTAMPTZ,
      document_id                  TEXT,
      page_kind                    TEXT,
      authored_archetype_id        TEXT,
      prompt_digest                TEXT NOT NULL,
      author_mode                  TEXT NOT NULL,
      distinctiveness_mode         TEXT NOT NULL,
      latency_ms                   INTEGER NOT NULL DEFAULT 0,
      repair_count                 INTEGER NOT NULL DEFAULT 0,
      candidate_count              INTEGER NOT NULL DEFAULT 0,
      accepted_candidate_count     INTEGER NOT NULL DEFAULT 0,
      eliminated_candidate_count   INTEGER NOT NULL DEFAULT 0,
      pending_candidate_count      INTEGER NOT NULL DEFAULT 0,
      visual_algorithm             TEXT,
      static_score                 INTEGER,
      static_minimum_score         INTEGER,
      static_passed                BOOLEAN,
      signature_move_id            TEXT,
      composition_fingerprint      TEXT,
      escape_capability_id         TEXT,
      escape_capability_version    INTEGER,
      cost_usd                     NUMERIC,
      input_tokens                 INTEGER,
      output_tokens                INTEGER,
      cache_read_tokens            INTEGER,
      cache_write_tokens           INTEGER,
      created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (tenant_id, run_id)
    );
    CREATE INDEX IF NOT EXISTS v7_shadow_runs_tenant_created_idx
      ON v7_shadow_runs (tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS v7_shadow_runs_tenant_outcome_idx
      ON v7_shadow_runs (tenant_id, outcome, created_at DESC);
    CREATE INDEX IF NOT EXISTS v7_shadow_runs_tenant_archetype_idx
      ON v7_shadow_runs (tenant_id, authored_archetype_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS v7_shadow_runs_tenant_fingerprint_idx
      ON v7_shadow_runs (tenant_id, composition_fingerprint);

    CREATE TABLE IF NOT EXISTS v7_candidate_metrics (
      tenant_id                    TEXT NOT NULL,
      run_id                       TEXT NOT NULL,
      candidate_id                 TEXT NOT NULL,
      archetype_id                 TEXT NOT NULL,
      status                       TEXT NOT NULL CHECK (status IN ('pending_judgement', 'accepted', 'eliminated')),
      static_score                 INTEGER NOT NULL,
      static_minimum_score         INTEGER NOT NULL,
      static_passed                BOOLEAN NOT NULL,
      signature_move_id            TEXT NOT NULL,
      composition_fingerprint      TEXT NOT NULL,
      escape_capability_id         TEXT,
      escape_capability_version    INTEGER,
      verifier_score               NUMERIC,
      signature_legibility_score   NUMERIC,
      genericity_score             NUMERIC,
      minimum_pairwise_distance    NUMERIC,
      capture_count                INTEGER NOT NULL DEFAULT 0,
      pairwise_distances           JSONB NOT NULL DEFAULT '{}'::jsonb,
      finding_count                INTEGER NOT NULL DEFAULT 0,
      created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (tenant_id, run_id, candidate_id),
      FOREIGN KEY (tenant_id, run_id) REFERENCES v7_shadow_runs (tenant_id, run_id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS v7_candidate_metrics_calibration_idx
      ON v7_candidate_metrics (tenant_id, archetype_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS v7_candidate_metrics_fingerprint_idx
      ON v7_candidate_metrics (tenant_id, composition_fingerprint);

    CREATE TABLE IF NOT EXISTS v7_component_usage (
      tenant_id          TEXT NOT NULL,
      run_id             TEXT NOT NULL,
      component          TEXT NOT NULL,
      component_version  INTEGER NOT NULL,
      variant            TEXT NOT NULL,
      uses               INTEGER NOT NULL,
      PRIMARY KEY (tenant_id, run_id, component, component_version, variant),
      FOREIGN KEY (tenant_id, run_id) REFERENCES v7_shadow_runs (tenant_id, run_id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS v7_component_usage_component_idx
      ON v7_component_usage (tenant_id, component, component_version);
  `);
}

/** Replace one run and all of its normalized children atomically. Safe for retry after process recovery. */
export async function upsertV7ShadowTelemetry(record: V7ShadowTelemetryRecord): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const s = record.staticAssessment;
    const c = record.cost;
    await client.query(
      `INSERT INTO v7_shadow_runs (
         tenant_id, run_id, legacy_design_id, outcome, artistry_decision, failure_reason,
         artifact_manifest_key, artifact_created_at, document_id, page_kind, authored_archetype_id,
         prompt_digest, author_mode, distinctiveness_mode, latency_ms, repair_count, candidate_count,
         accepted_candidate_count, eliminated_candidate_count, pending_candidate_count, visual_algorithm,
         static_score, static_minimum_score, static_passed, signature_move_id, composition_fingerprint,
         escape_capability_id, escape_capability_version, cost_usd, input_tokens, output_tokens,
         cache_read_tokens, cache_write_tokens
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,
         $25,$26,$27,$28,$29,$30,$31,$32,$33
       )
       ON CONFLICT (tenant_id, run_id) DO UPDATE SET
         legacy_design_id = EXCLUDED.legacy_design_id, outcome = EXCLUDED.outcome,
         artistry_decision = EXCLUDED.artistry_decision, failure_reason = EXCLUDED.failure_reason,
         artifact_manifest_key = EXCLUDED.artifact_manifest_key, artifact_created_at = EXCLUDED.artifact_created_at,
         document_id = EXCLUDED.document_id, page_kind = EXCLUDED.page_kind,
         authored_archetype_id = EXCLUDED.authored_archetype_id, prompt_digest = EXCLUDED.prompt_digest,
         author_mode = EXCLUDED.author_mode, distinctiveness_mode = EXCLUDED.distinctiveness_mode,
         latency_ms = EXCLUDED.latency_ms, repair_count = EXCLUDED.repair_count,
         candidate_count = EXCLUDED.candidate_count, accepted_candidate_count = EXCLUDED.accepted_candidate_count,
         eliminated_candidate_count = EXCLUDED.eliminated_candidate_count,
         pending_candidate_count = EXCLUDED.pending_candidate_count, visual_algorithm = EXCLUDED.visual_algorithm,
         static_score = EXCLUDED.static_score, static_minimum_score = EXCLUDED.static_minimum_score,
         static_passed = EXCLUDED.static_passed, signature_move_id = EXCLUDED.signature_move_id,
         composition_fingerprint = EXCLUDED.composition_fingerprint,
         escape_capability_id = EXCLUDED.escape_capability_id,
         escape_capability_version = EXCLUDED.escape_capability_version, cost_usd = EXCLUDED.cost_usd,
         input_tokens = EXCLUDED.input_tokens, output_tokens = EXCLUDED.output_tokens,
         cache_read_tokens = EXCLUDED.cache_read_tokens, cache_write_tokens = EXCLUDED.cache_write_tokens,
         updated_at = now()`,
      [
        record.tenantId, record.runId, record.legacyDesignId, record.outcome, record.artistryDecision,
        record.failureReason, record.artifactManifestKey, record.artifactCreatedAt, record.documentId,
        record.pageKind, record.authoredArchetypeId, record.promptDigest, record.authorMode,
        record.distinctivenessMode, record.latencyMs, record.repairCount, record.candidateCount,
        record.acceptedCandidateCount, record.eliminatedCandidateCount, record.pendingCandidateCount,
        record.visualAlgorithm, s?.score ?? null, s?.minimumScore ?? null, s?.passed ?? null,
        s?.signatureMoveId ?? null, s?.compositionFingerprint ?? null,
        escapeTelemetryRef(s?.escapeHatch).id, escapeTelemetryRef(s?.escapeHatch).version,
        c?.costUsd ?? null, c?.inputTokens ?? null, c?.outputTokens ?? null,
        c?.cacheReadTokens ?? null, c?.cacheWriteTokens ?? null,
      ],
    );
    await client.query(`DELETE FROM v7_candidate_metrics WHERE tenant_id = $1 AND run_id = $2`, [record.tenantId, record.runId]);
    await client.query(`DELETE FROM v7_component_usage WHERE tenant_id = $1 AND run_id = $2`, [record.tenantId, record.runId]);
    for (const candidate of record.candidates) {
      await client.query(
        `INSERT INTO v7_candidate_metrics (
           tenant_id, run_id, candidate_id, archetype_id, status, static_score, static_minimum_score,
           static_passed, signature_move_id, composition_fingerprint, escape_capability_id,
           escape_capability_version, verifier_score, signature_legibility_score, genericity_score,
           minimum_pairwise_distance, capture_count, pairwise_distances, finding_count
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
        [
          record.tenantId, record.runId, candidate.candidateId, candidate.archetypeId, candidate.status,
          candidate.staticScore, candidate.staticMinimumScore, candidate.staticPassed,
          candidate.signatureMoveId, candidate.compositionFingerprint, candidate.escapeCapabilityId,
          candidate.escapeCapabilityVersion, candidate.verifierScore, candidate.signatureLegibilityScore,
          candidate.genericityScore, candidate.minimumPairwiseDistance, candidate.captureCount,
          JSON.stringify(candidate.pairwiseDistances), candidate.findingCount,
        ],
      );
    }
    for (const usage of record.components) {
      await client.query(
        `INSERT INTO v7_component_usage (tenant_id, run_id, component, component_version, variant, uses)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [record.tenantId, record.runId, usage.component, usage.componentVersion, usage.variant, usage.uses],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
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
export async function readV7RunForLegacyDesign(
  tenantId: string,
  legacyDesignId: string,
): Promise<V7DesignRunTelemetry | null> {
  const result = await getPool().query(
    `SELECT run_id AS "runId", legacy_design_id AS "legacyDesignId", outcome,
            artistry_decision AS "artistryDecision", failure_reason AS "failureReason",
            artifact_manifest_key AS "artifactManifestKey", authored_archetype_id AS "archetypeId",
            page_kind AS "pageKind", latency_ms AS "latencyMs", cost_usd AS "costUsd",
            repair_count AS "repairCount", created_at AS "createdAt"
       FROM v7_shadow_runs
      WHERE tenant_id = $1 AND legacy_design_id = $2
      ORDER BY updated_at DESC LIMIT 1`,
    [tenantId, legacyDesignId],
  );
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    runId: String(row["runId"]),
    legacyDesignId: String(row["legacyDesignId"]),
    outcome: row["outcome"] as V7ShadowOutcome,
    artistryDecision: row["artistryDecision"] as V7ArtistryDecision | null,
    failureReason: row["failureReason"] === null ? null : String(row["failureReason"]),
    artifactManifestKey: row["artifactManifestKey"] === null ? null : String(row["artifactManifestKey"]),
    archetypeId: row["archetypeId"] === null ? null : String(row["archetypeId"]),
    pageKind: row["pageKind"] === null ? null : String(row["pageKind"]),
    latencyMs: Number(row["latencyMs"] ?? 0),
    costUsd: numberOrNull(row["costUsd"]),
    repairCount: Number(row["repairCount"] ?? 0),
    createdAt: new Date(String(row["createdAt"])).toISOString(),
  };
}

/** Inventory every immutable run linked to a design, including rejected refinements and publication history. */
export async function listV7RunIdsForLegacyDesign(tenantId: string, legacyDesignId: string): Promise<string[]> {
  const result = await getPool().query(
    `SELECT run_id FROM v7_shadow_runs WHERE tenant_id = $1 AND legacy_design_id = $2
     UNION
     SELECT run_id FROM v7_design_publications WHERE tenant_id = $1 AND legacy_design_id = $2
     ORDER BY run_id`,
    [tenantId, legacyDesignId],
  );
  return result.rows.map((row) => String((row as Record<string, unknown>)["run_id"]));
}

/** Delete only metadata after the corresponding object prefixes have been successfully erased. */
export async function purgeV7MetadataForLegacyDesign(tenantId: string, legacyDesignId: string): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM v7_design_publications WHERE tenant_id = $1 AND legacy_design_id = $2`, [tenantId, legacyDesignId]);
    await client.query(`DELETE FROM v7_shadow_runs WHERE tenant_id = $1 AND legacy_design_id = $2`, [tenantId, legacyDesignId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Tenant-scoped comparison view used by the v7 operations dashboard. */
export async function readV7TelemetrySummary(
  tenantId: string,
  options: { windowDays?: number; recentLimit?: number } = {},
): Promise<V7TelemetrySummary> {
  const windowDays = Math.max(1, Math.min(365, Math.round(options.windowDays ?? 30)));
  const recentLimit = Math.max(1, Math.min(100, Math.round(options.recentLimit ?? 25)));
  const pool = getPool();
  const [summaryResult, archetypeResult, componentResult, recentResult] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS runs,
              COUNT(*) FILTER (WHERE outcome = 'complete')::int AS complete,
              COUNT(*) FILTER (WHERE outcome = 'rejected')::int AS rejected,
              COUNT(*) FILTER (WHERE outcome = 'failed')::int AS failed,
              COUNT(*) FILTER (WHERE outcome = 'skipped')::int AS skipped,
              COUNT(*) FILTER (WHERE artistry_decision = 'accepted')::int AS accepted,
              COUNT(*) FILTER (WHERE artistry_decision = 'unassessed')::int AS unassessed,
              COUNT(cost_usd)::int AS cost_measured_runs,
              AVG(latency_ms) AS average_latency_ms, AVG(cost_usd) AS average_cost_usd,
              AVG(static_score) AS average_static_score, AVG(repair_count) AS average_repairs
         FROM v7_shadow_runs
        WHERE tenant_id = $1 AND created_at >= now() - ($2 * interval '1 day')`,
      [tenantId, windowDays],
    ),
    pool.query(
      `SELECT m.archetype_id, COUNT(*)::int AS candidates,
              COUNT(*) FILTER (WHERE m.status = 'accepted')::int AS accepted,
              COUNT(*) FILTER (WHERE m.status = 'eliminated')::int AS eliminated,
              COUNT(*) FILTER (WHERE m.status = 'pending_judgement')::int AS pending,
              AVG(m.static_score) AS average_static_score,
              AVG(m.verifier_score) AS average_verifier_score,
              AVG(m.signature_legibility_score) AS average_signature_legibility_score,
              AVG(m.genericity_score) AS average_genericity_score,
              AVG(m.minimum_pairwise_distance) AS average_minimum_pairwise_distance,
              COUNT(DISTINCT m.composition_fingerprint)::int AS unique_fingerprints,
              COUNT(m.escape_capability_id)::int AS escape_capability_uses
         FROM v7_candidate_metrics m
         JOIN v7_shadow_runs r ON r.tenant_id = m.tenant_id AND r.run_id = m.run_id
        WHERE m.tenant_id = $1 AND r.created_at >= now() - ($2 * interval '1 day')
        GROUP BY m.archetype_id ORDER BY m.archetype_id`,
      [tenantId, windowDays],
    ),
    pool.query(
      `SELECT u.component, u.component_version, COUNT(*)::int AS runs, SUM(u.uses)::int AS uses
         FROM v7_component_usage u
         JOIN v7_shadow_runs r ON r.tenant_id = u.tenant_id AND r.run_id = u.run_id
        WHERE u.tenant_id = $1 AND r.created_at >= now() - ($2 * interval '1 day')
        GROUP BY u.component, u.component_version ORDER BY uses DESC, u.component LIMIT 100`,
      [tenantId, windowDays],
    ),
    pool.query(
      `SELECT r.run_id AS "runId", r.legacy_design_id AS "legacyDesignId", r.outcome,
              r.artistry_decision AS "artistryDecision", r.failure_reason AS "failureReason",
              r.artifact_manifest_key AS "artifactManifestKey", r.authored_archetype_id AS "archetypeId",
              r.page_kind AS "pageKind", r.latency_ms AS "latencyMs", r.cost_usd AS "costUsd",
              r.static_score AS "staticScore", r.signature_move_id AS "signatureMoveId",
              r.composition_fingerprint AS "compositionFingerprint",
              r.escape_capability_id AS "escapeCapabilityId", r.repair_count AS "repairCount",
              r.candidate_count AS "candidateCount", r.created_at AS "createdAt",
              d.created_at AS "legacyCreatedAt", (d.id IS NOT NULL) AS "legacyPresent"
         FROM v7_shadow_runs r
         LEFT JOIN designs d ON d.tenant_id = r.tenant_id AND d.id::text = r.legacy_design_id
        WHERE r.tenant_id = $1 AND r.created_at >= now() - ($2 * interval '1 day')
        ORDER BY r.created_at DESC LIMIT $3`,
      [tenantId, windowDays, recentLimit],
    ),
  ]);
  const summary = summaryResult.rows[0] as Record<string, unknown> | undefined;
  const weighted = archetypeResult.rows as Array<Record<string, unknown>>;
  const weightedAverage = (key: string): number | null => {
    const available = weighted.filter((row) => numberOrNull(row[key]) !== null);
    const count = available.reduce((sum, row) => sum + Number(row["candidates"] ?? 0), 0);
    if (count === 0) return null;
    return available.reduce((sum, row) => sum + numberOrNull(row[key])! * Number(row["candidates"] ?? 0), 0) / count;
  };
  return {
    windowDays,
    totals: {
      runs: Number(summary?.["runs"] ?? 0), complete: Number(summary?.["complete"] ?? 0),
      rejected: Number(summary?.["rejected"] ?? 0), failed: Number(summary?.["failed"] ?? 0),
      skipped: Number(summary?.["skipped"] ?? 0), accepted: Number(summary?.["accepted"] ?? 0),
      unassessed: Number(summary?.["unassessed"] ?? 0),
    },
    averages: {
      latencyMs: numberOrNull(summary?.["average_latency_ms"]),
      costUsd: numberOrNull(summary?.["average_cost_usd"]),
      staticScore: numberOrNull(summary?.["average_static_score"]),
      verifierScore: weightedAverage("average_verifier_score"),
      signatureLegibilityScore: weightedAverage("average_signature_legibility_score"),
      genericityScore: weightedAverage("average_genericity_score"),
      minimumPairwiseDistance: weightedAverage("average_minimum_pairwise_distance"),
      repairs: numberOrNull(summary?.["average_repairs"]),
    },
    costMeasuredRuns: Number(summary?.["cost_measured_runs"] ?? 0),
    byArchetype: weighted.map((row) => ({
      archetypeId: String(row["archetype_id"]), candidates: Number(row["candidates"]),
      accepted: Number(row["accepted"]), eliminated: Number(row["eliminated"]), pending: Number(row["pending"]),
      averageStaticScore: numberOrNull(row["average_static_score"]),
      averageVerifierScore: numberOrNull(row["average_verifier_score"]),
      averageSignatureLegibilityScore: numberOrNull(row["average_signature_legibility_score"]),
      averageGenericityScore: numberOrNull(row["average_genericity_score"]),
      averageMinimumPairwiseDistance: numberOrNull(row["average_minimum_pairwise_distance"]),
      uniqueFingerprints: Number(row["unique_fingerprints"]),
      escapeCapabilityUses: Number(row["escape_capability_uses"]),
    })),
    componentUsage: (componentResult.rows as Array<Record<string, unknown>>).map((row) => ({
      component: String(row["component"]), componentVersion: Number(row["component_version"]),
      runs: Number(row["runs"]), uses: Number(row["uses"]),
    })),
    recent: recentResult.rows as Array<Record<string, unknown>>,
  };
}

/** Raw, bounded telemetry export for the source-controlled calibration corpus. No prompt text leaves core. */
export async function readV7CalibrationSamples(
  tenantId: string,
  promptDigests: readonly string[],
  options: { windowDays?: number } = {},
): Promise<V7CalibrationSamples> {
  const windowDays = Math.max(1, Math.min(365, Math.round(options.windowDays ?? 90)));
  const digests = [...new Set(promptDigests)].slice(0, 30);
  if (digests.length === 0) return { runs: [], candidates: [] };
  const pool = getPool();
  const [runResult, candidateResult] = await Promise.all([
    pool.query(
      `SELECT run_id, prompt_digest, authored_archetype_id, outcome, artistry_decision,
              author_mode, distinctiveness_mode, latency_ms, repair_count, cost_usd, created_at
         FROM v7_shadow_runs
        WHERE tenant_id = $1 AND prompt_digest = ANY($2::text[])
          AND created_at >= now() - ($3 * interval '1 day')
        ORDER BY created_at ASC`,
      [tenantId, digests, windowDays],
    ),
    pool.query(
      `SELECT m.run_id, r.prompt_digest, r.authored_archetype_id,
              m.archetype_id AS candidate_archetype_id,
              (m.archetype_id = r.authored_archetype_id) AS is_authored_candidate,
              m.status, m.static_score, m.verifier_score, m.signature_legibility_score,
              m.genericity_score, m.minimum_pairwise_distance, m.composition_fingerprint
         FROM v7_candidate_metrics m
         JOIN v7_shadow_runs r ON r.tenant_id = m.tenant_id AND r.run_id = m.run_id
        WHERE m.tenant_id = $1 AND r.prompt_digest = ANY($2::text[])
          AND r.created_at >= now() - ($3 * interval '1 day')
        ORDER BY r.created_at ASC, m.candidate_id ASC`,
      [tenantId, digests, windowDays],
    ),
  ]);
  const runs: V7CalibrationRunSample[] = (runResult.rows as Array<Record<string, unknown>>).map((row) => ({
    runId: String(row["run_id"]),
    promptDigest: String(row["prompt_digest"]),
    authoredArchetypeId: row["authored_archetype_id"] === null ? null : String(row["authored_archetype_id"]),
    outcome: String(row["outcome"]) as V7CalibrationRunSample["outcome"],
    artistryDecision: row["artistry_decision"] === null
      ? null
      : String(row["artistry_decision"]) as V7CalibrationRunSample["artistryDecision"],
    authorMode: String(row["author_mode"]),
    distinctivenessMode: String(row["distinctiveness_mode"]),
    latencyMs: Number(row["latency_ms"]),
    repairCount: Number(row["repair_count"]),
    costUsd: numberOrNull(row["cost_usd"]),
    createdAt: new Date(String(row["created_at"])).toISOString(),
  }));
  const candidates: V7CalibrationCandidateSample[] = (candidateResult.rows as Array<Record<string, unknown>>).map((row) => ({
    runId: String(row["run_id"]),
    promptDigest: String(row["prompt_digest"]),
    authoredArchetypeId: row["authored_archetype_id"] === null ? null : String(row["authored_archetype_id"]),
    candidateArchetypeId: String(row["candidate_archetype_id"]),
    isAuthoredCandidate: Boolean(row["is_authored_candidate"]),
    status: String(row["status"]) as V7CalibrationCandidateSample["status"],
    staticScore: Number(row["static_score"]),
    verifierScore: numberOrNull(row["verifier_score"]),
    signatureLegibilityScore: numberOrNull(row["signature_legibility_score"]),
    genericityScore: numberOrNull(row["genericity_score"]),
    minimumPairwiseDistance: numberOrNull(row["minimum_pairwise_distance"]),
    compositionFingerprint: String(row["composition_fingerprint"]),
  }));
  return { runs, candidates };
}
