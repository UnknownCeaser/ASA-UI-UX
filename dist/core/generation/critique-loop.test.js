import { test } from "node:test";
import assert from "node:assert/strict";
import { critiqueLoopWith } from "./critique-pass.js";
const REVISED = "<!DOCTYPE html><html><body>" + "x".repeat(200) + "</body></html>";
/** A fake audit/revise pair that returns scripted scores and counts calls. */
function fake(scores, reviseOut = () => REVISED) {
    const counts = { audits: 0, revises: 0 };
    const deps = {
        audit: async () => {
            const score = scores[Math.min(counts.audits, scores.length - 1)];
            counts.audits++;
            return { score, issues: ["P1: fix"], shouldImprove: score < 7, degraded: false };
        },
        revise: async () => {
            counts.revises++;
            return reviseOut();
        },
    };
    return { deps, counts };
}
test("loop revises until the score clears the threshold, then stops", async () => {
    const { deps, counts } = fake([4, 6, 8]); // 4 → revise → 6 → revise → 8 (≥7, stop)
    const r = await critiqueLoopWith("<html>seed</html>", deps, { threshold: 7, maxIterations: 5 });
    assert.equal(r.score, 8, "final score is the passing one");
    assert.equal(r.iterations, 2, "two revise rounds got it over the bar");
    assert.ok(r.improved);
    assert.equal(r.html, REVISED, "the revised HTML is returned");
    assert.equal(counts.revises, 2);
});
test("loop respects the iteration cap even if the score never clears", async () => {
    const { deps, counts } = fake([3, 3, 3, 3, 3]);
    const r = await critiqueLoopWith("<html>seed</html>", deps, { threshold: 7, maxIterations: 2 });
    assert.equal(r.iterations, 2, "stopped at the cap");
    assert.equal(counts.revises, 2, "revised exactly maxIterations times");
});
test("fail-OPEN: a degraded audit never loops (meaningless default score)", async () => {
    const deps = {
        audit: async () => ({ score: 5, issues: ["P2: skipped"], shouldImprove: true, degraded: true }),
        revise: async () => REVISED,
    };
    const r = await critiqueLoopWith("<html>seed</html>", deps, { threshold: 7, maxIterations: 3 });
    assert.equal(r.iterations, 0, "degraded audit → ship as-is, no revise storm");
    assert.equal(r.improved, false);
});
test("a reviser that returns nothing usable ships the prior HTML", async () => {
    const { deps } = fake([3, 3], () => "<html/>"); // too short (< 100 chars) → unusable
    const r = await critiqueLoopWith("<html>seed original</html>", deps, { threshold: 7, maxIterations: 3 });
    assert.equal(r.iterations, 0, "no usable revision applied");
    assert.equal(r.html, "<html>seed original</html>", "keeps the original");
});
test("canContinue can stop the loop early (cost gate)", async () => {
    const { deps } = fake([3, 3, 3, 3]);
    let calls = 0;
    const r = await critiqueLoopWith("<html>seed</html>", deps, {
        threshold: 7,
        maxIterations: 5,
        canContinue: () => ++calls <= 1, // allow one round, then stop
    });
    assert.equal(r.iterations, 1, "stopped when the cost gate closed");
});
test("a first-pass score already at threshold does zero revisions", async () => {
    const { deps, counts } = fake([9]);
    const r = await critiqueLoopWith("<html>great</html>", deps, { threshold: 7 });
    assert.equal(r.iterations, 0);
    assert.equal(counts.revises, 0, "no LLM revise spent on an already-good page");
});
test("onIteration reports every audit (round 0 = first audit)", async () => {
    const { deps } = fake([4, 8]);
    const seen = [];
    await critiqueLoopWith("<html>seed</html>", deps, {
        threshold: 7,
        maxIterations: 3,
        onIteration: (i, s) => seen.push([i, s]),
    });
    assert.deepEqual(seen, [[0, 4], [1, 8]], "reports the initial audit and each re-audit");
});
//# sourceMappingURL=critique-loop.test.js.map