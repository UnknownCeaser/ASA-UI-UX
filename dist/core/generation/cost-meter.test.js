import { test } from "node:test";
import assert from "node:assert/strict";
import { JobCostMeter } from "./cost-meter.js";
const u = (input, output, total, cacheRead = 0) => ({
    input,
    output,
    cacheRead,
    cacheWrite: 0,
    cost: { total },
});
test("sums a single call's usage + cost by role", () => {
    const m = new JobCostMeter();
    m.recordUsage("archetype-select", "glm-5.2", u(1000, 200, 0.0021));
    const s = m.snapshot();
    assert.equal(s.roles.length, 1);
    assert.equal(s.roles[0].role, "archetype-select");
    assert.equal(s.roles[0].calls, 1);
    assert.equal(s.roles[0].input, 1000);
    assert.equal(s.totalUsd, 0.0021);
});
test("recordMessages sums only assistant turns (each turn = one billed call)", () => {
    const m = new JobCostMeter();
    m.recordMessages("generation", "glm-5.2", [
        { role: "user" }, // no usage
        { role: "assistant", usage: u(8000, 1200, 0.03, 6000) },
        { role: "toolResult" },
        { role: "assistant", usage: u(200, 900, 0.02, 8000) },
    ]);
    const gen = m.snapshot().roles[0];
    assert.equal(gen.calls, 2, "two assistant turns");
    assert.equal(gen.output, 2100);
    assert.equal(gen.cacheRead, 14000);
    assert.equal(m.totalUsd, 0.05);
});
test("aggregates across roles and orders the snapshot by cost desc", () => {
    const m = new JobCostMeter();
    m.recordUsage("archetype-select", "glm-5.2", u(1500, 300, 0.004));
    m.recordUsage("generation", "glm-5.2", u(9000, 2000, 0.12));
    m.recordUsage("generation", "glm-5.2", u(9000, 2000, 0.12));
    const s = m.snapshot();
    assert.equal(s.roles[0].role, "generation", "biggest cost first");
    assert.equal(s.roles[0].calls, 2);
    assert.ok(Math.abs(s.totalUsd - 0.244) < 1e-9);
});
test("flags a model that consumed tokens but billed $0 (unpriced) so the total isn't trusted as cheap", () => {
    const m = new JobCostMeter();
    m.recordUsage("generation", "minimaxai/minimax-m2.7", u(5000, 1000, 0)); // unpriced provider
    const s = m.snapshot();
    assert.deepEqual(s.unpriced, ["minimaxai/minimax-m2.7"]);
    assert.equal(s.totalUsd, 0);
});
test("a $0 call with ZERO tokens is not flagged unpriced (nothing happened)", () => {
    const m = new JobCostMeter();
    m.recordUsage("archetype-select", "glm-5.2", u(0, 0, 0));
    assert.deepEqual(m.snapshot().unpriced, []);
});
test("undefined usage is a no-op (a cache-hit selection pays nothing)", () => {
    const m = new JobCostMeter();
    m.recordUsage("archetype-select", "glm-5.2", undefined);
    assert.equal(m.snapshot().roles.length, 0);
    assert.equal(m.totalUsd, 0);
});
//# sourceMappingURL=cost-meter.test.js.map