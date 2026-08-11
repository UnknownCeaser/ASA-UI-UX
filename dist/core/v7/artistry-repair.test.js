import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { repairPageDocument, runV7DistinctivenessRepairLoop, } from "./artistry-repair.js";
import { marketingFixture } from "./fixtures.js";
import { createFallbackIntentPlan } from "./intent.js";
const finding = {
    category: "signature",
    severity: "major",
    message: "The controlled grid fracture is not legible in the hero.",
    evidenceNodeIds: ["hero_main"],
    viewports: ["medium", "wide"],
    suggestedAction: "adjust_variant",
};
function tool(tools, name) {
    const found = tools.find((candidate) => candidate.name === name);
    assert.ok(found, `missing tool ${name}`);
    return found;
}
test("repair agent can mutate only declared evidence targets through typed tools", async () => {
    const document = marketingFixture();
    const result = await repairPageDocument({
        document,
        intent: createFallbackIntentPlan("A governed archive"),
        findings: [finding],
        iteration: 1,
    }, {
        runAgent: async (context) => {
            assert.deepEqual(context.tools.map((candidate) => candidate.name), ["getDocument", "getCatalog", "setProps", "replaceNode", "moveNode"]);
            const setProps = tool(context.tools, "setProps");
            const rejected = await setProps.execute("outside", { nodeId: "cta_main", props: { headline: "Bypass" } });
            assert.match(rejected.content[0]?.type === "text" ? rejected.content[0].text : "", /declared evidence nodes/);
            const accepted = await setProps.execute("inside", { nodeId: "hero_main", props: { headline: "A disciplined archive, deliberately fractured." } });
            assert.match(accepted.content[0]?.type === "text" ? accepted.content[0].text : "", /accepted/);
            return {
                summary: "Strengthened the hero signature.",
                toolCalls: [
                    { name: "setProps", args: { nodeId: "cta_main" } },
                    { name: "setProps", args: { nodeId: "hero_main" } },
                ],
            };
        },
    });
    assert.equal(result.changed, true);
    assert.equal(result.document.nodes.find((node) => node.id === "hero_main")?.props.headline, "A disciplined archive, deliberately fractured.");
    assert.notEqual(result.document.nodes.find((node) => node.id === "cta_main")?.props.headline, "Bypass");
    assert.deepEqual(result.record.targetNodeIds, ["hero_main"]);
    assert.notEqual(result.record.beforeDocumentDigest, result.record.afterDocumentDigest);
});
function fakeReport(candidates, currentStatus) {
    const results = candidates.map((candidate) => ({
        candidateId: candidate.candidateId,
        archetypeId: candidate.archetypeId,
        status: candidate.archetypeId === "swiss-modernist" ? currentStatus : "accepted",
        staticAssessment: candidate.staticAssessment,
        captures: [],
        pairwise: [],
        ...(candidate.archetypeId === "swiss-modernist" && currentStatus === "eliminated" ? {
            judgement: { verifierScore: 60, signatureLegibilityScore: 50, genericityScore: 40, findings: [finding] },
            evidence: {
                version: 1,
                candidateId: candidate.candidateId,
                viewports: ["narrow", "medium", "wide"],
                verifierScore: 60,
                signatureLegibilityScore: 50,
                genericityScore: 40,
                pairwiseArchetypeDistance: { brutalist: 0.3, deco: 0.4 },
            },
            assessment: {
                version: 1,
                passed: false,
                candidateId: candidate.candidateId,
                minimumPairwiseDistance: 0.3,
                findings: ["Visual verifier score is below 80."],
            },
        } : {}),
    }));
    return {
        schemaVersion: 2,
        algorithm: "asa-structural-distance-v1",
        viewports: [
            { id: "narrow", width: 390, height: 844 },
            { id: "medium", width: 768, height: 900 },
            { id: "wide", width: 1440, height: 1000 },
        ],
        candidates: results,
        acceptedCandidateIds: results.filter((item) => item.status === "accepted").map((item) => item.candidateId),
        eliminatedCandidateIds: results.filter((item) => item.status === "eliminated").map((item) => item.candidateId),
        pendingCandidateIds: [],
    };
}
test("rendered distinctiveness loop repairs, rerenders, and stops after acceptance", async () => {
    const document = marketingFixture();
    const prompt = "A governed archive";
    const designSystem = resolveDesignSystem(getArchetype("swiss-modernist"), { id: "ds_repair", prompt });
    let evaluations = 0;
    const result = await runV7DistinctivenessRepairLoop({
        document,
        intent: createFallbackIntentPlan(prompt),
        prompt,
        designSystem,
        maxIterations: 2,
    }, {
        evaluateVisual: async (candidates) => fakeReport(candidates, evaluations++ === 0 ? "eliminated" : "accepted"),
        repair: async (options) => {
            const repaired = structuredClone(options.document);
            repaired.nodes.find((node) => node.id === "hero_main").props.headline = "Repaired signature";
            return {
                document: repaired,
                changed: true,
                record: {
                    schemaVersion: 1,
                    iteration: options.iteration,
                    targetNodeIds: ["hero_main"],
                    findings: options.findings,
                    operations: [{ name: "setProps", args: { nodeId: "hero_main" } }],
                    summary: "Repaired hero.",
                    beforeDocumentDigest: "sha256:before",
                    afterDocumentDigest: "sha256:after",
                },
            };
        },
    });
    assert.equal(evaluations, 2);
    assert.equal(result.currentCandidate.status, "accepted");
    assert.equal(result.repairs.length, 1);
    assert.equal(result.document.nodes.find((node) => node.id === "hero_main")?.props.headline, "Repaired signature");
    assert.equal(result.exhausted, false);
    assert.equal(result.stalled, false);
});
test("rendered distinctiveness loop stops before a second futile repair", async () => {
    const document = marketingFixture();
    const prompt = "A governed archive";
    const designSystem = resolveDesignSystem(getArchetype("swiss-modernist"), { id: "ds_stalled_repair", prompt });
    let evaluations = 0;
    let repairs = 0;
    const result = await runV7DistinctivenessRepairLoop({
        document,
        intent: createFallbackIntentPlan(prompt),
        prompt,
        designSystem,
        maxIterations: 2,
    }, {
        evaluateVisual: async (candidates) => {
            evaluations++;
            return fakeReport(candidates, "eliminated");
        },
        repair: async (options) => {
            repairs++;
            const repaired = structuredClone(options.document);
            repaired.nodes.find((node) => node.id === "hero_main").props.headline = `Attempt ${repairs}`;
            return {
                document: repaired,
                changed: true,
                record: {
                    schemaVersion: 1,
                    iteration: options.iteration,
                    targetNodeIds: ["hero_main"],
                    findings: options.findings,
                    operations: [{ name: "setProps", args: { nodeId: "hero_main" } }],
                    summary: "Attempted repair.",
                    beforeDocumentDigest: "sha256:before",
                    afterDocumentDigest: "sha256:after",
                },
            };
        },
    });
    assert.equal(evaluations, 2);
    assert.equal(repairs, 1);
    assert.equal(result.repairs.length, 1);
    assert.equal(result.currentCandidate.status, "eliminated");
    assert.equal(result.stalled, true);
    assert.equal(result.exhausted, false);
});
//# sourceMappingURL=artistry-repair.test.js.map