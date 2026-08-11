import { test } from "node:test";
import assert from "node:assert/strict";
import { SseConnection } from "./connection.js";
/** Collect what reaches the socket, in the order it was written. */
function harness(since = 0) {
    const out = [];
    const conn = new SseConnection(since, (seq) => out.push(seq));
    return { conn, out };
}
test("live event racing ahead of replay does NOT drop backlog (the HIGH finding)", () => {
    // Reconnect at Last-Event-ID=5; backlog 6..11 exists; live 12 arrives DURING the replay window.
    const { conn, out } = harness(5);
    conn.liveEvent(12, "e12"); // arrives before replay runs → buffered, must not advance past 6..11
    for (const s of [6, 7, 8, 9, 10, 11])
        conn.replayEvent(s, `e${s}`);
    conn.finishReplay();
    assert.deepEqual(out, [6, 7, 8, 9, 10, 11, 12], "backlog then the buffered live event, in order");
});
test("fresh connect: a live event before replay doesn't skip the whole backlog", () => {
    const { conn, out } = harness(0);
    conn.liveEvent(11, "e11"); // buffered
    for (const s of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
        conn.replayEvent(s, `e${s}`);
    conn.finishReplay();
    assert.deepEqual(out, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});
test("dedup: an event present in BOTH replay and the live buffer is written once", () => {
    const { conn, out } = harness(0);
    conn.liveEvent(3, "e3-live"); // also comes via replay below
    conn.replayEvent(1, "e1");
    conn.replayEvent(2, "e2");
    conn.replayEvent(3, "e3-replay"); // sets highWater=3
    conn.finishReplay(); // buffered 3 is <= highWater → dropped
    assert.deepEqual(out, [1, 2, 3]);
    assert.equal(conn.highWater, 3);
});
test("Last-Event-ID: nothing at or below `since` is (re)sent", () => {
    const { conn, out } = harness(5);
    conn.replayEvent(5, "dup"); // <= since
    conn.replayEvent(4, "old"); // < since
    conn.replayEvent(6, "new");
    conn.finishReplay();
    assert.deepEqual(out, [6]);
});
test("after the replay window, live events write straight through (in arrival order)", () => {
    const { conn, out } = harness(0);
    conn.replayEvent(1, "e1");
    conn.finishReplay();
    conn.liveEvent(2, "e2");
    conn.liveEvent(3, "e3");
    assert.deepEqual(out, [1, 2, 3]);
});
test("finishReplay is idempotent (a second call flushes nothing / no throw)", () => {
    const { conn, out } = harness(0);
    conn.replayEvent(1, "e1");
    conn.finishReplay();
    conn.liveEvent(2, "e2");
    conn.finishReplay(); // no-op
    assert.deepEqual(out, [1, 2]);
});
//# sourceMappingURL=connection.test.js.map