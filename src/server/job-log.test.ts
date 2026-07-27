import { test } from "node:test";
import assert from "node:assert/strict";
import { JobLog, type JobEventSink } from "./job-log.js";
import type { AsaSSEEvent } from "../types.js";

const ev = (i: number): AsaSSEEvent => ({ type: "vibe_start", jobId: "j", vibeIndex: i, archetypeId: "a", archetypeName: "A" });

/** A recording mock sink; `failPersist` exercises the fire-and-forget swallow path. */
function mockSink(opts: { maxSeq?: number; since?: { seq: number; event: AsaSSEEvent }[]; failPersist?: boolean } = {}) {
  const persisted: { jobId: string; seq: number; event: AsaSSEEvent }[] = [];
  const sink: JobEventSink = {
    persist: async (jobId, seq, event) => {
      if (opts.failPersist) throw new Error("boom");
      persisted.push({ jobId, seq, event });
    },
    loadSince: async (_jobId, sinceSeq) => (opts.since ?? []).filter((r) => r.seq > sinceSeq),
    maxSeq: async () => opts.maxSeq ?? 0,
  };
  return { sink, persisted };
}

test("nextSeq is monotonic per job and independent across jobs", () => {
  const { sink } = mockSink();
  const log = new JobLog(sink);
  assert.equal(log.nextSeq("a"), 1);
  assert.equal(log.nextSeq("a"), 2);
  assert.equal(log.nextSeq("b"), 1, "b has its own counter");
  assert.equal(log.nextSeq("a"), 3);
});

test("prime seeds the counter from storage so a rehydrated job continues past its persisted seqs", async () => {
  const { sink } = mockSink({ maxSeq: 5 });
  const log = new JobLog(sink);
  await log.prime("j");
  assert.equal(log.nextSeq("j"), 6, "continues from maxSeq+1, no collision with persisted 1..5");
});

test("prime is idempotent and never lowers a live counter", async () => {
  const { sink } = mockSink({ maxSeq: 99 });
  const log = new JobLog(sink);
  log.nextSeq("j"); // counter now 1 (fresh job, already assigned before any prime)
  await log.prime("j"); // must NOT clobber to 99
  assert.equal(log.nextSeq("j"), 2, "prime is a no-op once the counter exists");
});

test("record persists the assigned seq and swallows a failing sink (never throws)", async () => {
  const ok = mockSink();
  const log = new JobLog(ok.sink);
  const seq = log.nextSeq("j");
  log.record("j", seq, ev(0));
  await Promise.resolve();
  assert.deepEqual(ok.persisted, [{ jobId: "j", seq: 1, event: ev(0) }]);

  const bad = mockSink({ failPersist: true });
  const log2 = new JobLog(bad.sink);
  assert.doesNotThrow(() => log2.record("j", 1, ev(0)), "a failed log write must not break the live send");
});

test("replay returns only events strictly after sinceSeq (Last-Event-ID)", async () => {
  const since = [1, 2, 3, 4].map((seq) => ({ seq, event: ev(seq) }));
  const { sink } = mockSink({ since });
  const log = new JobLog(sink);
  const out = await log.replay("j", 2);
  assert.deepEqual(out.map((r) => r.seq), [3, 4]);
});

test("forget drops the counter so a later rehydrate re-primes from storage", async () => {
  const { sink } = mockSink({ maxSeq: 10 });
  const log = new JobLog(sink);
  log.nextSeq("j"); // 1
  log.forget("j");
  await log.prime("j"); // re-seeds from storage (10) since the counter was dropped
  assert.equal(log.nextSeq("j"), 11);
});
