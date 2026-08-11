import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { loadV7Artifact, persistV7Artifact, purgeV7ArtifactRun } from "./artifacts.js";
import { compilePageDocument } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import { createFallbackIntentPlan } from "./intent.js";
import { renderPageDocument } from "./render-page-document.js";
import { validateRenderableAssets } from "./renderer-preact.js";
import { runV7ShadowGeneration } from "./shadow-generation.js";
import { v7ArtistryDocumentDigest } from "./artistry-repair.js";
import { buildV7AuthorshipEvidence } from "./authorship.js";
import { prepareV7VisualCandidateSet } from "./visual-candidates.js";
import { evaluateRenderedDistinctiveness, } from "./visual-evidence.js";
class MemoryObjectStore {
    values = new Map();
    writes = [];
    async put(key, body, _opts) {
        this.values.set(key, Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body));
        this.writes.push(key);
    }
    async get(key) {
        const value = this.values.get(key);
        return value ? Buffer.from(value) : null;
    }
    async getText(key) {
        const value = await this.get(key);
        return value?.toString("utf8") ?? null;
    }
    async head(key) {
        const value = this.values.get(key);
        return value ? { size: value.byteLength } : null;
    }
    async delete(key) {
        this.values.delete(key);
    }
    async list(prefix) {
        return [...this.values.keys()].filter((key) => key.startsWith(prefix)).sort();
    }
    async url(key, _opts) {
        return `/__store/${key}`;
    }
}
function pendingVisualReport(candidates) {
    const viewports = [
        { id: "narrow", width: 390, height: 844 },
        { id: "medium", width: 768, height: 900 },
        { id: "wide", width: 1440, height: 1000 },
    ];
    return {
        schemaVersion: 1,
        algorithm: "asa-structural-distance-v1",
        viewports,
        candidates: candidates.map((candidate) => ({
            candidateId: candidate.candidateId,
            archetypeId: candidate.archetypeId,
            status: "pending_judgement",
            staticAssessment: candidate.staticAssessment,
            captures: viewports.map((viewport) => ({
                viewport: viewport.id,
                width: viewport.width,
                height: viewport.height,
                digest: `sha256:${"0".repeat(64)}`,
                bytes: 1,
            })),
            pairwise: candidates.filter((sibling) => sibling.candidateId !== candidate.candidateId).map((sibling) => ({
                archetypeId: sibling.archetypeId,
                distance: 0.3,
                byViewport: { narrow: 0.3, medium: 0.3, wide: 0.3 },
            })),
        })),
        acceptedCandidateIds: [],
        eliminatedCandidateIds: [],
        pendingCandidateIds: candidates.map((candidate) => candidate.candidateId),
    };
}
function geometryPng(kind) {
    const canvas = createCanvas(160, 100);
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, 160, 100);
    if (kind === "orbit") {
        context.fillStyle = "#111";
        context.beginPath();
        context.arc(80, 50, 40, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.arc(80, 50, 22, 0, Math.PI * 2);
        context.stroke();
        context.fillRect(75, 6, 10, 88);
    }
    else if (kind === "field") {
        context.fillStyle = "#111";
        for (let index = 0; index < 8; index += 1)
            context.fillRect(8 + index * 19, 10 + (index % 3) * 22, 9, 62 - (index % 3) * 12);
    }
    else if (kind === "flow") {
        context.fillStyle = "#111";
        context.beginPath();
        context.arc(48, 50, 34, 0, Math.PI * 2);
        context.fill();
        for (let row = 0; row < 6; row += 1)
            context.fillRect(88, 12 + row * 14, 64 - row * 5, 5);
    }
    else if (kind === "signal") {
        context.fillStyle = "#111";
        context.fillRect(8, 8, 144, 84);
        context.fillStyle = "#0af";
        context.fillRect(0, 24, 112, 7);
        context.fillRect(46, 51, 114, 13);
        context.fillRect(18, 79, 80, 4);
    }
    else if (kind === "top" || kind === "bottom") {
        context.fillStyle = "#111";
        context.fillRect(8, kind === "top" ? 8 : 58, 144, 34);
        context.fillStyle = "#0af";
        context.fillRect(66, kind === "top" ? 56 : 12, 28, 28);
    }
    else if (kind === "split") {
        context.fillStyle = "#111";
        context.beginPath();
        context.arc(80, 50, 42, 0, Math.PI * 2);
        context.arc(80, 50, 24, 0, Math.PI * 2, true);
        context.fill();
        context.fillStyle = "#f30";
        context.fillRect(74, 4, 12, 92);
    }
    else if (kind === "quadrants") {
        context.fillStyle = "#111";
        context.fillRect(8, 8, 56, 34);
        context.fillRect(96, 58, 56, 34);
        context.fillStyle = "#0af";
        context.fillRect(72, 8, 16, 84);
    }
    else if (kind === "rail") {
        context.fillStyle = "#111";
        context.fillRect(8, 8, 28, 84);
        context.fillRect(48, 8, 104, 18);
        context.fillRect(48, 38, 104, 54);
        context.fillStyle = "#f30";
        context.fillRect(8, 44, 144, 8);
    }
    else if (kind === "steps") {
        context.fillStyle = "#111";
        for (let row = 0; row < 4; row += 1) {
            for (let column = 0; column < 6; column += 1) {
                if ((row + column) % 2 === 0)
                    context.fillRect(8 + column * 24, 8 + row * 22, 14, 14);
            }
        }
        context.fillStyle = "#0af";
        context.fillRect(0, 44, 160, 8);
    }
    else if (kind === "center") {
        context.fillStyle = "#111";
        context.fillRect(52, 12, 56, 76);
        context.fillStyle = "#0a7";
        context.fillRect(12, 42, 136, 16);
    }
    else if (kind === "cross") {
        context.fillStyle = "#111";
        context.fillRect(72, 6, 16, 88);
        context.fillRect(16, 42, 128, 16);
    }
    else if (kind === "diagonal") {
        context.fillStyle = "#111";
        context.beginPath();
        context.moveTo(8, 84);
        context.lineTo(48, 8);
        context.lineTo(152, 16);
        context.lineTo(112, 92);
        context.closePath();
        context.fill();
    }
    else if (kind === "corners") {
        context.fillStyle = "#111";
        context.fillRect(8, 8, 48, 32);
        context.fillRect(104, 60, 48, 32);
        context.fillStyle = "#f30";
        context.fillRect(68, 36, 24, 28);
    }
    else if (kind === "frame") {
        context.fillStyle = "#111";
        context.fillRect(6, 6, 148, 14);
        context.fillRect(6, 80, 148, 14);
        context.fillRect(6, 20, 14, 60);
        context.fillRect(140, 20, 14, 60);
    }
    else if (kind === "bands") {
        context.fillStyle = "#111";
        context.fillRect(8, 10, 144, 12);
        context.fillRect(8, 44, 144, 12);
        context.fillRect(8, 78, 144, 12);
    }
    else if (kind === "columns") {
        context.fillStyle = "#111";
        context.fillRect(12, 8, 24, 84);
        context.fillRect(68, 8, 24, 84);
        context.fillRect(124, 8, 24, 84);
    }
    else if (kind === "spotlight") {
        context.fillStyle = "#111";
        context.beginPath();
        context.arc(80, 50, 38, 0, Math.PI * 2);
        context.fill();
    }
    else if (kind !== "flat") {
        context.fillStyle = "#111";
        context.fillRect(kind === "left" ? 8 : 92, 8, 60, 84);
        context.fillStyle = "#f30";
        context.fillRect(kind === "left" ? 76 : 8, 48, 60, 12);
    }
    return canvas.toBuffer("image/png");
}
function evidencePng(width, height, index) {
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    context.fillStyle = index % 2 === 0 ? "#f6f2e9" : "#17202a";
    context.fillRect(0, 0, width, height);
    context.fillStyle = index % 2 === 0 ? "#d52b1e" : "#f4c542";
    context.fillRect(Math.max(4, Math.floor(width * 0.08)), 4, Math.max(12, Math.floor(width * 0.38)), Math.max(12, height - 8));
    return canvas.toBuffer("image/png");
}
function designSystem(archetypeId = "swiss-modernist") {
    const archetype = getArchetype(archetypeId);
    assert.ok(archetype);
    return resolveDesignSystem(archetype, { id: `legacy_${archetypeId}`, prompt: "A governed archive" });
}
test("renderer resolves a declared Hero media binding from the trusted asset manifest", () => {
    const document = marketingFixture();
    document.nodes[1].bindings = {
        assets: { media: { assetId: "asset_archive", alt: "Sunlit archive shelves <east>" } },
    };
    const missing = renderPageDocument(document, designSystem());
    assert.equal(missing.ok, false);
    assert.ok(missing.diagnostics.some((item) => item.code === "V7_ASSET_UNAVAILABLE"));
    const wrongKind = renderPageDocument(document, designSystem(), {
        assets: [{ id: "asset_archive", kind: "logo", src: "/vibes/archive/logo.svg" }],
    });
    assert.equal(wrongKind.ok, false);
    assert.ok(wrongKind.diagnostics.some((item) => item.code === "V7_ASSET_KIND_INVALID"));
    const rendered = renderPageDocument(document, designSystem(), {
        assets: [{ id: "asset_archive", kind: "image", src: "/vibes/archive/hero.webp", width: 1600, height: 900 }],
    });
    assert.equal(rendered.ok, true, JSON.stringify(rendered.diagnostics));
    if (!rendered.ok)
        return;
    assert.match(rendered.rendered.body, /src="\/vibes\/archive\/hero.webp"/);
    assert.match(rendered.rendered.body, /alt="Sunlit archive shelves &lt;east>"/);
    assert.match(rendered.rendered.body, /width="1600"/);
});
test("compiler rejects undeclared asset slots and missing required alternative text", () => {
    const unknown = marketingFixture();
    unknown.nodes[1].bindings = { assets: { soundtrack: { assetId: "asset_audio", alt: "Audio" } } };
    assert.ok(compilePageDocument(unknown).diagnostics.some((item) => item.code === "V7_ASSET_SLOT_UNKNOWN"));
    const missingAlt = marketingFixture();
    missingAlt.nodes[1].bindings = { assets: { media: { assetId: "asset_image" } } };
    const result = compilePageDocument(missingAlt);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some((item) => item.path?.endsWith("/bindings/assets/media/alt")));
});
test("renderer rejects an aggregate embedded asset payload above the runtime budget", () => {
    const compiled = compilePageDocument(marketingFixture());
    assert.equal(compiled.ok, true);
    if (!compiled.ok || !compiled.page)
        return;
    const oversized = Array.from({ length: 7 }, (_, index) => ({
        id: `asset_large_${index}`,
        kind: "illustration",
        src: `data:image/png;base64,${"A".repeat(1_200_000)}`,
    }));
    const diagnostics = validateRenderableAssets(compiled.page, oversized);
    assert.ok(diagnostics.some((item) => item.code === "V7_DOCUMENT_LIMIT_EXCEEDED" && /8 MB/.test(item.message)));
});
test("v7 artifact persistence commits the manifest last and round-trips complete provenance", async () => {
    const store = new MemoryObjectStore();
    const document = marketingFixture();
    const intent = createFallbackIntentPlan("A governed archive for research teams");
    const rendered = renderPageDocument(document, designSystem());
    assert.equal(rendered.ok, true);
    if (!rendered.ok)
        return;
    const assets = [{
            id: "asset_local_fallback",
            kind: "illustration",
            src: "data:image/png;base64,AAAA",
            lifecycle: "authored-fallback",
            provenance: {
                origin: "v7-local-creative",
                capability: "generate_illustration",
                sourceDigest: `sha256:${"a".repeat(64)}`,
            },
        }];
    const saved = await persistV7Artifact({
        runId: "run_artifact_01",
        document,
        intent,
        rendered: rendered.rendered,
        assets,
        source: { mode: "shadow", legacyDesignId: "legacy_01" },
        authoring: {
            summary: "No changes required.",
            toolCalls: [],
            evidence: buildV7AuthorshipEvidence({
                initialDocument: document,
                committedBaseline: document,
                finalDocument: document,
                baselineKind: "generated-seed",
                styleCommitRequired: false,
                styleCommitSequence: null,
                acceptedOperations: [],
            }),
        },
    }, { store, tenantId: "tenant_test", now: () => new Date("2026-07-12T12:00:00.000Z") });
    assert.equal(store.writes.at(-1), saved.manifestKey);
    assert.equal(saved.manifest.schemaVersion, 4);
    assert.equal(saved.manifest.status, "complete");
    assert.equal(saved.provenance.outputs.html, saved.manifest.objects.html.digest);
    assert.equal(saved.provenance.inputs.document, saved.manifest.objects.document.digest);
    assert.equal(saved.provenance.authoring?.evidence?.classification, "seed-retained");
    await assert.rejects(persistV7Artifact({ runId: "run_artifact_01", document, intent, rendered: rendered.rendered }, { store, tenantId: "tenant_test" }), /immutable and already exists/);
    const loaded = await loadV7Artifact("run_artifact_01", { store, tenantId: "tenant_test" });
    assert.equal(loaded.ok, true, JSON.stringify(loaded.diagnostics));
    if (!loaded.ok)
        return;
    assert.deepEqual(loaded.artifact.document, document);
    assert.equal(loaded.artifact.provenance.source.legacyDesignId, "legacy_01");
    assert.equal(loaded.artifact.catalog.digest, loaded.artifact.manifest.catalogDigest);
    assert.equal(loaded.artifact.html, rendered.rendered.html);
    assert.equal(loaded.artifact.assets[0]?.lifecycle, "authored-fallback");
    assert.equal(loaded.artifact.assets[0]?.provenance?.capability, "generate_illustration");
    assert.equal(loaded.artifact.artistry.static.passed, true);
    assert.equal(loaded.artifact.artistry.rendered, null);
});
test("schema v3 archives every visual evidence image and detects capture tampering", async () => {
    const store = new MemoryObjectStore();
    const document = marketingFixture();
    const intent = createFallbackIntentPlan("A governed archive for research teams");
    const system = designSystem();
    const rendered = renderPageDocument(document, system);
    assert.equal(rendered.ok, true);
    if (!rendered.ok)
        return;
    const prepared = prepareV7VisualCandidateSet(document, intent.product, system);
    let rawCaptures = [];
    const report = await evaluateRenderedDistinctiveness(prepared.candidates, {
        capture: async (candidates, viewports) => candidates.map((candidate, candidateIndex) => ({
            candidateId: candidate.candidateId,
            archetypeId: candidate.archetypeId,
            captures: viewports.map((viewport, viewportIndex) => ({
                viewport,
                png: evidencePng(viewport.width, viewport.height, candidateIndex),
                fullPagePng: evidencePng(viewport.width, viewport.height + 120, candidateIndex + 1),
                evidenceNodes: candidate.staticAssessment.evidenceNodeIds.map((nodeId, nodeIndex) => ({
                    nodeId,
                    png: evidencePng(96, 56, candidateIndex + viewportIndex + nodeIndex),
                })),
            })),
        })),
        onCaptured: (captures) => { rawCaptures = captures; },
    });
    assert.equal(report.schemaVersion, 3);
    const saved = await persistV7Artifact({
        runId: "run_visual_archive",
        document,
        intent,
        rendered: rendered.rendered,
        visualDistinctiveness: report,
        visualCaptures: rawCaptures,
    }, { store, tenantId: "tenant_test" });
    const loaded = await loadV7Artifact("run_visual_archive", { store, tenantId: "tenant_test" });
    assert.equal(loaded.ok, true, JSON.stringify(loaded.diagnostics));
    if (!loaded.ok)
        return;
    assert.ok(loaded.artifact.captures);
    const expectedEntries = prepared.candidates.reduce((total, candidate) => total + 3 * (2 + candidate.staticAssessment.evidenceNodeIds.length), 0);
    assert.equal(loaded.artifact.captures.entries.length, expectedEntries);
    assert.equal(saved.provenance.outputs.captures, saved.manifest.objects.captures?.digest);
    const firstCapture = loaded.artifact.captures.entries[0];
    store.values.set(firstCapture.object.key, Buffer.from("tampered capture"));
    const tampered = await loadV7Artifact("run_visual_archive", { store, tenantId: "tenant_test" });
    assert.equal(tampered.ok, false);
    assert.ok(tampered.diagnostics.some((item) => item.code === "V7_ARTIFACT_DIGEST_MISMATCH"));
});
test("artifact reader rejects tampering and never accepts an uncommitted directory", async () => {
    const store = new MemoryObjectStore();
    const absent = await loadV7Artifact("partial_run", { store, tenantId: "tenant_test" });
    assert.equal(absent.ok, false);
    assert.ok(absent.diagnostics.some((item) => item.code === "V7_ARTIFACT_INCOMPLETE"));
    const document = marketingFixture();
    const rendered = renderPageDocument(document, designSystem());
    assert.equal(rendered.ok, true);
    if (!rendered.ok)
        return;
    const saved = await persistV7Artifact({
        runId: "tamper_run",
        document,
        intent: createFallbackIntentPlan("A governed archive"),
        rendered: rendered.rendered,
    }, { store, tenantId: "tenant_test" });
    store.values.set(saved.manifest.objects.document.key, Buffer.from("{}\n"));
    const loaded = await loadV7Artifact("tamper_run", { store, tenantId: "tenant_test" });
    assert.equal(loaded.ok, false);
    assert.ok(loaded.diagnostics.some((item) => item.code === "V7_ARTIFACT_DIGEST_MISMATCH"));
});
test("explicit retention cleanup erases one immutable run prefix without crossing tenant or run boundaries", async () => {
    const store = new MemoryObjectStore();
    const document = marketingFixture();
    const rendered = renderPageDocument(document, designSystem());
    assert.equal(rendered.ok, true);
    if (!rendered.ok)
        return;
    const intent = createFallbackIntentPlan("A governed archive");
    await persistV7Artifact({ runId: "purge_target", document, intent, rendered: rendered.rendered }, { store, tenantId: "tenant_test" });
    await persistV7Artifact({ runId: "purge_survivor", document, intent, rendered: rendered.rendered }, { store, tenantId: "tenant_test" });
    const deleted = await purgeV7ArtifactRun("purge_target", { store, tenantId: "tenant_test" });
    assert.ok(deleted >= 8);
    assert.equal((await loadV7Artifact("purge_target", { store, tenantId: "tenant_test" })).ok, false);
    assert.equal((await loadV7Artifact("purge_survivor", { store, tenantId: "tenant_test" })).ok, true);
    assert.ok([...store.values.keys()].every((key) => !key.includes("/purge_target/")));
});
test("shadow integration is rollback-safe by default and persists separately when enabled", async () => {
    const disabled = await runV7ShadowGeneration({
        legacyDesignId: "legacy_disabled",
        prompt: "A governed archive",
        designSystem: designSystem(),
    }, { mode: "off" });
    assert.deepEqual(disabled, { status: "disabled" });
    const store = new MemoryObjectStore();
    const completed = await runV7ShadowGeneration({
        legacyDesignId: "legacy_enabled",
        prompt: "A governed archive for research teams",
        designSystem: designSystem(),
    }, {
        mode: "shadow",
        authorMode: "seed",
        distinctivenessMode: "off",
        persist: (input) => persistV7Artifact(input, { store, tenantId: "tenant_test" }),
    });
    assert.equal(completed.status, "complete", completed.status === "failed" ? completed.error : completed.status === "rejected" ? completed.reason : undefined);
    if (completed.status !== "complete")
        return;
    assert.match(completed.artifact.manifestKey, /\/v7\/runs\/v7_legacy_enabled\/manifest\.json$/);
    assert.equal(completed.artifact.provenance.source.mode, "shadow");
    assert.equal(completed.artifact.provenance.source.legacyDesignId, "legacy_enabled");
    assert.equal(completed.authoring, null);
    assert.equal(completed.visualDistinctiveness, null);
});
test("unbound registered media is excluded from the immutable artifact manifest", async () => {
    const store = new MemoryObjectStore();
    const completed = await runV7ShadowGeneration({
        legacyDesignId: "legacy_unbound_media",
        prompt: "A governed archive for research teams",
        designSystem: designSystem(),
        assets: [{
                id: `asset_media_${"a".repeat(24)}`,
                kind: "image",
                src: "/vibes/v7-media-a/image-w960-a.webp",
                mimeType: "image/webp",
                width: 960,
                height: 480,
                description: "An optional archive field",
                altRequired: true,
                lifecycle: "ready",
                provenance: { origin: "v7-raster-ingest", sourceDigest: `sha256:${"b".repeat(64)}` },
            }],
    }, {
        mode: "shadow",
        authorMode: "seed",
        distinctivenessMode: "off",
        persist: (input) => persistV7Artifact(input, { store, tenantId: "tenant_test" }),
    });
    assert.equal(completed.status, "complete", completed.status === "failed" ? completed.error : undefined);
    const loaded = await loadV7Artifact("v7_legacy_unbound_media", { store, tenantId: "tenant_test" });
    assert.equal(loaded.ok, true, JSON.stringify(loaded.diagnostics));
    if (loaded.ok)
        assert.deepEqual(loaded.artifact.assets, []);
});
test("controlled agentic runs fail before visual judging when the author retains the seed", async () => {
    let visualEvaluations = 0;
    const result = await runV7ShadowGeneration({
        legacyDesignId: "legacy_seed_retained_agent",
        prompt: "A governed archive for research teams",
        designSystem: designSystem(),
        authorshipRequirements: [{
                id: "proof",
                description: "Require an authored proof phrase.",
                evidencePhrases: ["Evidence remains attached to every claim"],
            }],
    }, {
        mode: "shadow",
        authorMode: "agent",
        distinctivenessMode: "gate",
        requireAgentAuthorship: true,
        runAgent: async () => ({ summary: "No mutation was made.", toolCalls: [] }),
        evaluateVisual: async (candidates) => {
            visualEvaluations += 1;
            return pendingVisualReport(candidates);
        },
    });
    assert.equal(result.status, "failed");
    if (result.status !== "failed")
        return;
    assert.match(result.error, /authorship gate failed.*classification=failed/i);
    assert.equal(visualEvaluations, 0);
    assert.equal(result.cost?.totalUsd, 0);
});
test("direct generation marks immutable provenance as direct while retaining the legacy linkage", async () => {
    const store = new MemoryObjectStore();
    const completed = await runV7ShadowGeneration({
        legacyDesignId: "legacy_direct",
        prompt: "A governed archive for research teams",
        designSystem: designSystem(),
    }, {
        mode: "direct",
        authorMode: "seed",
        distinctivenessMode: "off",
        registerMode: "canonical",
        persist: (input) => persistV7Artifact(input, { store, tenantId: "tenant_test" }),
    });
    assert.equal(completed.status, "complete", completed.status === "failed" ? completed.error : undefined);
    if (completed.status !== "complete")
        return;
    assert.equal(completed.artifact.provenance.source.mode, "direct");
    assert.equal(completed.artifact.provenance.source.legacyDesignId, "legacy_direct");
});
test("editorial direct generation compiles and round-trips entirely from the local seed", async () => {
    const store = new MemoryObjectStore();
    const completed = await runV7ShadowGeneration({
        legacyDesignId: "legacy_editorial",
        prompt: "Generate a swiss magazine catalog",
        designSystem: designSystem("swiss-modernist"),
    }, {
        mode: "direct",
        authorMode: "seed",
        distinctivenessMode: "off",
        registerMode: "canonical",
        persist: (input) => persistV7Artifact(input, { store, tenantId: "tenant_test" }),
    });
    assert.equal(completed.status, "complete", completed.status === "failed" ? completed.error : undefined);
    if (completed.status !== "complete")
        return;
    assert.equal(completed.cost.totalUsd, 0);
    assert.deepEqual(completed.cost.roles, []);
    assert.equal(completed.artifact.compiled.kind, "editorial");
    assert.deepEqual(completed.artifact.compiled.nodes.map((node) => node.component), ["Navbar", "DataLedger", "EditorialMasthead", "StoryIndex", "ArticleBody", "Footer"]);
    const loaded = await loadV7Artifact("v7_legacy_editorial", { store, tenantId: "tenant_test" });
    assert.equal(loaded.ok, true, JSON.stringify(loaded.diagnostics));
    if (!loaded.ok)
        return;
    assert.equal(loaded.artifact.document.kind, "editorial");
    assert.equal(loaded.artifact.artistry.decision, "unassessed");
    assert.match(loaded.artifact.html, /data-asa-kind="editorial"/);
});
test("shadow measurement persists pending evidence and gate mode refuses to treat it as acceptance", async () => {
    const store = new MemoryObjectStore();
    const input = {
        legacyDesignId: "legacy_visual",
        prompt: "A governed archive for research teams",
        designSystem: designSystem(),
    };
    const measured = await runV7ShadowGeneration(input, {
        mode: "shadow",
        authorMode: "seed",
        distinctivenessMode: "measure",
        evaluateVisual: async (candidates) => pendingVisualReport(candidates),
        persist: (artifact) => persistV7Artifact(artifact, { store, tenantId: "tenant_test" }),
    });
    assert.equal(measured.status, "complete", measured.status === "failed" ? measured.error : undefined);
    if (measured.status !== "complete")
        return;
    assert.equal(measured.visualDistinctiveness?.pendingCandidateIds.length, 24);
    const loaded = await loadV7Artifact("v7_legacy_visual", { store, tenantId: "tenant_test" });
    assert.equal(loaded.ok, true, JSON.stringify(loaded.diagnostics));
    if (!loaded.ok)
        return;
    assert.equal(loaded.artifact.artistry.rendered?.pendingCandidateIds.length, 24);
    const gated = await runV7ShadowGeneration({ ...input, legacyDesignId: "legacy_visual_gate" }, {
        mode: "shadow",
        authorMode: "seed",
        distinctivenessMode: "gate",
        evaluateVisual: async (candidates) => pendingVisualReport(candidates),
        persist: (artifact) => persistV7Artifact(artifact, { store, tenantId: "tenant_test" }),
    });
    assert.equal(gated.status, "rejected");
    if (gated.status !== "rejected")
        return;
    assert.match(gated.reason, /requires a configured visual judge/);
    const rejected = await loadV7Artifact("v7_legacy_visual_gate", { store, tenantId: "tenant_test" });
    assert.equal(rejected.ok, true, JSON.stringify(rejected.diagnostics));
    if (rejected.ok)
        assert.equal(rejected.artifact.artistry.decision, "rejected");
});
test("shadow gate persists a repaired document only after rerendered Phase 3 acceptance", async () => {
    const store = new MemoryObjectStore();
    let evaluations = 0;
    const buffers = [geometryPng("left"), geometryPng("right"), geometryPng("flat"), geometryPng("top"), geometryPng("bottom"), geometryPng("center"), geometryPng("cross"), geometryPng("diagonal"), geometryPng("corners"), geometryPng("frame"), geometryPng("bands"), geometryPng("columns"), geometryPng("spotlight"), geometryPng("split"), geometryPng("steps"), geometryPng("quadrants"), geometryPng("rail"), geometryPng("orbit"), geometryPng("field"), geometryPng("flow"), geometryPng("signal")];
    const completed = await runV7ShadowGeneration({
        legacyDesignId: "legacy_repaired_gate",
        prompt: "A governed archive for research teams",
        designSystem: designSystem(),
    }, {
        mode: "shadow",
        authorMode: "seed",
        distinctivenessMode: "gate",
        maxArtistryRepairs: 2,
        evaluateVisual: async (candidates) => {
            const passCurrent = evaluations++ > 0;
            // Keep this repair-state test on its original synthetic geometry board; the 23-family
            // projection contract is exercised independently by visual-evidence.test.ts.
            return evaluateRenderedDistinctiveness(candidates.slice(0, 19), {
                capture: async (items, viewports) => items.map((candidate, index) => ({
                    candidateId: candidate.candidateId,
                    archetypeId: candidate.archetypeId,
                    captures: viewports.map((viewport) => ({ viewport, png: buffers[index] })),
                })),
                judge: async ({ candidate }) => {
                    const passing = candidate.archetypeId !== "swiss-modernist" || passCurrent;
                    return passing
                        ? { verifierScore: 92, signatureLegibilityScore: 90, genericityScore: 8, findings: [] }
                        : {
                            verifierScore: 60,
                            signatureLegibilityScore: 55,
                            genericityScore: 45,
                            findings: [{
                                    category: "signature",
                                    severity: "major",
                                    message: "The authored hero does not make the signature move legible.",
                                    evidenceNodeIds: [candidate.staticAssessment.evidenceNodeIds[1]],
                                    viewports: ["medium", "wide"],
                                    suggestedAction: "adjust_props",
                                }],
                        };
                },
            });
        },
        repair: async (options) => {
            const repaired = structuredClone(options.document);
            repaired.nodes.find((node) => node.id === "hero_main").props.headline = "A visibly repaired archive proposition.";
            return {
                document: repaired,
                changed: true,
                record: {
                    schemaVersion: 1,
                    iteration: options.iteration,
                    targetNodeIds: ["hero_main"],
                    findings: options.findings,
                    operations: [{ name: "setProps", args: { nodeId: "hero_main" } }],
                    summary: "Repaired the authored hero.",
                    beforeDocumentDigest: v7ArtistryDocumentDigest(options.document),
                    afterDocumentDigest: v7ArtistryDocumentDigest(repaired),
                },
            };
        },
        persist: (artifact) => persistV7Artifact(artifact, { store, tenantId: "tenant_test" }),
    });
    assert.equal(completed.status, "complete", completed.status === "failed" ? completed.error : completed.status === "rejected" ? completed.reason : undefined);
    if (completed.status !== "complete")
        return;
    assert.equal(evaluations, 2);
    assert.equal(completed.artistryRepairs.length, 1);
    assert.equal(completed.visualDistinctiveness?.candidates.length, 19);
    assert.ok(completed.visualDistinctiveness?.acceptedCandidateIds.some((candidateId) => candidateId.endsWith("_swiss-modernist")));
    const loaded = await loadV7Artifact("v7_legacy_repaired_gate", { store, tenantId: "tenant_test" });
    assert.equal(loaded.ok, true, JSON.stringify(loaded.diagnostics));
    if (!loaded.ok)
        return;
    assert.equal(loaded.artifact.document.nodes.find((node) => node.id === "hero_main")?.props.headline, "A visibly repaired archive proposition.");
    assert.equal(loaded.artifact.artistry.repairs?.length, 1);
    assert.equal(loaded.artifact.artistry.decision, "accepted");
});
//# sourceMappingURL=artifact-integration.test.js.map