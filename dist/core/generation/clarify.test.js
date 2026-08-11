import { test } from "node:test";
import assert from "node:assert/strict";
import { buildClarifyQuestions, applyClarifyAnswers } from "./clarify.js";
test("a vague prompt gets the task-type question first", () => {
    const qs = buildClarifyQuestions("make me something cool");
    assert.equal(qs[0].id, "productType", "task-type asked first");
    assert.ok(qs[0].options?.includes("Landing Page"), "offers the product taxonomy as choices");
    assert.ok(qs.some((q) => q.id === "audience") && qs.some((q) => q.id === "primaryAction"));
});
test("a prompt that already names the product-type skips that question", () => {
    const qs = buildClarifyQuestions("a SaaS dashboard for analytics");
    assert.ok(!qs.some((q) => q.id === "productType"), "don't ask what we already know");
    assert.ok(qs.some((q) => q.id === "audience"), "still asks the rest");
});
test("applyClarifyAnswers folds answers into an enriched prompt", () => {
    const enriched = applyClarifyAnswers("a landing page", {
        audience: "indie game devs",
        primaryAction: "join the beta",
    });
    assert.match(enriched, /a landing page/);
    assert.match(enriched, /Audience: indie game devs\./);
    assert.match(enriched, /Primary action: join the beta\./);
});
test("no answers → the prompt is unchanged", () => {
    assert.equal(applyClarifyAnswers("x", {}), "x");
});
//# sourceMappingURL=clarify.test.js.map