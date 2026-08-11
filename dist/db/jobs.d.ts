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
export declare function ensureJobSchema(): Promise<void>;
/** Upsert the job row. Called at POST time (status=running), then on direction/count/status changes. */
export declare function saveJob(job: Omit<JobRow, "tenantId" | "mediaAssetIds"> & {
    mediaAssetIds?: readonly string[];
}): Promise<void>;
/** Persist the selected directions mid-flight (right after selection) so an append survives a restart
 *  that lands DURING generation — not only after the batch completes. */
export declare function updateJobDirections(id: string, directions: unknown): Promise<void>;
/** Advance the dispatched-vibe count (the next append's startIndex). */
export declare function updateJobCount(id: string, count: number): Promise<void>;
export declare function updateJobStatus(id: string, status: JobStatus): Promise<void>;
/** Capability read (by jobId) — NOT tenant-scoped: the PUBLIC /stream route resolves a job here with no
 *  tenant context. The returned `tenantId` is what the authed /append route gates on. */
export declare function getJob(id: string): Promise<JobRow | null>;
/** Append one SSE event at its assigned seq. Fire-and-forget from broadcastSse — the seq is already
 *  assigned (in-process, in call order), so out-of-order landing is harmless for replay. */
export declare function appendJobEvent(jobId: string, seq: number, event: AsaSSEEvent): Promise<void>;
/** Replay: the job's events with seq > sinceSeq, in order. */
export declare function getJobEventsSince(jobId: string, sinceSeq: number): Promise<{
    seq: number;
    event: AsaSSEEvent;
}[]>;
/** Highest seq stored for a job (0 if none) — primes the in-memory counter on rehydrate. */
export declare function maxJobEventSeq(jobId: string): Promise<number>;
/**
 * Boot sweep: any job still 'running' was interrupted by the restart. Flip it to 'orphaned' and return
 * the ids so the caller can append a terminal event to each (a reconnecting client then sees the
 * failure instead of spinning forever).
 */
export declare function sweepOrphanedJobs(): Promise<string[]>;
//# sourceMappingURL=jobs.d.ts.map