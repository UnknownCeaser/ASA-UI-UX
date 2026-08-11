import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { evaluateRenderedDistinctiveness, phase3AcceptedCandidateIds, structuralImageDistance, } from "./visual-evidence.js";
import { prepareV7VisualCandidateSet } from "./visual-candidates.js";
import { editorialFixture, marketingFixture } from "./fixtures.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
function screenshot(background, geometry = "left") {
    const canvas = createCanvas(160, 100);
    const context = canvas.getContext("2d");
    context.fillStyle = background;
    context.fillRect(0, 0, 160, 100);
    if (geometry !== "flat") {
        context.fillStyle = background === "#ffffff" ? "#111111" : "#ffffff";
        context.fillRect(geometry === "left" ? 8 : 92, 8, 60, 84);
        context.fillStyle = "#ff3b00";
        context.fillRect(geometry === "left" ? 76 : 8, 48, 60, 12);
    }
    return canvas.toBuffer("image/png");
}
const passingStatic = {
    version: 1,
    passed: true,
    score: 100,
    minimumScore: 80,
    signatureMoveId: "test-move",
    compositionFingerprint: "fnv1a64:test",
    evidenceNodeIds: ["hero"],
    findings: [],
};
const candidates = ["swiss-modernist", "brutalist-maximalist", "art-deco-luxe"].map((archetypeId) => ({
    candidateId: `candidate_${archetypeId}`,
    archetypeId,
    html: `<html><body>${archetypeId}</body></html>`,
    staticAssessment: passingStatic,
    verifierRubric: ["The signature move is visible."],
}));
function capturer(buffers) {
    return async (items, viewports) => items.map((candidate, index) => ({
        candidateId: candidate.candidateId,
        archetypeId: candidate.archetypeId,
        captures: viewports.map((viewport) => ({ viewport, png: buffers[index] })),
    }));
}
test("structural image distance is deterministic and cannot pass on palette alone", async () => {
    const left = screenshot("#ffffff", "left");
    assert.equal(await structuralImageDistance(left, left), 0);
    const paletteOnly = await structuralImageDistance(screenshot("#ffffff", "flat"), screenshot("#000000", "flat"));
    assert.ok(paletteOnly < 0.2, `palette-only distance was ${paletteOnly}`);
    const geometry = await structuralImageDistance(left, screenshot("#ffffff", "right"));
    assert.ok(geometry > 0.2, `structural distance was ${geometry}`);
});
test("mechanical measurements remain pending without a visual judge", async () => {
    const report = await evaluateRenderedDistinctiveness(candidates, {
        capture: capturer([screenshot("#ffffff", "left"), screenshot("#ffffff", "right"), screenshot("#ffffff", "flat")]),
    });
    assert.deepEqual(report.pendingCandidateIds, candidates.map((item) => item.candidateId));
    assert.deepEqual(report.acceptedCandidateIds, []);
    assert.deepEqual(phase3AcceptedCandidateIds(report), []);
    assert.ok(report.candidates.every((item) => item.captures.length === 3 && item.evidence === undefined));
});
test("Phase 3 eliminates failed visual judgement before ranking", async () => {
    const report = await evaluateRenderedDistinctiveness(candidates, {
        capture: capturer([screenshot("#ffffff", "left"), screenshot("#ffffff", "right"), screenshot("#ffffff", "flat")]),
        judge: async ({ candidate }) => candidate.archetypeId === "swiss-modernist"
            ? { verifierScore: 95, signatureLegibilityScore: 92, genericityScore: 5, findings: [] }
            : {
                verifierScore: 60,
                signatureLegibilityScore: 55,
                genericityScore: 50,
                findings: [{
                        category: "signature",
                        severity: "major",
                        message: "The signature move is not visually legible.",
                        evidenceNodeIds: ["hero"],
                        viewports: ["wide"],
                        suggestedAction: "adjust_variant",
                    }],
            },
    });
    assert.deepEqual(phase3AcceptedCandidateIds(report), ["candidate_swiss-modernist"]);
    assert.ok(report.eliminatedCandidateIds.includes("candidate_brutalist-maximalist"));
    assert.ok(!phase3AcceptedCandidateIds(report).includes("candidate_brutalist-maximalist"));
    assert.ok(report.candidates.every((item) => item.evidence !== undefined && item.assessment !== undefined));
});
test("Phase 3 uses one exact batched judge result when the adapter supports it", async () => {
    let singleCalls = 0;
    let batchCalls = 0;
    const judge = (async () => {
        singleCalls += 1;
        throw new Error("single path must not run");
    });
    judge.batch = async (inputs) => {
        batchCalls += 1;
        return new Map(inputs.map((input) => [input.candidate.candidateId, {
                verifierScore: 95,
                signatureLegibilityScore: 92,
                genericityScore: 5,
                findings: [],
            }]));
    };
    const report = await evaluateRenderedDistinctiveness(candidates, {
        capture: capturer([screenshot("#ffffff", "left"), screenshot("#ffffff", "right"), screenshot("#ffffff", "flat")]),
        judge,
    });
    assert.equal(batchCalls, 1);
    assert.equal(singleCalls, 0);
    assert.equal(report.acceptedCandidateIds.length, 3);
    assert.deepEqual(report.pendingCandidateIds, []);
});
test("candidate fan-out is bounded and requires two sibling comparisons", async () => {
    await assert.rejects(evaluateRenderedDistinctiveness(candidates.slice(0, 2), { capture: capturer([screenshot("#fff"), screenshot("#000")]) }), /3 to 24 candidates/);
    const overBound = Array.from({ length: 25 }, (_, index) => ({
        ...candidates[index % candidates.length],
        candidateId: `over-bound-${index}`,
    }));
    await assert.rejects(evaluateRenderedDistinctiveness(overBound), /3 to 24 candidates/);
});
test("semantic fan-out creates one compilable projection per supported marketing identity", () => {
    const document = marketingFixture("swiss-modernist");
    const current = resolveDesignSystem(getArchetype("swiss-modernist"), { id: "ds_current", prompt: "A governed archive" });
    const prepared = prepareV7VisualCandidateSet(document, "A governed archive", current);
    assert.equal(prepared.candidates.length, 24);
    assert.equal(new Set(prepared.candidates.map((item) => item.archetypeId)).size, 24);
    assert.equal(prepared.candidates.find((item) => item.candidateId === prepared.currentCandidateId)?.archetypeId, "swiss-modernist");
    assert.ok(prepared.candidates.every((item) => item.staticAssessment.passed && item.html.includes("<!doctype html>")));
    assert.ok(prepared.candidates.find((item) => item.archetypeId === "cyberpunk-hud")?.document.nodes.some((node) => node.component === "TelemetryRail"));
    assert.ok(prepared.candidates.find((item) => item.archetypeId === "liquid-text")?.document.nodes.some((node) => node.component === "FlowField"));
    assert.ok(prepared.candidates.find((item) => item.archetypeId === "glitch-broken")?.document.nodes.some((node) => node.component === "SignalFrame"));
    assert.ok(prepared.candidates.find((item) => item.archetypeId === "diorama-aquarium")?.document.nodes.some((node) => node.component === "DioramaStage"));
    assert.ok(prepared.candidates.find((item) => item.archetypeId === "steampunk")?.document.nodes.some((node) => node.component === "InstrumentPanel"));
    assert.equal(prepared.candidates.find((item) => item.archetypeId === "swiss-modernist")?.document.id, document.id);
    assert.match(prepared.candidates.find((item) => item.archetypeId === "art-deco-luxe").document.id, /projection_art-deco-luxe$/);
});
test("editorial fan-out selects each identity's governed editorial signature", () => {
    const document = editorialFixture("swiss-modernist");
    const current = resolveDesignSystem(getArchetype("swiss-modernist"), { id: "ds_editorial", prompt: "A magazine catalog" });
    const prepared = prepareV7VisualCandidateSet(document, "A magazine catalog", current);
    assert.equal(prepared.candidates.length, 24);
    assert.ok(prepared.candidates.every((item) => item.staticAssessment.passed && item.document.kind === "editorial"));
    assert.deepEqual(prepared.candidates.map((item) => item.document.artistry.signatureMoveId), ["corporate-international-editorial-signature", "swiss-gone-feral-editorial-signature", "gatsby-maximal-editorial-signature", "nursery-quiet-editorial-signature", "milspec-avionics-editorial-signature", "dessau-workshop-editorial-signature", "swiss-annual-report-editorial-signature", "aerospace-vellum-editorial-signature", "cathedral-glass-editorial-signature", "1963-art-department-editorial-signature", "corporate-1997-editorial-signature", "broadsheet-motion-editorial-signature", "a24-hushed-editorial-signature", "ember-gloom-editorial-signature", "corporate-punk-editorial-signature", "gray-lady-editorial-signature", "mainframe-green-editorial-signature", "museum-void-editorial-signature", "plotter-classical-editorial-signature", "incunabula-editorial-signature", "analog-decay-editorial-signature", "abyssal-aquarium-editorial-signature", "mercury-atelier-editorial-signature", "patent-office-austere-editorial-signature"]);
});
//# sourceMappingURL=visual-evidence.test.js.map