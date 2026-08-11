/**
 * JobLog — the in-process half of the durable feed.
 *
 * broadcastSse assigns each event a monotonic per-job seq (the SSE event id), sends it live, and
 * fire-and-forgets the persistence. On reconnect a client's EventSource replays from Last-Event-ID.
 * The SQL lives in db/jobs.ts; this holds the seq counters + ordering so it can be unit-tested with a
 * mock sink. Single-replica by design — the counter is in-process; a second replica would need
 * work-claim semantics on top (see schema.sql).
 */
export class JobLog {
    sink;
    seqs = new Map();
    constructor(sink) {
        this.sink = sink;
    }
    /** Assign the next monotonic seq for a job (in call order, independent per job). */
    nextSeq(jobId) {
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
    async prime(jobId) {
        if (this.seqs.has(jobId))
            return;
        this.seqs.set(jobId, await this.sink.maxSeq(jobId));
    }
    /** Fire-and-forget persist (seq already assigned). Never rejects — a failed log write must not break
     *  the live SSE send; replay just skips the gap. */
    record(jobId, seq, event) {
        void this.sink.persist(jobId, seq, event).catch((err) => {
            console.error(`[asa] job_event persist failed (job ${jobId} seq ${seq}):`, err);
        });
    }
    /** Replay stored events strictly after sinceSeq (Last-Event-ID), in order. */
    replay(jobId, sinceSeq) {
        return this.sink.loadSince(jobId, sinceSeq);
    }
    /** Drop a job's in-memory counter to bound memory; a later rehydrate re-primes from storage. */
    forget(jobId) {
        this.seqs.delete(jobId);
    }
}
//# sourceMappingURL=job-log.js.map