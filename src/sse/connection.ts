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

export class SseConnection {
  private lastSent: number;
  private replaying = true;
  private buffer: { seq: number; payload: string }[] = [];

  /** `since` = the client's Last-Event-ID (0 for a fresh connect); nothing at or below it is (re)sent. */
  constructor(since: number, private readonly sink: SseSink) {
    this.lastSent = since;
  }

  /** Write in seq order, dedup by the high-water mark. Shared by replay + flush + post-window live. */
  private emit(seq: number, payload: string): void {
    if (seq <= this.lastSent) return;
    this.lastSent = seq;
    this.sink(seq, payload);
  }

  /** A durable-replay event (always eligible to write; bypasses the live buffer). */
  replayEvent(seq: number, payload: string): void {
    this.emit(seq, payload);
  }

  /** A live event — buffered until the replay window closes, then written straight through. */
  liveEvent(seq: number, payload: string): void {
    if (this.replaying) {
      this.buffer.push({ seq, payload });
      return;
    }
    this.emit(seq, payload);
  }

  /** Close the replay window: flush buffered live events in seq order (dedup drops replay-covered ones). */
  finishReplay(): void {
    if (!this.replaying) return;
    this.replaying = false;
    const buffered = this.buffer.sort((a, b) => a.seq - b.seq);
    this.buffer = [];
    for (const { seq, payload } of buffered) this.emit(seq, payload);
  }

  /** Test/visibility: highest seq written so far. */
  get highWater(): number {
    return this.lastSent;
  }
}
