/**
 * Generation job queue (BullMQ + Redis).
 *
 * Scale-out: generation no longer runs inside the HTTP request. POST /generate and /append CREATE the
 * job row + ENQUEUE here and return immediately; a BullMQ Worker consumes the queue and runs the actual
 * fan-out (runGenerationBatch / appendVibes via core/generation/run-job). The worker can be embedded in
 * the API process (dev default — its events reach the in-process SSE clients) or a dedicated
 * `ASA_ROLE=worker` process (Phase 3 wires Redis pub/sub so its events reach API SSE clients too).
 *
 * The queue is OPT-IN on `REDIS_URL`: with no Redis configured `isQueueEnabled()` is false and the
 * caller runs generation directly in-process (zero-infra dev preserved).
 */
import { Queue, Worker } from "bullmq";
import type { Job, Processor } from "bullmq";
import { Redis } from "ioredis";
import type { SeedPalette } from "../types.js";
import type { StyleIntent } from "../core/v7/registers.js";
export declare const GENERATION_QUEUE = "asa-generation";
/** A fresh batch (POST /generate). The seed palette is resolved by the handler and carried here. */
export interface BatchJobData {
    kind: "batch";
    jobId: string;
    tenantId: string;
    prompt: string;
    count: number;
    boardId?: string;
    stylePresetId?: string;
    enableCritique?: boolean;
    seedPalette?: SeedPalette;
    styleIntent?: StyleIntent;
    mediaAssetIds?: string[];
}
/** A feed-growth wave (POST /generate/:jobId/append). Continues an existing job's directions. */
export interface AppendJobData {
    kind: "append";
    jobId: string;
    tenantId: string;
    startIndex: number;
    count: number;
}
export type GenerationJobData = BatchJobData | AppendJobData;
/** BullMQ job name = the payload kind, so a Worker can branch on job.name without parsing data. */
export type GenerationJobName = GenerationJobData["kind"];
/** Is the queue available (REDIS_URL set)? When false, callers dispatch generation in-process. */
export declare function isQueueEnabled(): boolean;
/** A fresh ioredis connection (caller owns it). maxRetriesPerRequest=null keeps BullMQ happy and lets a
 *  long-lived connection ride out reconnects. The `producer` gets a commandTimeout so enqueue fails fast
 *  on an outage; the `worker` (blocking job-poll) and `subscriber` (long-lived pub/sub) must NOT have one. */
export declare function makeRedisConnection(role: "producer" | "worker" | "subscriber"): Redis;
/** The process-wide producer Queue (lazily created). Only call when isQueueEnabled(). */
export declare function getGenerationQueue(): Queue<GenerationJobData, void, GenerationJobName>;
/** Enqueue a batch. BullMQ jobId = the SSE jobId, so a duplicate enqueue (double-submit) de-dupes. */
export declare function enqueueBatch(data: BatchJobData): Promise<void>;
/** Enqueue an append wave. jobId is per-wave (`<jobId>:append:<startIndex>`) so waves don't collide. */
export declare function enqueueAppend(data: AppendJobData): Promise<void>;
/** Create a BullMQ Worker over the generation queue. `processor` runs one job; concurrency defaults to
 *  ASA_GEN_CONCURRENCY. Caller keeps the handle for graceful shutdown (worker.close()). */
export declare function createGenerationWorker(processor: Processor<GenerationJobData, void, GenerationJobName>): Worker<GenerationJobData, void, GenerationJobName>;
export type { Job };
/** Try to claim the append lock for a job. Returns false if a wave is already in flight. */
export declare function acquireAppendLock(jobId: string): Promise<boolean>;
/** Release the append lock (idempotent — a missing key is fine). */
export declare function releaseAppendLock(jobId: string): Promise<void>;
/** Liveness probe for the queue's Redis (used by GET /ready). Resolves true when a PING round-trips
 *  within `timeoutMs`, false on any error/timeout. Uses the shared lock connection so it doesn't open a
 *  new socket per probe. Returns true when the queue is disabled (nothing to gate on). */
export declare function pingQueue(timeoutMs?: number): Promise<boolean>;
/** Close the producer Queue + all owned connections (graceful shutdown). Idempotent. */
export declare function closeGenerationQueue(): Promise<void>;
//# sourceMappingURL=queue.d.ts.map