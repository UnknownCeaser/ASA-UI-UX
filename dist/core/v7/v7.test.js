import { test } from "node:test";
import assert from "node:assert/strict";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { compilePageDocument } from "./compiler.js";
import { editorialFixture, marketingFixture } from "./fixtures.js";
import { onAccentColor, renderV7Css } from "./renderer-preact.js";
import { renderPageDocument } from "./render-page-document.js";
import { validatePageDocument } from "./validate.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { ArtistryCapabilityCatalog, assessVisualDistinctiveness } from "./artistry.js";
import { migratePageDocument } from "./migrate.js";
function designSystem(archetypeId) {
    const archetype = getArchetype(archetypeId);
    assert.ok(archetype, `missing fixture archetype ${archetypeId}`);
    return resolveDesignSystem(archetype, { id: `ds_${archetypeId}`, prompt: "ASA v7 fixture" });
}
test("v7 catalog exposes the governed expression set and a stable lockfile", () => {
    assert.equal(V7_COMPONENT_CATALOG.list().length, 31);
    assert.equal(V7_COMPONENT_CATALOG.get("Plate")?.role, "pattern");
    const a = V7_COMPONENT_CATALOG.lockfile();
    const b = V7_COMPONENT_CATALOG.lockfile();
    assert.deepEqual(a, b);
    assert.match(a.digest, /^fnv1a64:[a-f0-9]{16}$/);
    assert.equal(a.components.Hero, 1);
    assert.equal(a.components.Image, 1);
    assert.equal(a.components.EditorialMasthead, 1);
    assert.equal(a.components.StoryIndex, 1);
    assert.equal(a.components.ArticleBody, 1);
    assert.equal(a.components.TelemetryRail, 1);
    assert.equal(a.components.SceneField, 1);
    assert.equal(a.components.DioramaStage, 1);
    assert.equal(a.components.InstrumentPanel, 1);
});
test("valid PageDocument compiles with archetype recipes and source map", () => {
    const result = compilePageDocument(marketingFixture());
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    assert.equal(result.page?.nodes.length, 5);
    assert.equal(result.page?.nodes[1]?.component, "Hero");
    assert.equal(result.page?.nodes[1]?.variant, "split");
    assert.equal(result.page?.sourceMap.hero_main, "/nodes/1");
});
test("same semantic fixture resolves distinct archetype recipes", () => {
    const brutalist = compilePageDocument(marketingFixture("brutalist-maximalist"));
    const deco = compilePageDocument(marketingFixture("art-deco-luxe"));
    assert.equal(brutalist.page?.nodes[1]?.variant, "data-led");
    assert.equal(brutalist.page?.nodes[2]?.variant, "ruled-list");
    assert.equal(deco.page?.nodes[1]?.variant, "symmetric");
    assert.equal(deco.page?.nodes[2]?.variant, "ornamental");
    // The recipes resolve differently — and the composition fingerprint deliberately does NOT follow
    // them. This is the same document twice; its author named no variant either time, so the only
    // difference between these two pages is which register was applied to them. Hashing the resolved
    // variants reported that as two distinct compositions, which is how a cross-page-sameness metric
    // came to measure the register instead of the page. Identical here is the correct reading.
    assert.equal(brutalist.page?.distinctiveness.compositionFingerprint, deco.page?.distinctiveness.compositionFingerprint);
    assert.equal(brutalist.page?.distinctiveness.passed, true);
    assert.ok((brutalist.page?.distinctiveness.score ?? 0) >= 80);
    // …and the range finding now fires, because neither page chose a variant.
    assert.ok(brutalist.page?.distinctiveness.findings.some((item) => item.includes("authored variant range")));
});
test("authored variants separate two pages the register would have collapsed", () => {
    const brutalist = marketingFixture("brutalist-maximalist");
    const deco = marketingFixture("art-deco-luxe");
    // One page decides for itself; the other takes what it is given.
    brutalist.nodes[1].variant = "poster";
    const authored = compilePageDocument(brutalist);
    const inherited = compilePageDocument(deco);
    assert.equal(authored.page?.nodes[1]?.origin.variant, "authored");
    assert.equal(inherited.page?.nodes[1]?.origin.variant, "inherited");
    assert.notEqual(authored.page?.distinctiveness.compositionFingerprint, inherited.page?.distinctiveness.compositionFingerprint);
});
test("rendered CSS keeps generic font-family fallbacks as CSS keywords", () => {
    const css = renderV7Css(designSystem("terminal-interactive"));
    assert.match(css, /--asa-font-mono:"JetBrains Mono",monospace;/);
    assert.doesNotMatch(css, /--asa-font-mono:[^;]*"monospace"/);
});
test("editorial documents resolve a distinct governed composition for every archetype", () => {
    const swiss = compilePageDocument(editorialFixture("swiss-modernist"));
    const brutalist = compilePageDocument(editorialFixture("brutalist-maximalist"));
    const deco = compilePageDocument(editorialFixture("art-deco-luxe"));
    for (const result of [swiss, brutalist, deco]) {
        assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
        assert.equal(result.page?.kind, "editorial");
        assert.equal(result.page?.distinctiveness.passed, true);
    }
    assert.equal(swiss.page?.nodes[1]?.variant, "modular-cover");
    assert.equal(brutalist.page?.nodes[1]?.variant, "proof-cover");
    assert.equal(deco.page?.nodes[1]?.variant, "ceremonial-cover");
    assert.equal(swiss.page?.nodes[2]?.variant, "ruled-index");
    assert.equal(brutalist.page?.nodes[2]?.variant, "proof-ledger");
    assert.equal(deco.page?.nodes[2]?.variant, "framed-index");
    assert.equal(swiss.page?.artistry.signatureMoveId, "corporate-international-editorial-signature");
});
test("distinctiveness is a compiler gate, not an optional verifier opinion", () => {
    const missing = marketingFixture();
    delete missing.artistry;
    const missingResult = compilePageDocument(missing);
    assert.equal(missingResult.ok, false);
    assert.ok(missingResult.diagnostics.some((item) => item.code === "V7_ARTISTRY_INTENT_INVALID"));
    const weak = marketingFixture();
    weak.artistry.evidenceNodeIds = ["hero_main", "cta_main"];
    const weakResult = compilePageDocument(weak);
    assert.equal(weakResult.ok, false);
    assert.ok(weakResult.diagnostics.some((item) => item.code === "V7_DISTINCTIVENESS_GATE_FAILED"));
});
test("PageDocument v1 migrates deterministically into the required v3 style and artistry contract", () => {
    const legacy = structuredClone(marketingFixture());
    legacy.schemaVersion = 1;
    delete legacy.artistry;
    const migrated = migratePageDocument(legacy);
    assert.equal(migrated.ok, true, JSON.stringify(migrated.diagnostics));
    assert.equal(migrated.value?.schemaVersion, 3);
    assert.equal(migrated.value?.style.selectionSource, "migration");
    assert.equal(migrated.value?.artistry.signatureMoveId, "corporate-international-marketing-signature");
    assert.equal(compilePageDocument(legacy).ok, true);
});
test("artistry escape hatches require an approved, archetype-compatible capability and fallback", () => {
    const document = marketingFixture("brutalist-maximalist");
    document.artistry.escapeHatch = {
        capabilityId: "harvest_proof_sheet",
        capabilityVersion: 1,
        targetNodeId: "hero_main",
        fallbackNodeId: "hero_main",
        justification: "Use the promoted proof-sheet composition while retaining the governed Hero fallback.",
    };
    const rejected = compilePageDocument(document);
    assert.equal(rejected.ok, false);
    assert.ok(rejected.diagnostics.some((item) => item.code === "V7_ARTISTRY_ESCAPE_UNAPPROVED"));
    const capabilities = new ArtistryCapabilityCatalog([{
            id: "harvest_proof_sheet",
            version: 1,
            status: "approved",
            source: "harvest",
            compatibleArchetypeIds: ["brutalist-maximalist"],
            allowedTargetComponents: ["Hero"],
            owner: "asa-art-direction",
            description: "A promoted proof-sheet composition.",
            sourceCandidateId: "harvest_01",
        }]);
    const accepted = compilePageDocument(document, { artistryCapabilities: capabilities });
    assert.equal(accepted.ok, true, JSON.stringify(accepted.diagnostics));
    const approved = accepted.page?.distinctiveness.escapeHatch;
    assert.equal(approved?.status, "approved");
    assert.equal(approved?.status === "approved" ? approved.capabilityId : undefined, "harvest_proof_sheet");
});
test("Phase 3 visual distinctiveness requires cross-archetype separation at all three viewports", () => {
    const compiled = compilePageDocument(marketingFixture("brutalist-maximalist"));
    assert.ok(compiled.page);
    const passed = assessVisualDistinctiveness(compiled.page.distinctiveness, {
        version: 1,
        candidateId: "candidate_brutalist_01",
        viewports: ["narrow", "medium", "wide"],
        verifierScore: 88,
        signatureLegibilityScore: 84,
        genericityScore: 12,
        pairwiseArchetypeDistance: { "swiss-modernist": 0.41, "art-deco-luxe": 0.56 },
    });
    assert.equal(passed.assessment.passed, true);
    assert.deepEqual(passed.diagnostics, []);
    const converged = assessVisualDistinctiveness(compiled.page.distinctiveness, {
        version: 1,
        candidateId: "candidate_generic_01",
        viewports: ["wide"],
        verifierScore: 90,
        signatureLegibilityScore: 60,
        genericityScore: 42,
        pairwiseArchetypeDistance: { "swiss-modernist": 0.08 },
    });
    assert.equal(converged.assessment.passed, false);
    assert.ok(converged.diagnostics.some((item) => item.code === "V7_DISTINCTIVENESS_GATE_FAILED"));
    assert.ok(converged.assessment.findings.some((finding) => finding.includes("narrow")));
    const invalidNumbers = assessVisualDistinctiveness(compiled.page.distinctiveness, {
        version: 1,
        candidateId: "candidate_invalid_numbers",
        viewports: ["narrow", "medium", "wide"],
        verifierScore: Number.NaN,
        signatureLegibilityScore: 101,
        genericityScore: -1,
        pairwiseArchetypeDistance: { "swiss-modernist": Number.NaN, "art-deco-luxe": 2 },
    });
    assert.equal(invalidNumbers.assessment.passed, false);
    assert.ok(invalidNumbers.assessment.findings.some((finding) => finding.includes("invalid")));
    assert.ok(invalidNumbers.assessment.findings.some((finding) => finding.includes("finite")));
});
test("raw implementation fields are rejected anywhere in props", () => {
    const document = marketingFixture();
    document.nodes[1].props.css = ".hero { display: none }";
    const result = validatePageDocument(document);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some((item) => item.code === "V7_DOCUMENT_UNSAFE_VALUE" && item.path?.endsWith("/css")));
});
test("duplicate stable node ids fail before compilation", () => {
    const document = marketingFixture();
    document.nodes[1].id = document.nodes[0].id;
    const result = validatePageDocument(document);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some((item) => item.code === "V7_NODE_DUPLICATE_ID"));
});
test("unknown components and archetype-incompatible variants return structured diagnostics", () => {
    const unknown = marketingFixture();
    unknown.nodes[2].component = "MysteryCard";
    const missing = compilePageDocument(unknown);
    assert.ok(missing.diagnostics.some((item) => item.code === "V7_COMPONENT_UNKNOWN" && item.nodeId === "features_main"));
    const incompatible = marketingFixture("art-deco-luxe");
    incompatible.nodes[1].variant = "data-led";
    const rejected = compilePageDocument(incompatible);
    assert.ok(rejected.diagnostics.some((item) => item.code === "V7_COMPONENT_ARCHETYPE_INCOMPATIBLE"));
});
test("component prop schema rejects missing required content", () => {
    const document = marketingFixture();
    delete document.nodes[1].props.headline;
    const result = compilePageDocument(document);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some((item) => item.code === "V7_COMPONENT_PROPS_INVALID" && item.nodeId === "hero_main"));
});
test("compiler rejects authoring request language leaked into visitor-facing copy", () => {
    const document = marketingFixture();
    document.nodes[3].props.headline = "Create a marketing site for Trace North";
    const result = compilePageDocument(document);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some((item) => item.code === "V7_CONTENT_ORCHESTRATION_LEAK" && item.nodeId === "cta_main"));
    const policy = marketingFixture();
    policy.nodes[2].props.items = [{
            badge: "01",
            title: "Guardrail",
            body: "Do not invent product facts that are absent from the brief.",
        }];
    const rejectedPolicy = compilePageDocument(policy);
    assert.equal(rejectedPolicy.ok, false);
    assert.ok(rejectedPolicy.diagnostics.some((item) => item.code === "V7_CONTENT_ORCHESTRATION_LEAK" && item.nodeId === "features_main"));
});
test("compiler rejects duplicated and overlong display roles", () => {
    const duplicate = marketingFixture();
    duplicate.nodes[3].props.headline = duplicate.nodes[1].props.headline;
    const duplicated = compilePageDocument(duplicate);
    assert.equal(duplicated.ok, false);
    assert.ok(duplicated.diagnostics.some((item) => item.code === "V7_CONTENT_DUPLICATE_DISPLAY"));
    const verbose = marketingFixture();
    verbose.nodes[1].props.headline = "One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen";
    const unsafe = compilePageDocument(verbose);
    assert.equal(unsafe.ok, false);
    assert.ok(unsafe.diagnostics.some((item) => item.code === "V7_CONTENT_DISPLAY_UNSAFE"));
});
test("Preact SSR renders a complete deterministic and escaped page artifact", () => {
    const document = marketingFixture("brutalist-maximalist");
    document.nodes[1].props.headline = "VALID <script>alert('no')</script> OUTPUT";
    const first = renderPageDocument(document, designSystem("brutalist-maximalist"));
    const second = renderPageDocument(document, designSystem("brutalist-maximalist"));
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok)
        return;
    assert.equal(first.rendered.html, second.rendered.html);
    assert.match(first.rendered.html, /^<!doctype html>/);
    assert.match(first.rendered.html, /data-asa-archetype="brutalist-maximalist"/);
    assert.match(first.rendered.html, /VALID &lt;script>alert\('no'\)&lt;\/script> OUTPUT/);
    assert.doesNotMatch(first.rendered.body, /<script>/);
    assert.match(first.rendered.css, /prefers-reduced-motion/);
});
test("renderer assigns governed link roles and complete interaction-state styles", () => {
    const marketing = renderPageDocument(marketingFixture("brutalist-maximalist"), designSystem("brutalist-maximalist"));
    const editorial = renderPageDocument(editorialFixture("swiss-modernist"), designSystem("swiss-modernist"));
    assert.equal(marketing.ok, true);
    assert.equal(editorial.ok, true);
    if (!marketing.ok || !editorial.ok)
        return;
    assert.match(marketing.rendered.html, /class="asa-v7-link asa-v7-link-brand asa-v7-brand"/);
    assert.match(marketing.rendered.html, /class="asa-v7-link asa-v7-link-nav"/);
    assert.match(marketing.rendered.html, /class="asa-v7-link asa-v7-link-footer"/);
    assert.match(editorial.rendered.html, /class="asa-v7-link asa-v7-link-editorial"/);
    assert.match(marketing.rendered.css, /\.asa-v7-link:visited\{color:inherit\}/);
    assert.match(marketing.rendered.css, /\.asa-v7-link:hover\{/);
    assert.match(marketing.rendered.css, /\.asa-v7-link:active\{transform:translateY\(1px\)\}/);
    assert.match(marketing.rendered.css, /\.asa-v7-link-nav,.asa-v7-link-footer\{display:inline-flex;min-height:44px/);
    assert.match(marketing.rendered.css, /brutalist-maximalist[^}]+\.asa-v7-link:hover\{background:/);
    assert.match(editorial.rendered.css, /swiss-modernist[^}]+\.asa-v7-link-editorial\{background-image:/);
    assert.match(editorial.rendered.css, /\.asa-v7-button,\.asa-v7-link,\.asa-v7-link::after\{transition:none\}/);
});
test("unsafe action URLs fail the component contract", () => {
    const document = marketingFixture();
    const action = document.nodes[1].props.primaryAction;
    action.href = "javascript:alert(1)";
    const result = compilePageDocument(document);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some((item) => item.code === "V7_COMPONENT_PROPS_INVALID"));
});
test("renderer refuses a DesignSystem from a different archetype", () => {
    assert.throws(() => renderPageDocument(marketingFixture("swiss-modernist"), designSystem("art-deco-luxe")), /does not match DesignSystem/);
});
test("accent text selects the stronger identity contrast role", () => {
    assert.equal(onAccentColor("#e21b23", "#f5f4ef", "#111111"), "#ffffff");
    assert.equal(onAccentColor("#c5a253", "#0b0a09", "#f4ecd8"), "#0b0a09");
});
test("a hero with neither metric nor media declares the solo plan so the split grid can collapse", () => {
    const solo = marketingFixture("brutalist-maximalist");
    delete solo.nodes[1].props.metric;
    const soloResult = renderPageDocument(solo, designSystem("brutalist-maximalist"));
    assert.ok(soloResult.ok && soloResult.rendered);
    assert.match(soloResult.rendered.html, /data-asa-hero-plan="solo"/);
    assert.match(soloResult.rendered.css, /\.asa-v7-hero\[data-asa-hero-plan=solo\]\{grid-template-columns:minmax\(0,1fr\)/);
    const split = renderPageDocument(marketingFixture("brutalist-maximalist"), designSystem("brutalist-maximalist"));
    assert.ok(split.ok && split.rendered);
    assert.doesNotMatch(split.rendered.html, /data-asa-hero-plan="solo"/);
    // Media without a metric spans the copy across the split — the media row is already full-width,
    // but the copy row's second column would sit empty (an r3 reviewer flag).
    const withMedia = marketingFixture("brutalist-maximalist");
    delete withMedia.nodes[1].props.metric;
    withMedia.nodes[1].bindings = { assets: { media: { assetId: "asset_probe", alt: "A material plate" } } };
    const mediaResult = renderPageDocument(withMedia, designSystem("brutalist-maximalist"), {
        assets: [{ id: "asset_probe", kind: "image", src: "data:image/webp;base64,AAAA" }],
    });
    assert.ok(mediaResult.ok && mediaResult.rendered);
    assert.match(mediaResult.rendered.html, /data-asa-hero-plan="no-metric"/);
});
test("two ArticleBody nodes never share the canonical article anchor", () => {
    const document = editorialFixture("swiss-modernist");
    const articleAt = (id, heading, body) => ({
        id,
        component: "ArticleBody",
        componentVersion: 1,
        props: {
            heading,
            sections: [
                { heading: `${heading} — opening`, paragraphs: [body] },
                { heading: `${heading} — closing`, paragraphs: [`${body} It closes on its own terms.`] },
            ],
        },
    });
    document.nodes.push(articleAt("article_main", "The lead investigation", "The primary article carries the issue's main reporting."), articleAt("essays_main", "Essays from the composing floor", "A second article gathers the shorter pieces."));
    const result = renderPageDocument(document, designSystem("swiss-modernist"));
    assert.ok(result.ok && result.rendered, JSON.stringify(!result.ok ? result.diagnostics : []));
    // The canonical anchor is an alias span, not a renamed element: exactly one node in the document
    // owns id="article", while both articles keep the ids the compiler advertises as anchor targets.
    // Renaming the element used to break that promise — the compiler offered "#article_main" and the
    // DOM never carried it, which cost r7 a cell at capture on a link the compiler had just approved.
    assert.equal(result.rendered.html.match(/\bid="article"/g)?.length, 1);
    assert.match(result.rendered.html, /<article[^>]*\bid="article_main"/);
    assert.match(result.rendered.html, /<article[^>]*\bid="essays_main"/);
});
//# sourceMappingURL=v7.test.js.map