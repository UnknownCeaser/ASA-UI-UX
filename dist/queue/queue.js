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
import { Redis } from "ioredis";
import { redisUrl } from "../config.js";
export const GENERATION_QUEUE = "asa-generation";
// ── connection ──────────────────────────────────────────────────────────────────
/** Is the queue available (REDIS_URL set)? When false, callers dispatch generation in-process. */
export function isQueueEnabled() {
    return redisUrl() !== undefined;
}
/** How long a PRODUCER command (queue.add) may block before it rejects, so a Redis outage surfaces as a
 *  fast enqueue failure (→ /generate 503) instead of an indefinitely-hung request. NOT applied to the
 *  worker connection, whose blocking BZPOPMIN poll is long-lived by design. */
const PRODUCER_COMMAND_TIMEOUT_MS = Math.max(1000, Number(process.env["ASA_REDIS_COMMAND_TIMEOUT_MS"] ?? 10_000));
/** A fresh ioredis connection (caller owns it). maxRetriesPerRequest=null keeps BullMQ happy and lets a
 *  long-lived connection ride out reconnects. The `producer` gets a commandTimeout so enqueue fails fast
 *  on an outage; the `worker` (blocking job-poll) and `subscriber` (long-lived pub/sub) must NOT have one. */
export function makeRedisConnection(role) {
    const url = redisUrl();
    if (!url)
        throw new Error("REDIS_URL is not set — the queue is disabled (isQueueEnabled() is false)");
    return new Redis(url, {
        maxRetriesPerRequest: null,
        ...(role === "producer" ? { commandTimeout: PRODUCER_COMMAND_TIMEOUT_MS } : {}),
    });
}
// ── queue (producer) ──────────────────────────────────────────────────────────────
let _queue;
let _queueConn;
/** The process-wide producer Queue (lazily created). Only call when isQueueEnabled(). */
export function getGenerationQueue() {
    if (!_queue) {
        _queueConn = makeRedisConnection("producer");
        _queue = new Queue(GENERATION_QUEUE, {
            connection: _queueConn,
            defaultJobOptions: {
                // Generation is NOT idempotent — each run mints fresh design rows (new UUIDs), so re-running a job
                // duplicates the whole batch. attempts:1 blocks retry-on-FAILURE; the processor also catches errors
                // and emits job_error rather than throwing. (The OTHER re-run vector — BullMQ stalled-recovery on
                // an ungraceful worker crash — is disabled separately via maxStalledCount:0 on the Worker.)
                attempts: Math.max(1, Number(process.env["ASA_JOB_ATTEMPTS"] ?? 1)),
                backoff: { type: "exponential", delay: 2000 },
                // Bound Redis growth — keep a small window of terminal jobs for debugging, not forever.
                removeOnComplete: { count: 200 },
                removeOnFail: { count: 500 },
            },
        });
    }
    return _queue;
}
/** Reject if `p` doesn't settle within `ms`. The producer's ioredis commandTimeout does NOT cover a
 *  never-established connection (a dead Redis leaves `add` sitting in the offline queue), so this bounds
 *  enqueue at the call layer — guaranteeing /generate can 503 rather than hang on a Redis outage. */
function withEnqueueTimeout(p, label) {
    let timer;
    const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${PRODUCER_COMMAND_TIMEOUT_MS}ms`)), PRODUCER_COMMAND_TIMEOUT_MS);
    });
    return Promise.race([p, deadline]).finally(() => clearTimeout(timer));
}
/** Enqueue a batch. BullMQ jobId = the SSE jobId, so a duplicate enqueue (double-submit) de-dupes. */
export async function enqueueBatch(data) {
    await withEnqueueTimeout(getGenerationQueue().add(data.kind, data, { jobId: data.jobId }), "enqueue batch");
}
/** Enqueue an append wave. jobId is per-wave (`<jobId>:append:<startIndex>`) so waves don't collide. */
export async function enqueueAppend(data) {
    await withEnqueueTimeout(getGenerationQueue().add(data.kind, data, { jobId: `${data.jobId}:append:${data.startIndex}` }), "enqueue append");
}
// ── worker (consumer) ──────────────────────────────────────────────────────────────
/** Create a BullMQ Worker over the generation queue. `processor` runs one job; concurrency defaults to
 *  ASA_GEN_CONCURRENCY. Caller keeps the handle for graceful shutdown (worker.close()). */
export function createGenerationWorker(processor) {
    const concurrency = Math.max(1, Number(process.env["ASA_GEN_CONCURRENCY"] ?? 4));
    const worker = new Worker(GENERATION_QUEUE, processor, {
        connection: makeRedisConnection("worker"),
        concurrency,
        // Generation is NOT idempotent: on an ungraceful worker crash BullMQ's stalled-recovery would
        // otherwise re-run the in-flight job and mint a DUPLICATE batch of design rows. maxStalledCount:0
        // fails a stalled job outright instead of re-running it (the boot orphan-sweep reports it too — both
        // agree it failed). Raise this only once generation dedupes by jobId+vibeIndex.
        maxStalledCount: 0,
    });
    return worker;
}
// ── cross-instance append guard ──────────────────────────────────────────────────
// The "one append wave in flight per job" guard can't be in-process once the API and worker are
// different processes (the API sets it, a worker on another process clears it). Back it with a Redis key
// (SET NX EX) so the guard is shared; the TTL auto-releases it if the holding worker dies mid-wave.
const APPEND_LOCK_TTL_S = Math.max(30, Number(process.env["ASA_APPEND_LOCK_TTL_S"] ?? 600));
let _lockConn;
function lockConn() {
    if (!_lockConn)
        _lockConn = makeRedisConnection("producer");
    return _lockConn;
}
/** Try to claim the append lock for a job. Returns false if a wave is already in flight. */
export async function acquireAppendLock(jobId) {
    const res = await lockConn().set(`asa:appending:${jobId}`, "1", "EX", APPEND_LOCK_TTL_S, "NX");
    return res === "OK";
}
/** Release the append lock (idempotent — a missing key is fine). */
export async function releaseAppendLock(jobId) {
    await lockConn().del(`asa:appending:${jobId}`).catch(() => { });
}
/** Liveness probe for the queue's Redis (used by GET /ready). Resolves true when a PING round-trips
 *  within `timeoutMs`, false on any error/timeout. Uses the shared lock connection so it doesn't open a
 *  new socket per probe. Returns true when the queue is disabled (nothing to gate on). */
export async function pingQueue(timeoutMs = 1500) {
    if (!isQueueEnabled())
        return true;
    try {
        const pong = lockConn().ping();
        const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("redis ping timeout")), timeoutMs));
        return (await Promise.race([pong, timeout])) === "PONG";
    }
    catch {
        return false;
    }
}
/** Close the producer Queue + all owned connections (graceful shutdown). Idempotent. */
export async function closeGenerationQueue() {
    if (_queue) {
        await _queue.close();
        _queue = undefined;
    }
    if (_queueConn) {
        _queueConn.disconnect();
        _queueConn = undefined;
    }
    if (_lockConn) {
        _lockConn.disconnect();
        _lockConn = undefined;
    }
}
//# sourceMappingURL=queue.js.map