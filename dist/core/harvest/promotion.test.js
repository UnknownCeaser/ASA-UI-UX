import { test } from "node:test";
import assert from "node:assert/strict";
import { artistryCapabilityFromApprovedHarvest } from "../v7/artistry.js";
import { evaluateHarvestPromotion, harvestIsAgentVisible } from "./promotion.js";
function candidate() {
    return {
        id: "harvest_candidate_01",
        sourceDesignId: "design_01",
        archetypeId: "brutalist-maximalist",
        fingerprint: "proofsheet01",
        css: ".proof{color:var(--asa-color-fg);border-color:var(--asa-color-accent)}",
        sections: [
            { index: 0, tag: "nav", role: "nav", html: "<nav class=\"proof\">Index</nav>", components: ["nav"] },
            { index: 1, tag: "section", role: "hero", html: "<section class=\"proof\">Hero</section>", components: ["media"] },
            { index: 2, tag: "section", role: "feature-grid", html: "<section class=\"proof\">Grid</section>", components: ["card", "badge"] },
            { index: 3, tag: "section", role: "cta", html: "<section class=\"proof\">Act</section>", components: ["button"] },
            { index: 4, tag: "footer", role: "footer", html: "<footer class=\"proof\">Close</footer>", components: ["nav"] },
        ],
        roleOrder: ["nav", "hero", "feature-grid", "cta", "footer"],
    };
}
function qualifiedEvidence() {
    return {
        license: "asa-generated",
        sourceAccepted: true,
        independentSourceDesignIds: ["design_01", "design_02"],
        accessibility: "pass",
        responsive: "pass",
        visualDistinctivenessScore: 86,
        visualGatePassed: true,
    };
}
test("harvest promotion automatically discovers candidates but keeps them out of the agent catalog", () => {
    const template = candidate();
    template.promotion = evaluateHarvestPromotion(template, { now: () => new Date("2026-07-13T00:00:00Z") });
    assert.equal(template.promotion.state, "candidate");
    assert.ok(template.promotion.score >= 80);
    assert.equal(harvestIsAgentVisible(template), false);
    assert.throws(() => artistryCapabilityFromApprovedHarvest(template, ["Hero"], "asa-art-direction"), /Only an approved harvest/);
});
test("browser and visual evidence automatically promote a repeated harvest to trial", () => {
    const template = candidate();
    template.promotion = evaluateHarvestPromotion(template, {
        evidence: qualifiedEvidence(),
        now: () => new Date("2026-07-13T00:00:00Z"),
    });
    assert.equal(template.promotion.state, "trial");
    assert.equal(harvestIsAgentVisible(template), false);
});
test("attributable approval promotes a qualified harvest into a governed artistry capability", () => {
    const template = candidate();
    template.promotion = evaluateHarvestPromotion(template, {
        evidence: {
            ...qualifiedEvidence(),
            reviewerApproval: { reviewer: "art-director@example.test", approvedAt: "2026-07-13T01:00:00Z" },
        },
        now: () => new Date("2026-07-13T01:00:00Z"),
    });
    assert.equal(template.promotion.state, "approved");
    assert.equal(harvestIsAgentVisible(template), true);
    const capability = artistryCapabilityFromApprovedHarvest(template, ["Hero", "FeatureGrid"], "asa-art-direction");
    assert.equal(capability.status, "approved");
    assert.equal(capability.source, "harvest");
    assert.deepEqual(capability.compatibleArchetypeIds, ["brutalist-maximalist"]);
});
test("unsafe harvested behavior remains quarantined regardless of its nominal score", () => {
    const template = candidate();
    template.sections[1].html += "<script>alert(1)</script>";
    const promotion = evaluateHarvestPromotion(template, {
        evidence: {
            ...qualifiedEvidence(),
            reviewerApproval: { reviewer: "art-director@example.test", approvedAt: "2026-07-13T01:00:00Z" },
        },
    });
    assert.equal(promotion.state, "quarantined");
    assert.ok(promotion.findings.some((finding) => finding.includes("Executable behavior")));
});
test("a rejected or visually failed source cannot be promoted by reviewer approval", () => {
    for (const evidence of [
        { ...qualifiedEvidence(), sourceAccepted: false },
        { ...qualifiedEvidence(), visualGatePassed: false },
    ]) {
        const template = candidate();
        template.promotion = evaluateHarvestPromotion(template, {
            evidence: {
                ...evidence,
                reviewerApproval: { reviewer: "art-director@example.test", approvedAt: "2026-07-13T01:00:00Z" },
            },
        });
        assert.notEqual(template.promotion.state, "approved");
        assert.equal(harvestIsAgentVisible(template), false);
        assert.throws(() => artistryCapabilityFromApprovedHarvest(template, ["Hero"], "asa-art-direction"), /Only an approved harvest/);
    }
});
//# sourceMappingURL=promotion.test.js.map