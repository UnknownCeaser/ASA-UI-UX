import { test } from "node:test";
import assert from "node:assert/strict";
import { createProductionVisualJudge, V7VisualJudgeUnavailableError } from "./visual-judge.js";
import { JobCostMeter } from "../generation/cost-meter.js";
import { Type } from "@sinclair/typebox";
import { completeDeepInfraAnthropicVisualJudgement, completeDeepInfraVisualJudgement, } from "./deepinfra-visual-completion.js";
function model(input) {
    return {
        id: "fixture-vision-model",
        name: "fixture-vision-model",
        api: "anthropic-messages",
        provider: "anthropic",
        baseUrl: "https://example.invalid",
        reasoning: false,
        input,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 100_000,
        maxTokens: 4_096,
    };
}
const candidate = {
    candidateId: "candidate_swiss",
    archetypeId: "swiss-modernist",
    html: "<html></html>",
    staticAssessment: {
        version: 1,
        passed: true,
        score: 100,
        minimumScore: 80,
        signatureMoveId: "disciplined-grid-fracture",
        compositionFingerprint: "fnv1a64:test",
        evidenceNodeIds: ["nav_main", "hero_main", "features_main"],
        findings: [],
    },
    verifierRubric: ["Grid alignment is visibly intentional."],
};
const viewports = [
    { id: "narrow", width: 390, height: 844 },
    { id: "medium", width: 768, height: 900 },
    { id: "wide", width: 1440, height: 1000 },
];
function judgementArguments(overrides = {}) {
    return {
        verifierScore: 91,
        signatureLegibilityScore: 88,
        genericityScore: 12,
        hierarchyUsabilityScore: 90,
        responsiveCoherenceScore: 86,
        releaseRecommendation: true,
        findings: [],
        ...overrides,
    };
}
test("production judge refuses a configured text-only model before sending screenshots", async () => {
    let called = false;
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: model(["text"]) }),
        complete: async () => {
            called = true;
            throw new Error("must not run");
        },
    });
    await assert.rejects(judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from("png") })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    }), V7VisualJudgeUnavailableError);
    assert.equal(called, false);
});
test("production judge checks the per-job spend guard before sending images", async () => {
    let called = false;
    const meter = new JobCostMeter({ ceilingUsd: 0.01, reservePerCallUsd: 0.02 });
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: model(["text", "image"]) }),
        meter,
        complete: async () => {
            called = true;
            throw new Error("must not run");
        },
    });
    await assert.rejects(judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from("png") })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    }), /Job spend guard stopped before the next provider call/);
    assert.equal(called, false);
});
test("production judge sends viewport and complete-page evidence and accepts only the forced structured tool", async () => {
    let context;
    const meter = new JobCostMeter();
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: model(["text", "image"]), apiKey: "fixture-key" }),
        now: () => 123,
        meter,
        complete: async (_model, received) => {
            context = received;
            return {
                role: "assistant",
                provider: "anthropic",
                model: "fixture-vision-model",
                api: "anthropic-messages",
                timestamp: 124,
                stopReason: "toolUse",
                usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
                content: [{
                        type: "toolCall",
                        id: "judge_1",
                        name: "submit_visual_distinctiveness_judgement",
                        arguments: judgementArguments(),
                    }],
            };
        },
    });
    const result = await judge({
        candidate,
        captures: viewports.map((viewport) => ({
            viewport,
            png: Buffer.from(`png-${viewport.id}`),
            ...(viewport.id === "wide" ? {
                fullPagePng: Buffer.from("wide-full-page"),
                evidenceNodes: [
                    { nodeId: "hero_main", png: Buffer.from("hero-crop") },
                    { nodeId: "features_main", png: Buffer.from("features-crop") },
                ],
            } : {}),
        })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    });
    assert.equal(result.verifierScore, 91);
    assert.equal(result.provenance?.judgeKind, "model");
    assert.equal(result.provenance?.modelId, "fixture-vision-model");
    assert.equal(result.provenance?.rubricVersion, 2);
    assert.equal(result.releaseRecommendation, true);
    assert.match(result.provenance?.promptDigest ?? "", /^sha256:[a-f0-9]{64}$/);
    const content = context?.messages[0]?.role === "user" ? context.messages[0].content : [];
    assert.equal(Array.isArray(content) ? content.filter((part) => part.type === "image").length : 0, 6);
    const labels = Array.isArray(content)
        ? content.filter((part) => part.type === "text").map((part) => part.text).join("\n")
        : "";
    assert.match(labels, /WIDE FULL-PAGE AUDIT/);
    assert.match(labels, /WIDE EVIDENCE CROP — node features_main/);
    assert.match(Array.isArray(content) && content[0]?.type === "text" ? content[0].text : "", /hero_main/);
    assert.match(context?.systemPrompt ?? "", /Responsive stacking, changed column count, or reordered emphasis is not itself a defect/);
    assert.match(context?.systemPrompt ?? "", /screenshot edge is not evidence that below-fold content is omitted/i);
    assert.equal(meter.snapshot().roles.find((role) => role.role === "visual-judge")?.input, 1);
});
test("production judge batches three complete-page candidates into one structured provider call", async () => {
    let calls = 0;
    let context;
    let receivedToolChoice;
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: model(["text", "image"]), apiKey: "fixture-key" }),
        now: () => 321,
        completeFull: async (_model, received, options) => {
            calls += 1;
            context = received;
            receivedToolChoice = options?.toolChoice;
            return {
                role: "assistant", provider: "anthropic", model: "fixture-vision-model", api: "anthropic-messages",
                timestamp: 322, stopReason: "toolUse",
                usage: { input: 3, output: 3, cacheRead: 0, cacheWrite: 0, totalTokens: 6,
                    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
                content: [{
                        type: "toolCall", id: "batch_1", name: "submit_visual_distinctiveness_batch",
                        arguments: {
                            judgements: ["candidate_swiss", "candidate_brutalist", "candidate_deco"].map((candidateId) => ({
                                candidateId,
                                ...judgementArguments(),
                            })),
                        },
                    }],
            };
        },
    });
    const inputs = [
        { candidateId: "candidate_swiss", archetypeId: "swiss-modernist" },
        { candidateId: "candidate_brutalist", archetypeId: "brutalist-maximalist" },
        { candidateId: "candidate_deco", archetypeId: "art-deco-luxe" },
    ].map(({ candidateId, archetypeId }) => ({
        candidate: { ...candidate, candidateId, archetypeId },
        captures: viewports.map((viewport) => ({
            viewport,
            png: Buffer.from(`${candidateId}-${viewport.id}`),
            ...(viewport.id === "wide" ? {
                fullPagePng: Buffer.from(`${candidateId}-full`),
                evidenceNodes: [
                    { nodeId: "hero_main", png: Buffer.from(`${candidateId}-hero`) },
                    { nodeId: "features_main", png: Buffer.from(`${candidateId}-features`) },
                ],
            } : {}),
        })),
        pairwiseArchetypeDistance: { siblingA: 0.3, siblingB: 0.4 },
    }));
    const result = await judge.batch(inputs);
    assert.equal(calls, 1);
    assert.equal(result.size, 3);
    assert.equal(result.get("candidate_deco")?.verifierScore, 91);
    assert.equal(result.get("candidate_swiss")?.provenance?.rubricVersion, 2);
    assert.deepEqual(receivedToolChoice, { type: "tool", name: "submit_visual_distinctiveness_batch" });
    const content = context?.messages[0]?.role === "user" ? context.messages[0].content : [];
    assert.equal(Array.isArray(content) ? content.filter((part) => part.type === "image").length : 0, 18);
    const labels = Array.isArray(content)
        ? content.filter((part) => part.type === "text").map((part) => part.text).join("\n")
        : "";
    assert.match(labels, /CANDIDATE candidate_deco — WIDE FULL-PAGE AUDIT/);
    assert.match(context?.systemPrompt ?? "", /one judgement for every candidate ID/i);
});
test("production judge uses the full provider path so named Anthropic tool choice is not dropped", async () => {
    let calls = 0;
    let receivedToolChoice;
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: model(["text", "image"]), apiKey: "fixture-key" }),
        completeFull: async (_model, _context, options) => {
            calls += 1;
            receivedToolChoice = options?.toolChoice;
            return {
                role: "assistant", provider: "anthropic", model: "fixture-vision-model", api: "anthropic-messages",
                timestamp: 1, stopReason: "toolUse",
                usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2,
                    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
                content: [{
                        type: "toolCall", id: "forced_1", name: "submit_visual_distinctiveness_judgement",
                        arguments: judgementArguments(),
                    }],
            };
        },
    });
    const result = await judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from(`png-${viewport.id}`) })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    });
    assert.equal(calls, 1);
    assert.deepEqual(receivedToolChoice, {
        type: "tool",
        name: "submit_visual_distinctiveness_judgement",
    });
    assert.equal(result.verifierScore, 91);
});
test("production judge rejects a failing score with no actionable finding", async () => {
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: model(["text", "image"]) }),
        complete: async () => ({
            content: [{
                    type: "toolCall",
                    id: "judge_2",
                    name: "submit_visual_distinctiveness_judgement",
                    arguments: judgementArguments({
                        verifierScore: 50,
                        signatureLegibilityScore: 50,
                        genericityScore: 60,
                        hierarchyUsabilityScore: 50,
                        responsiveCoherenceScore: 50,
                        releaseRecommendation: false,
                    }),
                }],
        }),
    });
    await assert.rejects(judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from("png") })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    }), /without an actionable finding/);
});
test("rubric-v2 release rejection requires a major visible blocker", async () => {
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: model(["text", "image"]) }),
        complete: async () => ({
            content: [{
                    type: "toolCall",
                    id: "judge_minor_only",
                    name: "submit_visual_distinctiveness_judgement",
                    arguments: judgementArguments({
                        releaseRecommendation: false,
                        findings: [{
                                category: "responsive",
                                severity: "minor",
                                message: "The narrow composition changes its column count.",
                                evidenceNodeIds: ["hero_main"],
                                viewports: ["narrow"],
                                suggestedAction: "adjust_variant",
                            }],
                    }),
                }],
        }),
    });
    await assert.rejects(judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from("png") })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    }), /without an actionable finding/);
});
test("production judge uses auto tool choice for DeepInfra and still requires the exact structured call", async () => {
    let receivedToolChoice;
    const deepinfra = {
        ...model(["text", "image"]), provider: "deepinfra", api: "openai-completions",
    };
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: deepinfra, apiKey: "fixture-key" }),
        complete: async (_model, _context, options) => {
            receivedToolChoice = options?.toolChoice;
            return {
                content: [{
                        type: "toolCall", id: "judge_deepinfra", name: "submit_visual_distinctiveness_judgement",
                        arguments: judgementArguments(),
                    }],
            };
        },
    });
    const result = await judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from(`png-${viewport.id}`) })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    });
    assert.equal(receivedToolChoice, "auto");
    assert.equal(result.verifierScore, 91);
});
test("DeepInfra visual completion uses non-streaming image/tool transport and preserves provider cost", async () => {
    const deepinfra = {
        ...model(["text", "image"]),
        id: "anthropic/claude-sonnet-5",
        provider: "deepinfra",
        baseUrl: "https://api.deepinfra.test/v1/openai",
        api: "openai-completions",
        cost: { input: 2, output: 10, cacheRead: 2, cacheWrite: 2 },
    };
    let payload;
    const response = await completeDeepInfraVisualJudgement(deepinfra, {
        systemPrompt: "Judge only visible evidence.",
        messages: [{
                role: "user",
                timestamp: 1,
                content: [
                    { type: "text", text: "Inspect." },
                    { type: "image", data: "cG5n", mimeType: "image/png" },
                ],
            }],
        tools: [{ name: "submit", description: "Submit result.", parameters: Type.Object({ score: Type.Number() }) }],
    }, { apiKey: "secret-test-key", maxTokens: 123 }, {
        now: () => 2,
        fetch: async (input, init) => {
            assert.equal(String(input), "https://api.deepinfra.test/v1/openai/chat/completions");
            payload = JSON.parse(String(init?.body));
            assert.equal((init?.headers)["authorization"], "Bearer secret-test-key");
            return new Response(JSON.stringify({
                id: "response_1",
                model: "anthropic/claude-sonnet-5",
                choices: [{
                        finish_reason: "tool_calls",
                        message: { content: "", tool_calls: [{ id: "call_1", function: { name: "submit", arguments: "{\"score\":91}" } }] },
                    }],
                usage: { prompt_tokens: 500, completion_tokens: 100, total_tokens: 600, estimated_cost: 0.002 },
            }), { status: 200, headers: { "content-type": "application/json" } });
        },
    });
    assert.equal(payload?.["stream"], false);
    assert.equal(payload?.["tool_choice"], "auto");
    assert.equal(response.stopReason, "toolUse");
    assert.equal(response.content.find((part) => part.type === "toolCall")?.name, "submit");
    assert.equal(response.usage.cost.total, 0.002);
});
test("DeepInfra visual completion accepts partner-style tool input without weakening schema ownership", async () => {
    const deepinfra = {
        ...model(["text", "image"]), provider: "deepinfra", baseUrl: "https://api.deepinfra.test/v1/openai",
        api: "openai-completions",
    };
    const response = await completeDeepInfraVisualJudgement(deepinfra, {
        messages: [{ role: "user", timestamp: 1, content: "Inspect." }],
        tools: [{ name: "submit", description: "Submit result.", parameters: Type.Object({ score: Type.Number() }) }],
    }, { apiKey: "secret-test-key" }, {
        fetch: async () => new Response(JSON.stringify({
            choices: [{ finish_reason: "tool_calls", message: {
                        tool_calls: [{ id: "call_partner", function: { name: "submit" }, input: { score: 91 } }],
                    } }],
            usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }), { status: 200, headers: { "content-type": "application/json" } }),
    });
    const call = response.content.find((part) => part.type === "toolCall");
    assert.deepEqual(call?.arguments, { score: 91 });
});
test("DeepInfra Anthropic completion sends native images and a forced named tool without streaming", async () => {
    const deepinfra = {
        ...model(["text", "image"]),
        id: "anthropic/claude-sonnet-5",
        provider: "deepinfra",
        baseUrl: "https://api.deepinfra.test/anthropic",
        cost: { input: 2, output: 10, cacheRead: 2, cacheWrite: 2 },
    };
    let payload;
    const response = await completeDeepInfraAnthropicVisualJudgement(deepinfra, {
        systemPrompt: "Judge visible evidence.",
        messages: [{ role: "user", timestamp: 1, content: [
                    { type: "text", text: "Inspect." },
                    { type: "image", data: "cG5n", mimeType: "image/png" },
                ] }],
        tools: [{ name: "submit", description: "Submit result.", parameters: Type.Object({ score: Type.Number() }) }],
    }, { apiKey: "secret-test-key", maxTokens: 321, temperature: 0 }, {
        now: () => 2,
        fetch: async (input, init) => {
            assert.equal(String(input), "https://api.deepinfra.test/anthropic/v1/messages");
            payload = JSON.parse(String(init?.body));
            assert.equal((init?.headers)["x-api-key"], "secret-test-key");
            return new Response(JSON.stringify({
                id: "msg_1", model: "anthropic/claude-sonnet-5", stop_reason: "tool_use",
                content: [{ type: "tool_use", id: "tool_1", name: "submit", input: { score: 91 } }],
                usage: { input_tokens: 500, output_tokens: 100, estimated_cost: 0.002 },
            }), { status: 200, headers: { "content-type": "application/json" } });
        },
    });
    assert.equal(payload?.stream, false);
    assert.deepEqual(payload?.tool_choice, { type: "tool", name: "submit" });
    assert.equal(payload?.messages[0].content[1].source.media_type, "image/png");
    assert.equal(response.stopReason, "toolUse");
    assert.equal(response.content.find((part) => part.type === "toolCall")?.name, "submit");
    assert.equal(response.usage.cost.total, 0.002);
});
test("production judge retries one schema-empty DeepInfra tool call and meters both attempts", async () => {
    const deepinfra = { ...model(["text", "image"]), provider: "deepinfra" };
    const meter = new JobCostMeter();
    let calls = 0;
    let repairPrompt = "";
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: deepinfra, apiKey: "fixture-key" }),
        meter,
        complete: async (_model, context) => {
            calls += 1;
            if (calls === 2) {
                const message = context.messages[0];
                const parts = message?.role === "user" && Array.isArray(message.content) ? message.content : [];
                repairPrompt = parts.filter((part) => part.type === "text").at(-1)?.text ?? "";
            }
            return {
                role: "assistant", provider: "deepinfra", model: deepinfra.id, api: deepinfra.api,
                timestamp: calls, stopReason: "toolUse",
                usage: { input: 10, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 11,
                    cost: { input: 0.01, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.01 } },
                content: [{
                        type: "toolCall", id: `retry_${calls}`, name: "submit_visual_distinctiveness_judgement",
                        arguments: calls === 1
                            ? {}
                            : judgementArguments(),
                    }],
            };
        },
    });
    const result = await judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from(`png-${viewport.id}`) })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    });
    assert.equal(result.verifierScore, 91);
    assert.equal(calls, 2);
    assert.match(repairPrompt, /previous tool input was invalid/i);
    assert.match(repairPrompt, /exact enum values/i);
    assert.equal(meter.snapshot().roles[0]?.calls, 2);
});
test("production judge retries one empty DeepInfra transport error", async () => {
    const deepinfra = { ...model(["text", "image"]), provider: "deepinfra" };
    let calls = 0;
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: deepinfra, apiKey: "fixture-key" }),
        complete: async () => {
            calls += 1;
            if (calls === 1)
                return { content: [], stopReason: "error" };
            return {
                role: "assistant", provider: "deepinfra", model: deepinfra.id, api: deepinfra.api,
                timestamp: calls, stopReason: "toolUse",
                usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2,
                    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
                content: [{
                        type: "toolCall", id: "transport_recovery", name: "submit_visual_distinctiveness_judgement",
                        arguments: judgementArguments(),
                    }],
            };
        },
    });
    const result = await judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from(`png-${viewport.id}`) })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    });
    assert.equal(result.verifierScore, 91);
    assert.equal(calls, 2);
});
test("production judge uses low reasoning and retries a reasoning-only xAI transport error", async () => {
    const xai = {
        ...model(["text", "image"]),
        id: "grok-4.5",
        provider: "xai",
        api: "openai-completions",
        reasoning: true,
        compat: { supportsReasoningEffort: true },
    };
    let calls = 0;
    let reasoning;
    let timeoutMs;
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: xai, apiKey: "fixture-key" }),
        complete: async (_model, _context, options) => {
            calls += 1;
            reasoning = options?.reasoning;
            timeoutMs = options?.timeoutMs;
            if (calls === 1) {
                return {
                    role: "assistant", provider: "xai", model: xai.id, api: xai.api,
                    timestamp: 1, stopReason: "error",
                    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0,
                        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
                    content: [{ type: "thinking", thinking: "partial reasoning" }],
                };
            }
            return {
                role: "assistant", provider: "xai", model: xai.id, api: xai.api,
                timestamp: 2, stopReason: "toolUse",
                usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2,
                    cost: { input: 0.01, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.01 } },
                content: [{
                        type: "toolCall", id: "xai_recovery", name: "submit_visual_distinctiveness_judgement",
                        arguments: judgementArguments(),
                    }],
            };
        },
    });
    const result = await judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from(`png-${viewport.id}`) })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    });
    assert.equal(result.verifierScore, 91);
    assert.equal(calls, 2);
    assert.equal(reasoning, "low");
    assert.equal(timeoutMs, 3_600_000);
});
test("production judge recovers from two consecutive empty DeepInfra transport errors", async () => {
    const deepinfra = { ...model(["text", "image"]), provider: "deepinfra" };
    let calls = 0;
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: deepinfra, apiKey: "fixture-key" }),
        complete: async () => {
            calls += 1;
            if (calls < 3)
                return { content: [], stopReason: "error" };
            return {
                role: "assistant", provider: "deepinfra", model: deepinfra.id, api: deepinfra.api,
                timestamp: calls, stopReason: "toolUse",
                usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2,
                    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
                content: [{
                        type: "toolCall", id: "transport_recovery_2", name: "submit_visual_distinctiveness_judgement",
                        arguments: judgementArguments(),
                    }],
            };
        },
    });
    const result = await judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from(`png-${viewport.id}`) })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    });
    assert.equal(result.verifierScore, 91);
    assert.equal(calls, 3);
});
test("production judge does not duplicate an expensive DeepInfra request when the forced tool is absent", async () => {
    const deepinfra = { ...model(["text", "image"]), provider: "deepinfra" };
    let calls = 0;
    const judge = createProductionVisualJudge({
        resolveModel: () => ({ model: deepinfra, apiKey: "fixture-key" }),
        complete: async () => {
            calls += 1;
            return { content: [{ type: "text", text: "No tool." }], stopReason: "stop" };
        },
    });
    await assert.rejects(judge({
        candidate,
        captures: viewports.map((viewport) => ({ viewport, png: Buffer.from(`png-${viewport.id}`) })),
        pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
    }), /stop: stop; content: text/);
    assert.equal(calls, 1);
});
//# sourceMappingURL=visual-judge.test.js.map