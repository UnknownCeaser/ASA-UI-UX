/**
 * Per-connection SSE delivery state machine.
 *
 * A client's stream is fed from TWO sources that overlap at connect time: the durable REPLAY (job_events
 * after its Last-Event-ID, an async DB read) and the LIVE feed (in-process, or the Redis bus). Naively
 * writing both with a single high-water-seq dedup drops backlog: a higher-seq live event can arrive and
 * advance the mark BEFORE the slower replay of lower seqs runs, permanently skipping them.
 *
 * The fix, encapsulated here: while `replaying`, live events are BUFFERED (not written); the replay
 * writes the backlog in order; then `finishReplay()` flushes the buffer in seq order. A monotonic
 * high-water mark still dedups the (legitimate) overlap between replay and buffered-live. After the
 * window, live events write straight through.
 */
export interface SseSink {
    (seq: number, payload: string): void;
}
export declare class SseConnection {
    private readonly sink;
    private lastSent;
    private replaying;
    private buffer;
    /** `since` = the client's Last-Event-ID (0 for a fresh connect); nothing at or below it is (re)sent. */
    constructor(since: number, sink: SseSink);
    /** Write in seq order, dedup by the high-water mark. Shared by replay + flush + post-window live. */
    private emit;
    /** A durable-replay event (always eligible to write; bypasses the live buffer). */
    replayEvent(seq: number, payload: string): void;
    /** A live event — buffered until the replay window closes, then written straight through. */
    liveEvent(seq: number, payload: string): void;
    /** Close the replay window: flush buffered live events in seq order (dedup drops replay-covered ones). */
    finishReplay(): void;
    /** Test/visibility: highest seq written so far. */
    get highWater(): number;
}
//# sourceMappingURL=connection.d.ts.map