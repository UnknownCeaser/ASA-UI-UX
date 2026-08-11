/**
 * Cross-instance SSE bus (Redis pub/sub).
 *
 * Scale-out: the process that RUNS a generation job (an embedded or dedicated worker) is not
 * necessarily the API instance holding a client's SSE stream. This bus bridges them: the publisher
 * PUBLISHes each event to a per-job Redis channel; every API instance that has a live /stream for that
 * job SUBSCRIBEs and fans the event out to its local sockets. Durable replay still comes from the
 * `job_events` table (see JobLog) — this carries only the LIVE push.
 *
 * Seq assignment stays in the publisher's in-process JobLog (a job has a single publisher at a time —
 * BullMQ runs it on one worker, primed from the persisted max), so this bus transports the
 * already-assigned seq; it does not allocate one.
 *
 * Requires two connections: ioredis puts a connection into subscriber mode once it SUBSCRIBEs, after
 * which it can't issue normal commands — so PUBLISH needs its own.
 */
import type { AsaSSEEvent } from "../types.js";
/** Delivers a live event to this instance's local sockets for a job. */
export type LocalDeliver = (jobId: string, seq: number, event: AsaSSEEvent) => void;
export declare class RedisSseBus {
    private readonly pub;
    private readonly sub;
    /** jobId → local delivery callback (one per subscribed job on this instance). */
    private readonly handlers;
    constructor();
    /** Publish an already-seq'd event to the job's channel (fire-and-forget — a failed live push is
     *  recoverable via job_events replay on the client's next reconnect). */
    publish(jobId: string, seq: number, event: AsaSSEEvent): void;
    /** Start delivering this job's live events to `deliver` (idempotent per job on this instance). Called
     *  when the FIRST local /stream for a job connects. */
    subscribe(jobId: string, deliver: LocalDeliver): Promise<void>;
    /** Stop delivering a job's live events (called when the LAST local /stream disconnects). */
    unsubscribe(jobId: string): Promise<void>;
    /** Release both connections (graceful shutdown). */
    close(): Promise<void>;
}
//# sourceMappingURL=redis-bus.d.ts.map