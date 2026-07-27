/**
 * Generation-job persistence — the durable half of the feed (see schema.sql `jobs` / `job_events`).
 *
 * Two concerns, both keyed by the SSE jobId:
 *   • jobs         — enough to CONTINUE a feed after a restart (/append rehydrates from here).
 *   • job_events   — the append-only SSE log a reconnecting client replays from (Last-Event-ID).
 *
 * Storage only — the seq counter, fire-and-forget persistence, and replay ORDERING live in the
 * server's JobLog (job-log.ts), which is unit-tested against this shape. JSONB columns are typed
 * `unknown` here (this layer just round-trips JSON); the server casts on rehydrate.
 */

import { getPool } from "./client.js";
import { currentTenant } from "../tenancy/context.js";
import type { AsaSSEEvent } from "../types.js";

export type JobStatus = "running" | "complete" | "error" | "orphaned";

/** A persisted job row — the minimum an /append needs to continue the (direction, seed) sequence. */
export interface JobRow {
  id: string;
  /** Owning tenant (stamped at create). /stream is a PUBLIC capability route (EventSource can't send an
   *  Authorization header), so getJob stays a by-id read; the authed /append route gates on this field. */
  tenantId: string;
  prompt: string;
  productContext: unknown;
  directions: unknown;
  count: number;
  boardId: string | null;
  stylePreset: unknown;
  enableCritique: boolean;
  mediaAssetIds: string[];
  status: JobStatus;
}

/**
 * Idempotently create the jobs + job_events tables. The rest of the schema is applied manually
 * (`psql -f schema.sql`), but this feature's whole point is surviving a restart, so the tables must
 * exist without a manual step — run it on boot. Mirrors the schema.sql definitions exactly.
 */
