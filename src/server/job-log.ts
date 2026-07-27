/**
 * JobLog — the in-process half of the durable feed.
 *
 * broadcastSse assigns each event a monotonic per-job seq (the SSE event id), sends it live, and
 * fire-and-forgets the persistence. On reconnect a client's EventSource replays from Last-Event-ID.
 * The SQL lives in db/jobs.ts; this holds the seq counters + ordering so it can be unit-tested with a
 * mock sink. Single-replica by design — the counter is in-process; a second replica would need
 * work-claim semantics on top (see schema.sql).
 */

import type { AsaSSEEvent } from "../types.js";

/** Storage seam — the db/jobs.ts accessors in production, a mock in tests. */
export interface JobEventSink {
  persist(jobId: string, seq: number, event: AsaSSEEvent): Promise<void>;
  loadSince(jobId: string, sinceSeq: number): Promise<{ seq: number; event: AsaSSEEvent }[]>;
  maxSeq(jobId: string): Promise<number>;
}

export class JobLog {
  private readonly seqs = new Map<string, number>();

  constructor(private readonly sink: JobEventSink) {}

  /** Assign the next monotonic seq for a job (in call order, independent per job). */
  nextSeq(jobId: string): number {
    const n = (this.seqs.get(jobId) ?? 0) + 1;
    this.seqs.set(jobId, n);
    return n;
  }

  /**
   * Seed a job's in-memory counter from storage (idempotent). MUST be awaited before the first
   * nextSeq on a REHYDRATED job (a restart, or an /append past the in-memory cap) — otherwise the
   * counter restarts at 1 and new events collide with the persisted seqs (silently dropped by the
   * log's ON CONFLICT). A no-op for a fresh job (maxSeq 0).
   */
  async prime(jobId: string): Promise<void> {
    if (this.seqs.has(jobId)) return;
    this.seqs.set(jobId, await this.sink.maxSeq(jobId));
  }

  /** Fire-and-forget persist (seq already assigned). Never rejects — a failed log write must not break
   *  the live SSE send; replay just skips the gap. */
  record(jobId: string, seq: number, event: AsaSSEEvent): void {
    void this.sink.persist(jobId, seq, event).catch((err) => {
      console.error(`[asa] job_event persist failed (job ${jobId} seq ${seq}):`, err);
    });
  }

  /** Replay stored events strictly after sinceSeq (Last-Event-ID), in order. */
  replay(jobId: string, sinceSeq: number): Promise<{ seq: number; event: AsaSSEEvent }[]> {
    return this.sink.loadSince(jobId, sinceSeq);
  }

  /** Drop a job's in-memory counter to bound memory; a later rehydrate re-primes from storage. */
  forget(jobId: string): void {
    this.seqs.delete(jobId);
  }
}
