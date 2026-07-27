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

import type { Redis } from "ioredis";
import { makeRedisConnection } from "../queue/queue.js";
import type { AsaSSEEvent } from "../types.js";

const CHANNEL_PREFIX = "asa:sse:";
const channel = (jobId: string): string => `${CHANNEL_PREFIX}${jobId}`;

/** Delivers a live event to this instance's local sockets for a job. */
export type LocalDeliver = (jobId: string, seq: number, event: AsaSSEEvent) => void;

export class RedisSseBus {
  private readonly pub: Redis;
  private readonly sub: Redis;
  /** jobId → local delivery callback (one per subscribed job on this instance). */
  private readonly handlers = new Map<string, LocalDeliver>();

  constructor() {
    this.pub = makeRedisConnection("producer");
    this.sub = makeRedisConnection("subscriber");
    this.sub.on("message", (chan: string, payload: string) => {
      if (!chan.startsWith(CHANNEL_PREFIX)) return;
      const jobId = chan.slice(CHANNEL_PREFIX.length);
      const handler = this.handlers.get(jobId);
      if (!handler) return;
      try {
        const { seq, event } = JSON.parse(payload) as { seq: number; event: AsaSSEEvent };
        handler(jobId, seq, event);
      } catch (err) {
        console.error(`[asa] sse-bus: bad payload on ${chan}:`, err);
      }
    });
    // A pub/sub connection error must not crash the process; ioredis auto-reconnects and re-subscribes.
    this.pub.on("error", (e) => console.error("[asa] sse-bus pub error:", e.message));
    this.sub.on("error", (e) => console.error("[asa] sse-bus sub error:", e.message));
  }

  /** Publish an already-seq'd event to the job's channel (fire-and-forget — a failed live push is
   *  recoverable via job_events replay on the client's next reconnect). */
  publish(jobId: string, seq: number, event: AsaSSEEvent): void {
    void this.pub.publish(channel(jobId), JSON.stringify({ seq, event })).catch((err) =>
      console.error(`[asa] sse-bus publish failed (${jobId} seq ${seq}):`, err),
    );
  }

  /** Start delivering this job's live events to `deliver` (idempotent per job on this instance). Called
   *  when the FIRST local /stream for a job connects. */
  async subscribe(jobId: string, deliver: LocalDeliver): Promise<void> {
    const had = this.handlers.has(jobId);
    this.handlers.set(jobId, deliver);
    if (!had) await this.sub.subscribe(channel(jobId));
  }

  /** Stop delivering a job's live events (called when the LAST local /stream disconnects). */
  async unsubscribe(jobId: string): Promise<void> {
    if (!this.handlers.delete(jobId)) return;
    await this.sub.unsubscribe(channel(jobId)).catch(() => {});
  }

  /** Release both connections (graceful shutdown). */
  async close(): Promise<void> {
    this.pub.disconnect();
    this.sub.disconnect();
  }
}