export async function ensureJobSchema(): Promise<void> {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS jobs (
      id              UUID PRIMARY KEY,
      prompt          TEXT NOT NULL,
      product_context JSONB,
      directions      JSONB,
      count           INTEGER NOT NULL DEFAULT 0,
      board_id        UUID,
      style_preset    JSONB,
      enable_critique BOOLEAN NOT NULL DEFAULT false,
      status          TEXT NOT NULL DEFAULT 'running',
      created_at      TIMESTAMPTZ DEFAULT now(),
      updated_at      TIMESTAMPTZ DEFAULT now()
    );
    -- tenant_id (Phase 4b) as an ALTER, not inline: this ensure runs on boot over a table an older
    -- deploy may already have created without the column (CREATE TABLE IF NOT EXISTS won't add it).
    ALTER TABLE jobs ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default';
    ALTER TABLE jobs ADD COLUMN IF NOT EXISTS media_asset_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
    CREATE INDEX IF NOT EXISTS jobs_status_idx ON jobs (status);
    CREATE TABLE IF NOT EXISTS job_events (
      job_id     UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      seq        INTEGER NOT NULL,
      event      JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (job_id, seq)
    );
  `);
}

/** Upsert the job row. Called at POST time (status=running), then on direction/count/status changes. */
// The caller never sets the tenant — it's stamped from the ambient context here (Omit makes that a type
// invariant, not a convention). getJob returns the full JobRow WITH the stored tenantId.
export async function saveJob(job: Omit<JobRow, "tenantId" | "mediaAssetIds"> & { mediaAssetIds?: readonly string[] }): Promise<void> {
  const pool = getPool();
  // tenant_id is stamped from the ambient context at create and is IMMUTABLE — the ON CONFLICT branch
  // deliberately omits it so a later upsert (status/count change) can never re-home an existing job.
  await pool.query(
    `INSERT INTO jobs (id, tenant_id, prompt, product_context, directions, count, board_id, style_preset, enable_critique, media_asset_ids, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (id) DO UPDATE SET
       prompt = EXCLUDED.prompt,
       product_context = EXCLUDED.product_context,
       directions = EXCLUDED.directions,
       count = EXCLUDED.count,
       board_id = EXCLUDED.board_id,
       style_preset = EXCLUDED.style_preset,
       enable_critique = EXCLUDED.enable_critique,
       media_asset_ids = EXCLUDED.media_asset_ids,
       status = EXCLUDED.status,
       updated_at = now()`,
    [
      job.id,
      currentTenant(),
      job.prompt,
      job.productContext == null ? null : JSON.stringify(job.productContext),
      job.directions == null ? null : JSON.stringify(job.directions),
      job.count,
      job.boardId,
      job.stylePreset == null ? null : JSON.stringify(job.stylePreset),
      job.enableCritique,
      JSON.stringify(job.mediaAssetIds ?? []),
      job.status,
    ],
  );
}

/** Persist the selected directions mid-flight (right after selection) so an append survives a restart
 *  that lands DURING generation — not only after the batch completes. */
export async function updateJobDirections(id: string, directions: unknown): Promise<void> {
  const pool = getPool();
  await pool.query(`UPDATE jobs SET directions = $2, updated_at = now() WHERE id = $1`, [
    id,
    directions == null ? null : JSON.stringify(directions),
  ]);
}

/** Advance the dispatched-vibe count (the next append's startIndex). */
export async function updateJobCount(id: string, count: number): Promise<void> {
  const pool = getPool();
  await pool.query(`UPDATE jobs SET count = $2, updated_at = now() WHERE id = $1`, [id, count]);
}

export async function updateJobStatus(id: string, status: JobStatus): Promise<void> {
  const pool = getPool();
  await pool.query(`UPDATE jobs SET status = $2, updated_at = now() WHERE id = $1`, [id, status]);
}

/** Capability read (by jobId) — NOT tenant-scoped: the PUBLIC /stream route resolves a job here with no
 *  tenant context. The returned `tenantId` is what the authed /append route gates on. */
export async function getJob(id: string): Promise<JobRow | null> {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, tenant_id, prompt, product_context, directions, count, board_id, style_preset, enable_critique, media_asset_ids, status
     FROM jobs WHERE id = $1`,
    [id],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id as string,
    tenantId: (r.tenant_id as string | null) ?? "default",
    prompt: r.prompt as string,
    productContext: r.product_context ?? null,
    directions: r.directions ?? null,
    count: r.count as number,
    boardId: (r.board_id as string | null) ?? null,
    stylePreset: r.style_preset ?? null,
    enableCritique: Boolean(r.enable_critique),
    mediaAssetIds: Array.isArray(r.media_asset_ids) ? r.media_asset_ids as string[] : [],
    status: r.status as JobStatus,
  };
}

// ─── Event log ────────────────────────────────────────────────────────────────

/** Append one SSE event at its assigned seq. Fire-and-forget from broadcastSse — the seq is already
 *  assigned (in-process, in call order), so out-of-order landing is harmless for replay. */
export async function appendJobEvent(jobId: string, seq: number, event: AsaSSEEvent): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO job_events (job_id, seq, event) VALUES ($1, $2, $3)
     ON CONFLICT (job_id, seq) DO NOTHING`,
    [jobId, seq, JSON.stringify(event)],
  );
}

/** Replay: the job's events with seq > sinceSeq, in order. */
export async function getJobEventsSince(jobId: string, sinceSeq: number): Promise<{ seq: number; event: AsaSSEEvent }[]> {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT seq, event FROM job_events WHERE job_id = $1 AND seq > $2 ORDER BY seq ASC`,
    [jobId, sinceSeq],
  );
  return rows.map((r) => ({ seq: r.seq as number, event: r.event as AsaSSEEvent }));
}

/** Highest seq stored for a job (0 if none) — primes the in-memory counter on rehydrate. */
export async function maxJobEventSeq(jobId: string): Promise<number> {
  const pool = getPool();
  const { rows } = await pool.query(`SELECT COALESCE(MAX(seq), 0) AS max FROM job_events WHERE job_id = $1`, [jobId]);
  return (rows[0]?.max as number) ?? 0;
}

/**
 * Boot sweep: any job still 'running' was interrupted by the restart. Flip it to 'orphaned' and return
 * the ids so the caller can append a terminal event to each (a reconnecting client then sees the
 * failure instead of spinning forever).
 */
export async function sweepOrphanedJobs(): Promise<string[]> {
  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE jobs SET status = 'orphaned', updated_at = now() WHERE status = 'running' RETURNING id`,
  );
  return rows.map((r) => r.id as string);
}
