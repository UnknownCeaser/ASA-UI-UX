import { test } from "node:test";
import assert from "node:assert/strict";
import { applyAuthoringOperation, applyAuthoringOperations } from "./authoring-operations.js";
import { AuthoringSession, GovernedOpeningToolState, toolResultForTest, authorPageDocument, createAuthoringTools, isMissingForcedAuthoringToolFailure, isRetryableAuthoringTransportFailure, selectAuthoringPhaseTools, shouldForceGovernedOpeningTools, } from "./authoring-session.js";
import { compilePageDocument, documentAnchorIndex } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import { createFallbackIntentPlan, validateIntentPlan } from "./intent.js";
import { retrieveCatalogForIntent } from "./retrieval.js";
import { createEditorialSeedDocument, createMarketingSeedDocument } from "./seed.js";
import { isV7AuthorshipEvidence } from "./authorship.js";
import { getArchetypeProfile } from "./profiles.js";
function identity(archetypeId = "swiss-modernist") {
    return { archetypeId, designSystemId: "ds_authoring_test", version: 1 };
}
function tool(tools, name) {
    const found = tools.find((candidate) => candidate.name === name);
    assert.ok(found, `missing tool ${name}`);
    return found;
}
test("fallback intent is deterministic, valid, and recognizes page families", () => {
    const a = createFallbackIntentPlan("A marketing site for a climate accounting product");
    const b = createFallbackIntentPlan("A marketing site for a climate accounting product");
    assert.deepEqual(a, b);
    assert.equal(a.pageKind, "marketing");
    assert.equal(validateIntentPlan(a).ok, true);
    assert.equal(createFallbackIntentPlan("An analytics dashboard for editors").pageKind, "dashboard");
    assert.equal(createFallbackIntentPlan("A sign-in page").pageKind, "auth");
    assert.equal(createFallbackIntentPlan("Generate a swiss magazine catalog").pageKind, "editorial");
});
test("fallback intent extracts product content instead of echoing orchestration copy", () => {
    const prompt = "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.";
    const plan = createFallbackIntentPlan(prompt);
    const seed = createMarketingSeedDocument(plan, identity());
    assert.equal(plan.product, "Trace North");
    assert.equal(plan.audience, "engineering teams");
    assert.equal(plan.primaryGoal, "Understand distributed systems.");
    assert.equal(plan.primaryAction.label, "Start technical trial");
    assert.ok(plan.facts.some((fact) => /distributed systems/i.test(fact)));
    assert.doesNotMatch(JSON.stringify(seed), /create a marketing site/i);
    assert.doesNotMatch(String(seed.nodes.find((node) => node.id === "features_main")?.props.items), /Detail 1/);
    assert.equal(compilePageDocument(seed).ok, true);
});
test("editorial fallback separates the publication from authoring instructions", () => {
    const plan = createFallbackIntentPlan("Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.");
    const seed = createEditorialSeedDocument(plan, identity());
    assert.equal(plan.product, "Common Field");
    assert.equal(plan.audience, "readers of Common Field");
    assert.equal(plan.primaryGoal, "Durable public-life reports.");
    assert.doesNotMatch(JSON.stringify(seed), /publish an editorial magazine/i);
    assert.doesNotMatch(JSON.stringify(seed), /do not invent|absent from the brief|complete lead article|issue contents/i);
    assert.equal(seed.nodes.find((node) => node.id === "masthead_main")?.props.headline, "Durable public-life reports.");
    assert.equal(compilePageDocument(seed).ok, true);
});
test("intent validation rejects duplicate section ids", () => {
    const plan = createFallbackIntentPlan("A marketing page");
    plan.sections[1].id = plan.sections[0].id;
    const result = validateIntentPlan(plan);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some((item) => item.code === "V7_NODE_DUPLICATE_ID"));
});
test("catalog retrieval is archetype-aware and reports coverage", () => {
    const plan = createFallbackIntentPlan("A marketing site for an archive");
    const swiss = retrieveCatalogForIntent(plan, "swiss-modernist");
    assert.deepEqual(swiss.uncoveredSections, []);
    assert.ok(swiss.candidates.some((candidate) => candidate.component === "Hero" && candidate.defaultVariant === "split"));
    assert.deepEqual(swiss.candidates.find((candidate) => candidate.component === "Hero")?.assetSlots.media?.allowedKinds, ["image", "illustration", "video", "animation"]);
    const brutalist = retrieveCatalogForIntent(plan, "brutalist-maximalist");
    assert.equal(brutalist.candidates.find((candidate) => candidate.component === "Hero")?.defaultVariant, "data-led");
    const unknown = retrieveCatalogForIntent(plan, "unknown-archetype");
    assert.deepEqual(unknown.uncoveredSections, plan.sections.map((section) => section.id));
});
test("marketing seed is immediately valid and compilable", () => {
    const seed = createMarketingSeedDocument(createFallbackIntentPlan("A marketing page for Northstar"), identity());
    const result = compilePageDocument(seed);
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    assert.deepEqual(seed.nodes.map((node) => node.component), ["Navbar", "DataLedger", "Hero", "FeatureGrid", "CTA", "Footer"]);
});
test("editorial retrieval and seed cover a magazine catalog without a provider call", () => {
    const plan = createFallbackIntentPlan("Generate a swiss magazine catalog");
    const retrieval = retrieveCatalogForIntent(plan, "swiss-modernist");
    assert.deepEqual(retrieval.uncoveredSections, []);
    assert.ok(retrieval.candidates.some((candidate) => candidate.component === "EditorialMasthead"));
    assert.ok(retrieval.candidates.some((candidate) => candidate.component === "StoryIndex"));
    assert.ok(retrieval.candidates.some((candidate) => candidate.component === "ArticleBody"));
    assert.ok(!retrieval.candidates.some((candidate) => candidate.component === "Hero"));
    const seed = createEditorialSeedDocument(plan, identity());
    const result = compilePageDocument(seed);
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    assert.equal(seed.artistry.signatureMoveId, "corporate-international-editorial-signature");
    assert.deepEqual(seed.nodes.map((node) => node.component), ["Navbar", "DataLedger", "EditorialMasthead", "StoryIndex", "ArticleBody", "Footer"]);
});
test("setProps is immutable and commits only valid component props", () => {
    const original = marketingFixture();
    const accepted = applyAuthoringOperation(original, {
        type: "setProps",
        nodeId: "hero_main",
        props: { headline: "A new governed headline" },
    });
    assert.equal(accepted.ok, true);
    assert.equal(original.nodes[1].props.headline, "Expressive pages. Governed foundations.");
    assert.equal(accepted.document?.nodes[1].props.headline, "A new governed headline");
    const rejected = applyAuthoringOperation(original, {
        type: "setProps",
        nodeId: "hero_main",
        props: { madeUpStyle: "position:fixed" },
    });
    assert.equal(rejected.ok, false);
    assert.ok(rejected.diagnostics.some((item) => item.code === "V7_COMPONENT_PROPS_INVALID"));
    assert.equal(original.nodes[1].props.madeUpStyle, undefined);
});
test("add, replace, move, and asset binding remain compilable", () => {
    const original = marketingFixture();
    const result = applyAuthoringOperations(original, [
        {
            type: "addNode",
            index: 3,
            node: { id: "note_main", component: "Text", componentVersion: 1, props: { text: "A governed note." } },
        },
        { type: "moveNode", nodeId: "note_main", index: 2 },
        {
            type: "replaceNode",
            nodeId: "cta_main",
            node: {
                id: "cta_main",
                component: "CTA",
                componentVersion: 1,
                props: { headline: "A replacement close", primaryAction: { label: "Continue", href: "#start" } },
            },
        },
        { type: "bindAsset", nodeId: "hero_main", slot: "media", binding: { assetId: "asset_hero_01", alt: "Product interface" } },
    ]);
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    const document = result.document;
    assert.equal(document.nodes[2].id, "note_main");
    assert.deepEqual(document.nodes.find((node) => node.id === "hero_main")?.bindings?.assets?.media, {
        assetId: "asset_hero_01",
        alt: "Product interface",
    });
    assert.equal(compilePageDocument(document).ok, true);
});
test("a node cannot move into its own subtree", () => {
    const document = marketingFixture();
    document.nodes.push({
        id: "stack_root",
        component: "Stack",
        componentVersion: 1,
        props: {},
        slots: { children: [{ id: "text_child", component: "Text", componentVersion: 1, props: { text: "Child" } }] },
    });
    assert.equal(compilePageDocument(document).ok, true);
    const result = applyAuthoringOperation(document, {
        type: "moveNode",
        nodeId: "stack_root",
        parentId: "text_child",
        slot: "children",
    });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some((item) => item.code === "V7_OPERATION_TARGET_INVALID"));
});
test("AuthoringSession records accepted operations and rejects over-budget changes", () => {
    const session = new AuthoringSession(marketingFixture(), 1);
    assert.equal(session.apply({ type: "setProps", nodeId: "hero_main", props: { headline: "First" } }).ok, true);
    assert.equal(session.operationCount, 1);
    assert.equal(session.apply({ type: "setProps", nodeId: "hero_main", props: { headline: "Second" } }).ok, false);
    assert.equal(session.snapshot().nodes[1].props.headline, "First");
    assert.equal(session.history().length, 1);
});
test("AuthoringSession applies content batches atomically with per-operation provenance", () => {
    const session = new AuthoringSession(marketingFixture(), 4);
    const accepted = session.applyBatch([
        { type: "setProps", nodeId: "hero_main", props: { headline: "One governed system." } },
        { type: "setProps", nodeId: "cta_main", props: { headline: "Start with evidence." } },
    ]);
    assert.equal(accepted.ok, true, JSON.stringify(accepted.diagnostics));
    assert.equal(session.operationCount, 2);
    assert.equal(session.snapshot().nodes.find((node) => node.id === "hero_main")?.props.headline, "One governed system.");
    assert.equal(session.snapshot().nodes.find((node) => node.id === "cta_main")?.props.headline, "Start with evidence.");
    assert.deepEqual(session.history().map((entry) => entry.operation.type), ["setProps", "setProps"]);
    const beforeRejectedBatch = session.snapshot();
    const rejected = session.applyBatch([
        { type: "setProps", nodeId: "hero_main", props: { headline: "This must roll back." } },
        { type: "setProps", nodeId: "missing_node", props: { headline: "Invalid" } },
    ]);
    assert.equal(rejected.ok, false);
    assert.deepEqual(session.snapshot(), beforeRejectedBatch);
    assert.equal(session.operationCount, 2);
});
test("bindAsset tool accepts only registered ids and enforces alt text", async () => {
    const plan = createFallbackIntentPlan("A marketing page for an archive");
    const session = new AuthoringSession(marketingFixture());
    const retrieval = retrieveCatalogForIntent(plan, "swiss-modernist");
    const bundle = createAuthoringTools(session, retrieval, [
        {
            id: "asset_archive_hero",
            kind: "image",
            description: "Archive reading room",
            altRequired: true,
            semantics: { visualMode: "photographic", role: "evidence" },
        },
        {
            id: "asset_decorative_texture",
            kind: "image",
            description: "Decorative paper texture",
            altRequired: false,
            semantics: { visualMode: "illustrative", role: "texture" },
        },
    ]);
    const bind = tool(bundle.tools, "bindAsset");
    const unknown = await bind.execute("bind-1", { nodeId: "hero_main", slot: "media", binding: { assetId: "asset_unknown", alt: "Unknown" } });
    assert.match(unknown.content[0]?.type === "text" ? unknown.content[0].text : "", /not in the registered asset manifest/);
    const missingAlt = await bind.execute("bind-2", { nodeId: "hero_main", slot: "media", binding: { assetId: "asset_archive_hero" } });
    assert.match(missingAlt.content[0]?.type === "text" ? missingAlt.content[0].text : "", /requires meaningful alternative text/);
    const incompatible = await bind.execute("bind-mode", { nodeId: "hero_main", slot: "media", binding: { assetId: "asset_decorative_texture", alt: "Texture" } });
    assert.match(incompatible.content[0]?.type === "text" ? incompatible.content[0].text : "", /V7_ASSET_MODE_INVALID|V7_ASSET_ROLE_INVALID/);
    const accepted = await bind.execute("bind-3", {
        nodeId: "hero_main",
        slot: "media",
        binding: { assetId: "asset_archive_hero", alt: "Sunlit shelves in the archive reading room" },
    });
    assert.match(accepted.content[0]?.type === "text" ? accepted.content[0].text : "", /accepted/);
    assert.equal(session.snapshot().nodes[1].bindings?.assets?.media?.assetId, "asset_archive_hero");
});
test("bindAsset rejects a registered asset whose kind is illegal for the target slot", async () => {
    const plan = createFallbackIntentPlan("A marketing page for an archive");
    const session = new AuthoringSession(marketingFixture());
    const bundle = createAuthoringTools(session, retrieveCatalogForIntent(plan, "swiss-modernist"), [{
            id: "asset_brand_mark",
            kind: "logo",
            description: "Archive brand mark",
            altRequired: false,
        }]);
    const rejected = await tool(bundle.tools, "bindAsset").execute("bind-logo", {
        nodeId: "hero_main",
        slot: "media",
        binding: { assetId: "asset_brand_mark" },
    });
    assert.match(rejected.content[0]?.type === "text" ? rejected.content[0].text : "", /not allowed in Hero\.media/);
    assert.equal(session.snapshot().nodes[1].bindings?.assets?.media, undefined);
});
test("schema authoring loop exposes only typed tools and returns the validated document", async () => {
    const intent = createFallbackIntentPlan("A marketing page for a research archive");
    const seenTools = [];
    const result = await authorPageDocument({ prompt: "Make the proposition more specific", intent, identity: identity(), maxToolCalls: 4 }, {
        runAgent: async (context) => {
            seenTools.push(...context.tools.map((candidate) => candidate.name));
            await tool(context.tools, "commitStyleChoice").execute("style-1", { registerId: "basel-severe" });
            const read = await tool(context.tools, "getDocument").execute("read-1", {});
            assert.match(read.content[0]?.type === "text" ? read.content[0].text : "", /hero_main/);
            const update = await tool(context.tools, "setProps").execute("set-1", {
                nodeId: "hero_main",
                props: { headline: "Research that stays connected to its evidence." },
            });
            assert.match(update.content[0]?.type === "text" ? update.content[0].text : "", /accepted/);
            return { summary: "Strengthened the proposition.", toolCalls: [{ name: "setProps", args: { nodeId: "hero_main" } }] };
        },
    });
    assert.deepEqual(seenTools, ["getDocument", "getCatalog", "commitStyleChoice", "setArtistryIntent", "setContentInventory", "addNode", "setProps", "setPropsBatch", "replaceNode", "moveNode", "setPlacement", "setMarks", "setStage", "setVariant", "bindAsset", "commitBlueprint"]);
    assert.equal(result.document.nodes[1].props.headline, "Research that stays connected to its evidence.");
    assert.equal(result.summary, "Strengthened the proposition.");
    assert.equal(compilePageDocument(result.document).ok, true);
    assert.equal(result.authorship.classification, "agent-authored");
    assert.equal(result.authorship.styleCommitSequence, 1);
    assert.equal(result.authorship.acceptedOperationCount, 2);
    assert.equal(result.authorship.substantiveAcceptedOperationCount, 1);
    assert.equal(result.authorship.operationCounts.content, 1);
    assert.notEqual(result.authorship.committedBaselineDigest, result.authorship.finalDocumentDigest);
});
test("authorship evidence distinguishes a retained seed, a missing style commit, and prompt coverage", async () => {
    const intent = createFallbackIntentPlan("A marketing page for a research archive");
    const seedRetained = await authorPageDocument({
        prompt: "Inspect the governed seed",
        intent,
        identity: identity(),
    }, {
        runAgent: async (context) => {
            await tool(context.tools, "commitStyleChoice").execute("commit-only", { registerId: "basel-severe" });
            return { summary: "The seed was retained.", toolCalls: [{ name: "commitStyleChoice", args: { registerId: "basel-severe" } }] };
        },
    });
    assert.equal(seedRetained.authorship.classification, "seed-retained");
    assert.equal(seedRetained.authorship.acceptedOperationCount, 1);
    assert.equal(seedRetained.authorship.substantiveAcceptedOperationCount, 0);
    const failed = await authorPageDocument({
        prompt: "Do not silently claim authorship",
        intent,
        identity: identity(),
    }, { runAgent: async () => ({ summary: "No tools used.", toolCalls: [] }) });
    assert.equal(failed.authorship.classification, "failed");
    assert.equal(failed.authorship.styleCommitSequence, null);
    const proofPhrase = "Evidence stays attached to every research claim";
    const covered = await authorPageDocument({
        prompt: "Add the explicit calibration proof",
        intent,
        identity: identity(),
        authorshipRequirements: [{
                id: "calibration-proof",
                description: "The authored proposition contains the proof phrase.",
                evidencePhrases: [proofPhrase],
            }],
    }, {
        runAgent: async (context) => {
            await tool(context.tools, "commitStyleChoice").execute("proof-style", { registerId: "basel-severe" });
            await tool(context.tools, "setProps").execute("proof-copy", {
                nodeId: "hero_main",
                props: { headline: `${proofPhrase}.` },
            });
            return { summary: "Added the proof.", toolCalls: [] };
        },
    });
    assert.equal(covered.authorship.classification, "agent-authored");
    assert.deepEqual(covered.authorship.promptCoverage.baselineSatisfiedIds, []);
    assert.deepEqual(covered.authorship.promptCoverage.finalSatisfiedIds, ["calibration-proof"]);
    assert.deepEqual(covered.authorship.promptCoverage.addedByAuthorIds, ["calibration-proof"]);
    assert.equal(covered.authorship.promptCoverage.ratio, 1);
    assert.equal(isV7AuthorshipEvidence(covered.authorship, covered.document), true);
    assert.equal(isV7AuthorshipEvidence({ ...covered.authorship, classification: "seed-retained" }, covered.document), false);
});
test("editorial schema authoring starts from its governed seed without a provider", async () => {
    const intent = createFallbackIntentPlan("Generate a swiss magazine catalog");
    const result = await authorPageDocument({ prompt: "Make the edition headline more specific", intent, identity: identity(), maxToolCalls: 2 }, {
        runAgent: async (context) => {
            await tool(context.tools, "commitStyleChoice").execute("editorial-style-1", { registerId: "basel-severe" });
            const update = await tool(context.tools, "setProps").execute("editorial-set-1", {
                nodeId: "masthead_main",
                props: { headline: "A catalog of systems designed to endure." },
            });
            assert.match(update.content[0]?.type === "text" ? update.content[0].text : "", /accepted/);
            return { summary: "Sharpened the editorial premise.", toolCalls: [{ name: "setProps", args: { nodeId: "masthead_main" } }] };
        },
    });
    assert.equal(result.document.kind, "editorial");
    assert.equal(result.document.nodes[1]?.component, "EditorialMasthead");
    assert.equal(result.document.nodes[1]?.props.headline, "A catalog of systems designed to endure.");
    assert.equal(compilePageDocument(result.document).ok, true);
});
test("new authoring sessions reject mutation until a governed register is committed", () => {
    const session = new AuthoringSession(marketingFixture(), 4, true);
    const result = session.apply({ type: "setProps", nodeId: "hero_main", props: { headline: "Premature mutation" } });
    assert.equal(result.ok, false);
    assert.match(result.diagnostics[0]?.message ?? "", /commitStyleChoice/);
    assert.equal(session.operationCount, 0);
});
test("authoring tools reject invented registers, axes, components, and variants", async () => {
    const intent = createFallbackIntentPlan("A marketing page for a research archive");
    const result = await authorPageDocument({ prompt: "Use a severe typographic register", intent, identity: identity(), maxToolCalls: 5 }, {
        runAgent: async (context) => {
            const inventedRegister = await tool(context.tools, "commitStyleChoice").execute("invented-register", { registerId: "imaginary-style" });
            assert.match(inventedRegister.content[0]?.type === "text" ? inventedRegister.content[0].text : "", /not in the deterministic shortlist/);
            const inventedAxis = await tool(context.tools, "commitStyleChoice").execute("invented-axis", { registerId: "basel-severe", axes: { density: "ultra" } });
            assert.match(JSON.stringify(inventedAxis), /invalid|rejected/i);
            const committed = await tool(context.tools, "commitStyleChoice").execute("commit", { registerId: "basel-severe" });
            assert.match(committed.content[0]?.type === "text" ? committed.content[0].text : "", /accepted/);
            const inventedComponent = await tool(context.tools, "addNode").execute("invented-component", { node: { id: "invented", component: "MagicPanel", componentVersion: 1, props: {} } });
            assert.match(JSON.stringify(inventedComponent), /unknown|rejected/i);
            const inventedVariant = await tool(context.tools, "replaceNode").execute("invented-variant", {
                nodeId: "hero_main",
                node: {
                    id: "hero_main", component: "Hero", componentVersion: 1, variant: "imaginary",
                    props: { eyebrow: "TEST", headline: "Invalid variant", body: "This must never commit.", primaryAction: { label: "Continue", href: "#start" } },
                },
            });
            assert.match(JSON.stringify(inventedVariant), /rejected/i);
            return { summary: "Validated the governed authoring boundary.", toolCalls: [] };
        },
    });
    assert.equal(result.document.style.registerId, "basel-severe");
});
test("authoring tool schemas are provider-safe and contain no recursive JSON Schema references", () => {
    const plan = createFallbackIntentPlan("A marketing page for an archive");
    const register = getArchetypeProfile("swiss-modernist")?.registers.find((candidate) => candidate.id === "corporate-international");
    assert.ok(register);
    const bundle = createAuthoringTools(new AuthoringSession(marketingFixture()), retrieveCatalogForIntent(plan, "swiss-modernist"), [], { registerShortlist: [{ register, score: 1, reasons: ["test-lock"] }] });
    for (const candidate of bundle.tools) {
        const serialized = JSON.stringify(candidate.parameters);
        assert.doesNotMatch(serialized, /"\$ref"/, `${candidate.name} contains a provider-hostile $ref`);
        assert.doesNotMatch(serialized, /"items":\s*\[/, `${candidate.name} contains legacy tuple items rejected by xAI`);
    }
    const setProps = tool(bundle.tools, "setProps");
    assert.match(JSON.stringify(setProps.parameters), /"nodeId":\{"const":"hero_main"/);
    assert.match(JSON.stringify(setProps.parameters), /"headline"/);
    const setPropsBatch = JSON.stringify(tool(bundle.tools, "setPropsBatch").parameters);
    assert.match(setPropsBatch, /"minItems":2/);
    assert.match(setPropsBatch, /"maxItems":8/);
    assert.match(setPropsBatch, /"nodeId":\{"const":"hero_main"/);
    const artistry = JSON.stringify(tool(bundle.tools, "setArtistryIntent").parameters);
    assert.match(artistry, /"signatureMoveId":\{"const":"corporate-international-marketing-signature"/);
    assert.match(artistry, /"const":"hero_main"/);
});
test("governed opening tool state advances only after authoritative accepted results", () => {
    const state = new GovernedOpeningToolState();
    assert.equal(state.nextRequiredTool(), "commitStyleChoice");
    state.observe("commitStyleChoice", { details: { accepted: false } }, false);
    assert.equal(state.nextRequiredTool(), "commitStyleChoice");
    state.observe("commitStyleChoice", { details: { accepted: true } }, false);
    assert.equal(state.nextRequiredTool(), "setProps");
    state.observe("setProps", { details: { accepted: true } }, true);
    assert.equal(state.nextRequiredTool(), "setProps");
    state.observe("setProps", { details: { accepted: true } }, false);
    assert.equal(state.nextRequiredTool(), undefined);
});
test("xAI authoring phases expose one governed opening tool before the full catalog", () => {
    const tools = [{ name: "getDocument" }, { name: "commitStyleChoice" }, { name: "setProps" }];
    assert.deepEqual(selectAuthoringPhaseTools(tools, "commitStyleChoice"), [{ name: "commitStyleChoice" }]);
    assert.deepEqual(selectAuthoringPhaseTools(tools, "setProps"), [{ name: "setProps" }]);
    assert.deepEqual(selectAuthoringPhaseTools(tools, undefined), tools);
    assert.throws(() => selectAuthoringPhaseTools(tools, "commitStyleChoice").concat(selectAuthoringPhaseTools([{ name: "setProps" }], "commitStyleChoice")), /not uniquely present/);
});
test("governed opening phases apply to fresh xAI authoring but never restricted repair", () => {
    const authoringTools = [{ name: "commitStyleChoice" }, { name: "setProps" }, { name: "getDocument" }];
    const repairTools = [{ name: "setProps" }, { name: "replaceNode" }, { name: "getDocument" }];
    assert.equal(shouldForceGovernedOpeningTools("xai", "openai-completions", authoringTools), true);
    assert.equal(shouldForceGovernedOpeningTools("xai", "openai-completions", repairTools), false);
    assert.equal(shouldForceGovernedOpeningTools("anthropic", "messages", authoringTools), false);
});
test("authoring transport recovery is bounded to known xAI transport and protocol failures", () => {
    assert.equal(isRetryableAuthoringTransportFailure("xai", undefined, {
        stopReason: "error",
        errorMessage: "Connection error.",
    }), true);
    assert.equal(isRetryableAuthoringTransportFailure("xai", new Error("Connection error.")), true);
    assert.equal(isRetryableAuthoringTransportFailure("xai", undefined, {
        stopReason: "error",
        errorMessage: "400 Invalid request content: Required function commitStyleChoice is not present in the provided tools.",
    }), true);
    assert.equal(isRetryableAuthoringTransportFailure("xai", undefined, {
        stopReason: "error",
        errorMessage: "Invalid tool schema.",
    }), false);
    assert.equal(isRetryableAuthoringTransportFailure("anthropic", undefined, {
        stopReason: "error",
        errorMessage: "Connection error.",
    }), false);
    assert.equal(isMissingForcedAuthoringToolFailure('400 "Required function commitStyleChoice is not present in the provided tools."'), true);
    assert.equal(isMissingForcedAuthoringToolFailure("Connection error."), false);
});
/**
 * The trap the first live run fell into, on four of five cases.
 *
 * While an opening tool is required the catalog is filtered to that ONE tool and toolChoice forces
 * it. A rejected opening edit therefore left the model holding a single tool it had to call again,
 * and it re-sent identical arguments until the budget died — 41 calls, 3 distinct, one repeated 39
 * times — so every page came back seed-retained with zero coverage. Replay never caught it because a
 * replayed plan does not retry.
 */
test("a forced opening tool releases after repeated rejection, so a session cannot deadlock", () => {
    const state = new GovernedOpeningToolState();
    const rejected = { details: { accepted: false } };
    const accepted = { details: { accepted: true } };
    assert.equal(state.nextRequiredTool(), "commitStyleChoice");
    state.observe("commitStyleChoice", accepted, false);
    assert.equal(state.nextRequiredTool(), "setProps", "a committed register still owes one substantive edit");
    // Two rejections keep the constraint: the governed opening is worth insisting on.
    state.observe("setProps", rejected, false);
    state.observe("setProps", rejected, false);
    assert.equal(state.stalled(), false);
    assert.equal(state.nextRequiredTool(), "setProps");
    // The third releases it, and the model gets the rest of the surface back to recover with.
    state.observe("setProps", rejected, false);
    assert.equal(state.stalled(), true);
    assert.equal(state.nextRequiredTool(), undefined);
    assert.deepEqual(selectAuthoringPhaseTools([{ name: "setProps" }, { name: "getDocument" }, { name: "setPropsBatch" }], state.nextRequiredTool()).map((tool) => tool.name), ["setProps", "getDocument", "setPropsBatch"], "a released session may re-read the document or reach for another operation");
});
test("progress resets the rejection budget, so intermittent failures never accumulate into a release", () => {
    const state = new GovernedOpeningToolState();
    state.observe("commitStyleChoice", { details: { accepted: true } }, false);
    state.observe("setProps", { details: { accepted: false } }, false);
    state.observe("setProps", { details: { accepted: false } }, false);
    state.observe("setProps", { details: { accepted: true } }, false);
    assert.equal(state.stalled(), false);
    assert.equal(state.nextRequiredTool(), undefined, "the opening sequence is satisfied on its own terms");
});
/**
 * The exact call that deadlocked the first live run, replayed.
 *
 * The seed ships working navbar links (#system, #start). The live agent overwrote them with bare "#"
 * — the placeholder every web author types for an undecided target — and the compiler refused the
 * call as a dead end, discarding the real copy travelling with it. Detection was never missing; the
 * refusal was the defect.
 */
test("an undecided # link keeps the target it had, and the copy in the same call survives", () => {
    const document = marketingFixture();
    const navbar = document.nodes.find((node) => node.component === "Navbar");
    const before = structuredClone(navbar.props.links);
    assert.ok(before.every((link) => link.href !== "#"), "the seed must ship decided links for this to mean anything");
    const result = applyAuthoringOperation(document, {
        type: "setProps",
        nodeId: navbar.id,
        props: {
            brand: "Trace North",
            links: before.map((link) => ({ ...link, href: "#" })),
        },
    });
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    const after = result.document.nodes.find((node) => node.id === navbar.id);
    assert.deepEqual(after.props.links.map((link) => link.href), before.map((link) => link.href), "every undecided link keeps the target it already had");
    assert.equal(after.props.brand, "Trace North", "the author's copy still lands");
    assert.equal(after.props.brand, "Trace North");
    const warning = result.diagnostics.find((item) => item.code === "V7_CONTENT_ANCHOR_UNRESOLVED");
    assert.equal(warning?.severity, "warning", "the author is told, never silently overridden");
    assert.match(warning.message, /kept the target it already had/);
});
test("a renamed link does not inherit its neighbour's destination", () => {
    const document = marketingFixture();
    const navbar = document.nodes.find((node) => node.component === "Navbar");
    // Nothing to preserve: the link is new, so the page really would render a dead end.
    const result = applyAuthoringOperation(document, {
        type: "setProps",
        nodeId: navbar.id,
        // Different labels: these are new links, not the seed's links with an undecided target.
        props: { links: [{ label: "Issue", href: "#" }, { label: "Lead", href: "#" }] },
    });
    // Accepted now — an undecided link degrades to text rather than failing the call — but the point
    // stands: neither new link may carry a destination it never asked for.
    assert.equal(result.ok, true);
    const links = result.document.nodes.find((node) => node.id === "nav_main").props.links;
    assert.deepEqual(links.map((link) => link.href), ["#", "#"], "a renamed link stays undecided rather than inheriting");
});
/**
 * Only `content` text reaches the model — pi-ai keeps text blocks and drops `details` when it
 * serializes a toolResult for the provider. So a refusal that carries its location only in
 * `details.diagnostics[].nodeId` tells the author nothing it can act on, which is worst on
 * setPropsBatch: six updates, one failure, no indication which. This pins the location into the
 * sentence the model actually reads.
 */
test("a refusal names the node it is about, in the text the model receives", () => {
    const document = marketingFixture();
    // Anchors report rather than enforce during authoring — a link may be written before the section
    // that answers it — so this exercises the same formatter on the accepted-with-warnings path.
    const located = applyAuthoringOperation(document, {
        type: "setProps",
        nodeId: "nav_main",
        props: { links: [{ label: "Pricing", href: "#pricing-tiers" }] },
    });
    assert.equal(located.ok, true, "a link written before its section must not wedge the session");
    const sent = toolResultForTest(located);
    const text = sent.content[0].text;
    assert.match(text, /^accepted, with warnings — /);
    assert.match(text, /V7_CONTENT_ANCHOR_UNRESOLVED \[[a-z_]+\]:/, "the code carries a location the author can act on");
    // Everything the author needs is in the sentence, not in details the provider discards.
    const carried = located.diagnostics.filter((item) => item.nodeId || item.path);
    assert.ok(carried.length > 0);
    for (const item of carried)
        assert.ok(text.includes(item.nodeId || item.path), `${item.code} lost its location`);
});
/**
 * The anchor authoring surface — added after r13, where all three of these were live defects: a
 * section created by addNode was unnameable (schema dropped the field silently), replaceNode
 * destroyed an existing anchor wholesale, and the echo promised names the document had refused.
 */
test("addNode can name a section, and the echo confirms the committed id", async () => {
    const intent = createFallbackIntentPlan("A marketing page for a research archive");
    let echo = "";
    const authored = await authorPageDocument({
        prompt: "Name an added section",
        intent,
        identity: identity(),
    }, {
        runAgent: async (context) => {
            await tool(context.tools, "commitStyleChoice").execute("c", { registerId: "basel-severe" });
            const result = await tool(context.tools, "addNode").execute("a", {
                node: { id: "routes_plan", component: "Heading", componentVersion: 1, props: { text: "Where every line runs" }, anchor: "Routes" },
                index: 1,
            });
            echo = result.content[0].text;
            return { summary: "added", toolCalls: [] };
        },
    });
    assert.match(echo, /routes_plan is now reachable as #routes/);
    assert.equal(documentAnchorIndex(authored.document).get("routes"), "routes_plan");
});
test("replaceNode carries anchor, placement, and marks forward; an explicit anchor wins", () => {
    const original = marketingFixture();
    const hero = original.nodes.find((node) => node.component === "Hero");
    hero.anchor = "Overview";
    hero.placement = "full-bleed";
    hero.marks = { emphasis: "strong" };
    const replaced = applyAuthoringOperation(original, {
        type: "replaceNode",
        nodeId: hero.id,
        node: { id: hero.id, component: "Hero", componentVersion: 1, variant: hero.variant, props: { ...hero.props, headline: "A different claim entirely." } },
    });
    assert.equal(replaced.ok, true, JSON.stringify(replaced.diagnostics));
    const kept = replaced.document.nodes.find((node) => node.id === hero.id);
    assert.equal(kept.anchor, "Overview", "anchor was destroyed by replaceNode");
    assert.equal(kept.placement, "full-bleed", "placement was destroyed by replaceNode");
    assert.deepEqual(kept.marks, { emphasis: "strong" }, "marks were destroyed by replaceNode");
    const renamed = applyAuthoringOperation(original, {
        type: "replaceNode",
        nodeId: hero.id,
        node: { id: hero.id, component: "Hero", componentVersion: 1, variant: hero.variant, props: hero.props, anchor: "Fresh Start" },
    });
    assert.equal(renamed.ok, true);
    assert.equal(renamed.document.nodes.find((node) => node.id === hero.id).anchor, "Fresh Start");
});
test("a refused anchor is accepted but never echoed as reachable", async () => {
    // "start" is the CTA's own alias, so declaring it on the hero is a reserved-id conflict. The call
    // must still land (a rejection takes the batch's copy with it — r10), but the echo has to say the
    // name was NOT taken and which id to use instead. r13's author self-corrected on far less.
    const intent = createFallbackIntentPlan("A marketing page for a research archive");
    let echo = "";
    await authorPageDocument({
        prompt: "Conflicted anchor",
        intent,
        identity: identity(),
    }, {
        runAgent: async (context) => {
            await tool(context.tools, "commitStyleChoice").execute("c", { registerId: "basel-severe" });
            const result = await tool(context.tools, "setProps").execute("s", {
                nodeId: "hero_main",
                props: { headline: "Claims and proof." },
                anchor: "Start",
            });
            echo = result.content[0].text;
            return { summary: "named", toolCalls: [] };
        },
    });
    assert.match(echo, /NOT taken/);
    assert.match(echo, /#hero_main/);
    assert.doesNotMatch(echo, /hero_main is now reachable as #start/);
});
test("a batch with one good and one refused name gets per-name verdicts in one message", async () => {
    const intent = createFallbackIntentPlan("A marketing page for a research archive");
    let echo = "";
    await authorPageDocument({
        prompt: "Batch anchors",
        intent,
        identity: identity(),
    }, {
        runAgent: async (context) => {
            await tool(context.tools, "commitStyleChoice").execute("c", { registerId: "basel-severe" });
            const result = await tool(context.tools, "setPropsBatch").execute("b", {
                updates: [
                    { nodeId: "hero_main", props: { headline: "Routes and fares, stated plainly." }, anchor: "Routes & Fares" },
                    { nodeId: "features_main", props: { heading: "The system" }, anchor: "Start" },
                ],
            });
            echo = result.content[0].text;
            return { summary: "batch named", toolCalls: [] };
        },
    });
    // Normalization truth: the author typed "Routes & Fares" and links must use the slug the
    // document actually indexes.
    assert.match(echo, /hero_main is now reachable as #routes-fares/);
    assert.match(echo, /features_main asked to be named "#start", but/);
    assert.match(echo, /NOT taken/);
});
//# sourceMappingURL=authoring.test.js.map