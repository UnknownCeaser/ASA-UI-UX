import { createHash } from "node:crypto";
import { getObjectStore } from "../../storage/index.js";
import { v7Artifact, v7ArtifactPrefix } from "../../storage/keys.js";
import { currentTenant } from "../../tenancy/context.js";
import { COMPILER_VERSION, RENDERER_PREACT_VERSION, V7_ARTIFACT_VERSION, } from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import { validateIntentPlan } from "./intent.js";
import { validateRenderableAssets } from "./renderer-preact.js";
import { validatePageDocument } from "./validate.js";
import { migratePageDocument } from "./migrate.js";
import { getArchetypeRegister } from "./profiles.js";
import { isV7RenderedDistinctivenessReport, } from "./visual-evidence.js";
import { isV7ArtistryRepairRecord, v7ArtistryDocumentDigest, } from "./artistry-repair.js";
import { isV7AuthorshipEvidence } from "./authorship.js";
const JSON_CONTENT_TYPE = "application/json";
const HTML_CONTENT_TYPE = "text/html; charset=utf-8";
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const SHA256_DIGEST = /^sha256:[a-f0-9]{64}$/;
const CORE_ARTIFACT_FILES = {
    document: "document.json",
    intent: "intent.json",
    compiled: "compiled.json",
    catalog: "catalog.lock.json",
    assets: "assets.json",
    provenance: "provenance.json",
    html: "page.html",
};
const ARTISTRY_FILE = "artistry.json";
const CAPTURE_INDEX_FILE = "visual-captures.json";
function canonical(value) {
    if (value === null || typeof value !== "object")
        return JSON.stringify(value);
    if (Array.isArray(value))
        return `[${value.map(canonical).join(",")}]`;
    return `{${Object.entries(value)
        .filter(([, child]) => child !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
        .join(",")}}`;
}
export function canonicalV7Json(value) {
    return `${canonical(value)}\n`;
}
export function v7Sha256(value) {
    return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}
function resolvedRegisterProfileDigest(document, catalogDigest) {
    const register = getArchetypeRegister(document.identity.archetypeId, document.style.registerId);
    if (!register)
        throw new Error(`Cannot bind artifact provenance to unknown register ${document.style.registerId}.`);
    return v7Sha256(canonicalV7Json({
        archetypeId: document.identity.archetypeId,
        register,
        catalogDigest,
    }));
}
function artistryDecisionMatches(decision, rendered, archetypeId) {
    if (decision === undefined || decision === "unassessed")
        return true;
    if (decision !== "accepted" && decision !== "rejected")
        return false;
    const candidates = rendered?.candidates.filter((candidate) => candidate.archetypeId === archetypeId) ?? [];
    return candidates.length === 1 && (decision === "accepted"
        ? candidates[0].status === "accepted"
        : candidates[0].status !== "accepted");
}
function artifactDiagnostic(code, message) {
    return { code, severity: "error", owner: "persistence", message };
}
function assertRunId(runId) {
    if (!RUN_ID.test(runId))
        throw new Error(`Invalid v7 artifact run id: ${JSON.stringify(runId)}`);
}
function objectRef(key, body, contentType) {
    return { key, digest: v7Sha256(body), bytes: Buffer.byteLength(body), contentType };
}
function buildCaptureArchive(report, captures, tenantId, runId) {
    if (report.schemaVersion !== 3)
        throw new Error("Immutable capture archives require rendered evidence schema v3.");
    const bodies = [];
    const entries = [];
    const add = (candidateId, archetypeId, viewport, kind, png, expected, nodeId) => {
        if (v7Sha256(png) !== expected.digest || png.byteLength !== expected.bytes) {
            throw new Error(`Visual capture bytes do not match report evidence for ${candidateId}/${viewport}/${kind}.`);
        }
        const suffix = kind === "evidence-node" ? `node-${nodeId}.png` : `${kind}.png`;
        const key = v7Artifact(tenantId, runId, `captures/${candidateId}/${viewport}/${suffix}`);
        const ref = objectRef(key, png, "image/png");
        bodies.push({ key, body: png, ref });
        entries.push({
            candidateId,
            archetypeId,
            viewport,
            kind,
            ...(nodeId ? { nodeId } : {}),
            width: expected.width,
            height: expected.height,
            object: ref,
        });
    };
    for (const candidate of report.candidates) {
        if (!RUN_ID.test(candidate.candidateId))
            throw new Error(`Unsafe visual candidate id ${candidate.candidateId}.`);
        const captured = captures.find((item) => item.candidateId === candidate.candidateId && item.archetypeId === candidate.archetypeId);
        if (!captured)
            throw new Error(`Missing immutable capture bytes for ${candidate.candidateId}.`);
        for (const evidence of candidate.captures) {
            const raw = captured.captures.find((item) => item.viewport.id === evidence.viewport);
            if (!raw || !raw.fullPagePng || !raw.evidenceNodes || !evidence.fullPage || !evidence.evidenceNodes) {
                throw new Error(`Incomplete immutable capture bytes for ${candidate.candidateId}/${evidence.viewport}.`);
            }
            add(candidate.candidateId, candidate.archetypeId, evidence.viewport, "viewport", raw.png, evidence);
            add(candidate.candidateId, candidate.archetypeId, evidence.viewport, "full-page", raw.fullPagePng, evidence.fullPage);
            for (const node of evidence.evidenceNodes) {
                if (!RUN_ID.test(node.nodeId))
                    throw new Error(`Unsafe visual evidence node id ${node.nodeId}.`);
                const rawNode = raw.evidenceNodes.find((item) => item.nodeId === node.nodeId);
                if (!rawNode)
                    throw new Error(`Missing immutable evidence crop ${node.nodeId}.`);
                add(candidate.candidateId, candidate.archetypeId, evidence.viewport, "evidence-node", rawNode.png, node, node.nodeId);
            }
        }
    }
    if (new Set(bodies.map((item) => item.key)).size !== bodies.length)
        throw new Error("Visual capture archive contains duplicate paths.");
    return { index: { schemaVersion: 1, entries }, bodies };
}
/**
 * Persist a reproducible v7 bundle. Data objects are written first and `manifest.json` last; readers
 * therefore never treat a partially-written run as complete. Failed writes are cleaned up best-effort.
 */
export async function persistV7Artifact(input, options = {}) {
    assertRunId(input.runId);
    const checkedDocument = validatePageDocument(input.document);
    if (!checkedDocument.ok)
        throw new Error(`Invalid v7 PageDocument: ${checkedDocument.diagnostics.map((item) => item.message).join("; ")}`);
    const checkedIntent = validateIntentPlan(input.intent);
    if (!checkedIntent.ok)
        throw new Error(`Invalid v7 IntentPlan: ${checkedIntent.diagnostics.map((item) => item.message).join("; ")}`);
    if (input.intent.pageKind !== input.document.kind)
        throw new Error("IntentPlan page kind does not match PageDocument kind.");
    if (input.visualDistinctiveness && !isV7RenderedDistinctivenessReport(input.visualDistinctiveness)) {
        throw new Error("Invalid v7 rendered distinctiveness report.");
    }
    const repairRecords = [...(input.artistryRepairs ?? [])];
    if (repairRecords.some((record) => !isV7ArtistryRepairRecord(record)) ||
        repairRecords.some((record, index) => record.iteration !== index + 1) ||
        repairRecords.some((record, index) => index > 0 && record.beforeDocumentDigest !== repairRecords[index - 1].afterDocumentDigest) ||
        (repairRecords.length > 0 && repairRecords.at(-1).afterDocumentDigest !== v7ArtistryDocumentDigest(input.document))) {
        throw new Error("Invalid v7 artistry repair provenance.");
    }
    const artistryDecision = input.artistryDecision ?? "unassessed";
    if (!artistryDecisionMatches(artistryDecision, input.visualDistinctiveness, input.document.identity.archetypeId)) {
        throw new Error("V7 artistry decision does not match the authored candidate's rendered assessment.");
    }
    const compiledResult = compilePageDocument(input.document, {
        ...(input.layoutStructure ? { layoutStructure: input.layoutStructure } : {}),
    });
    if (!compiledResult.ok || !compiledResult.page) {
        throw new Error(`Unable to compile v7 artifact: ${compiledResult.diagnostics.map((item) => item.message).join("; ")}`);
    }
    const store = options.store ?? getObjectStore();
    const tenantId = options.tenantId ?? currentTenant();
    const createdAt = (options.now ?? (() => new Date()))().toISOString();
    const compiled = compiledResult.page;
    const catalog = compiled.catalog;
    const assets = [...(input.assets ?? [])];
    const captureArchive = input.visualDistinctiveness?.schemaVersion === 3
        ? buildCaptureArchive(input.visualDistinctiveness, input.visualCaptures ?? [], tenantId, input.runId)
        : undefined;
    if (input.visualCaptures?.length && !captureArchive) {
        throw new Error("Visual capture bytes require a schema v3 rendered distinctiveness report.");
    }
    const bodies = {
        document: canonicalV7Json(input.document),
        intent: canonicalV7Json(input.intent),
        compiled: canonicalV7Json(compiled),
        catalog: canonicalV7Json(catalog),
        assets: canonicalV7Json(assets),
    };
    const artistry = {
        schemaVersion: 1,
        decision: artistryDecision,
        static: compiled.distinctiveness,
        rendered: input.visualDistinctiveness ?? null,
        repairs: repairRecords,
    };
    const artistryBody = canonicalV7Json(artistry);
    const captureIndexBody = captureArchive ? canonicalV7Json(captureArchive.index) : undefined;
    const provenance = {
        schemaVersion: V7_ARTIFACT_VERSION,
        runId: input.runId,
        createdAt,
        source: input.source ?? { mode: "direct" },
        engine: {
            compilerVersion: COMPILER_VERSION,
            renderer: "preact-ssr",
            rendererVersion: RENDERER_PREACT_VERSION,
        },
        documentId: input.document.id,
        identity: input.document.identity,
        style: input.document.style,
        registerProfileDigest: resolvedRegisterProfileDigest(input.document, catalog.digest),
        selectionEvidence: input.selectionEvidence ?? {
            source: input.document.style.selectionSource,
            committedRegisterId: input.document.style.registerId,
            shortlist: [],
        },
        catalogDigest: catalog.digest,
        inputs: {
            document: v7Sha256(bodies.document),
            intent: v7Sha256(bodies.intent),
            assets: v7Sha256(bodies.assets),
        },
        outputs: {
            compiled: v7Sha256(bodies.compiled),
            html: v7Sha256(input.rendered.html),
            artistry: v7Sha256(artistryBody),
            ...(captureIndexBody ? { captures: v7Sha256(captureIndexBody) } : {}),
        },
        ...(input.authoring ? { authoring: input.authoring } : {}),
    };
    const provenanceBody = canonicalV7Json(provenance);
    const objectBodies = {
        document: { file: CORE_ARTIFACT_FILES.document, body: bodies.document, contentType: JSON_CONTENT_TYPE },
        intent: { file: CORE_ARTIFACT_FILES.intent, body: bodies.intent, contentType: JSON_CONTENT_TYPE },
        compiled: { file: CORE_ARTIFACT_FILES.compiled, body: bodies.compiled, contentType: JSON_CONTENT_TYPE },
        catalog: { file: CORE_ARTIFACT_FILES.catalog, body: bodies.catalog, contentType: JSON_CONTENT_TYPE },
        assets: { file: CORE_ARTIFACT_FILES.assets, body: bodies.assets, contentType: JSON_CONTENT_TYPE },
        provenance: { file: CORE_ARTIFACT_FILES.provenance, body: provenanceBody, contentType: JSON_CONTENT_TYPE },
        html: { file: CORE_ARTIFACT_FILES.html, body: input.rendered.html, contentType: HTML_CONTENT_TYPE },
        artistry: { file: ARTISTRY_FILE, body: artistryBody, contentType: JSON_CONTENT_TYPE },
        ...(captureIndexBody ? { captures: { file: CAPTURE_INDEX_FILE, body: captureIndexBody, contentType: JSON_CONTENT_TYPE } } : {}),
    };
    const objects = Object.fromEntries(Object.entries(objectBodies).map(([name, object]) => {
        const key = v7Artifact(tenantId, input.runId, object.file);
        return [name, objectRef(key, object.body, object.contentType)];
    }));
    const manifest = {
        schemaVersion: V7_ARTIFACT_VERSION,
        status: "complete",
        runId: input.runId,
        tenantId,
        createdAt,
        documentId: input.document.id,
        catalogDigest: catalog.digest,
        objects,
    };
    const manifestKey = v7Artifact(tenantId, input.runId, "manifest.json");
    if (await store.head(manifestKey))
        throw new Error(`Committed v7 artifact "${input.runId}" is immutable and already exists.`);
    const written = [];
    try {
        for (const [name, object] of Object.entries(objectBodies)) {
            const ref = objects[name];
            await store.put(ref.key, object.body, { contentType: object.contentType });
            written.push(ref.key);
        }
        for (const capture of captureArchive?.bodies ?? []) {
            await store.put(capture.key, capture.body, { contentType: "image/png" });
            written.push(capture.key);
        }
        await store.put(manifestKey, canonicalV7Json(manifest), { contentType: JSON_CONTENT_TYPE });
    }
    catch (error) {
        await Promise.allSettled([...written, manifestKey].map((key) => store.delete(key)));
        throw error;
    }
    return { manifest, manifestKey, compiled, provenance };
}
function isManifest(value, runId, tenantId) {
    if (!value || typeof value !== "object")
        return false;
    const manifest = value;
    return (manifest.schemaVersion === 1 || manifest.schemaVersion === 2 || manifest.schemaVersion === 3 || manifest.schemaVersion === 4) &&
        manifest.status === "complete" && manifest.runId === runId &&
        manifest.tenantId === tenantId && !!manifest.objects && typeof manifest.objects === "object";
}
function isCaptureIndex(value) {
    if (!value || typeof value !== "object")
        return false;
    const index = value;
    if (index.schemaVersion !== 1 || !Array.isArray(index.entries) || index.entries.length < 1 || index.entries.length > 512)
        return false;
    return index.entries.every((entry) => {
        if (!entry || typeof entry !== "object")
            return false;
        const item = entry;
        return RUN_ID.test(item.candidateId) && RUN_ID.test(item.archetypeId) &&
            ["narrow", "medium", "wide"].includes(item.viewport) &&
            ["viewport", "full-page", "evidence-node"].includes(item.kind) &&
            (item.kind === "evidence-node" ? typeof item.nodeId === "string" && RUN_ID.test(item.nodeId) : item.nodeId === undefined) &&
            Number.isInteger(item.width) && item.width > 0 && item.width <= 20_000 &&
            Number.isInteger(item.height) && item.height > 0 && item.height <= 20_000 &&
            !!item.object && item.object.contentType === "image/png" && SHA256_DIGEST.test(item.object.digest) &&
            Number.isInteger(item.object.bytes) && item.object.bytes >= 100 && item.object.bytes <= 8_000_000;
    });
}
function expectedCaptureEntryKey(tenantId, runId, entry) {
    const suffix = entry.kind === "evidence-node" ? `node-${entry.nodeId}.png` : `${entry.kind}.png`;
    return v7Artifact(tenantId, runId, `captures/${entry.candidateId}/${entry.viewport}/${suffix}`);
}
/** Load only committed bundles and verify every byte against the manifest before parsing it. */
export async function loadV7Artifact(runId, options = {}) {
    assertRunId(runId);
    const store = options.store ?? getObjectStore();
    const tenantId = options.tenantId ?? currentTenant();
    const manifestText = await store.getText(v7Artifact(tenantId, runId, "manifest.json"));
    if (manifestText === null)
        return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", `No committed manifest exists for v7 run "${runId}".`)] };
    let parsedManifest;
    try {
        parsedManifest = JSON.parse(manifestText);
    }
    catch {
        return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `The v7 manifest for "${runId}" is not valid JSON.`)] };
    }
    if (!isManifest(parsedManifest, runId, tenantId)) {
        return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `The v7 manifest for "${runId}" has an invalid shape or ownership.`)] };
    }
    const manifest = parsedManifest;
    const texts = {};
    for (const [name, file] of Object.entries(CORE_ARTIFACT_FILES)) {
        const ref = manifest.objects[name];
        if (!ref || typeof ref.key !== "string" || typeof ref.digest !== "string") {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `Manifest object "${name}" is invalid.`)] };
        }
        if (ref.key !== v7Artifact(tenantId, runId, file)) {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `Manifest object "${name}" points outside its immutable run path.`)] };
        }
        const body = await store.getText(ref.key);
        if (body === null)
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", `Artifact object "${name}" is missing.`)] };
        if (v7Sha256(body) !== ref.digest)
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_DIGEST_MISMATCH", `Artifact object "${name}" failed its digest check.`)] };
        texts[name] = body;
    }
    if (manifest.schemaVersion !== 1) {
        const ref = manifest.objects.artistry;
        if (!ref || ref.key !== v7Artifact(tenantId, runId, ARTISTRY_FILE)) {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Manifest object \"artistry\" is invalid.")] };
        }
        const body = await store.getText(ref.key);
        if (body === null)
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", "Artifact object \"artistry\" is missing.")] };
        if (v7Sha256(body) !== ref.digest)
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_DIGEST_MISMATCH", "Artifact object \"artistry\" failed its digest check.")] };
        texts.artistry = body;
    }
    if (manifest.schemaVersion >= 3 && manifest.objects.captures) {
        const ref = manifest.objects.captures;
        if (ref.key !== v7Artifact(tenantId, runId, CAPTURE_INDEX_FILE)) {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Manifest visual-capture index points outside its immutable run path.")] };
        }
        const body = await store.getText(ref.key);
        if (body === null)
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", "Visual-capture index is missing.")] };
        if (v7Sha256(body) !== ref.digest)
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_DIGEST_MISMATCH", "Visual-capture index failed its digest check.")] };
        texts.captures = body;
    }
    try {
        const rawDocument = JSON.parse(texts.document);
        const intent = JSON.parse(texts.intent);
        const checkedDocument = migratePageDocument(rawDocument);
        const checkedIntent = validateIntentPlan(intent);
        if (!checkedDocument.ok || !checkedDocument.value || !checkedIntent.ok) {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted v7 inputs no longer satisfy their runtime schemas.")] };
        }
        const document = checkedDocument.value;
        const storedCompiled = JSON.parse(texts.compiled);
        const catalog = JSON.parse(texts.catalog);
        const assets = JSON.parse(texts.assets);
        const provenance = JSON.parse(texts.provenance);
        let artistry = texts.artistry ? JSON.parse(texts.artistry) : null;
        const captureIndex = texts.captures ? JSON.parse(texts.captures) : null;
        if (captureIndex && !isCaptureIndex(captureIndex)) {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted visual-capture index is invalid.")] };
        }
        if (captureIndex) {
            const keys = new Set();
            for (const entry of captureIndex.entries) {
                if (entry.object.key !== expectedCaptureEntryKey(tenantId, runId, entry) || keys.has(entry.object.key)) {
                    return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Visual-capture entry has an invalid or duplicate path.")] };
                }
                keys.add(entry.object.key);
                const bytes = await store.get(entry.object.key);
                if (!bytes)
                    return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", `Visual capture ${entry.object.key} is missing.`)] };
                if (bytes.byteLength !== entry.object.bytes || v7Sha256(bytes) !== entry.object.digest) {
                    return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_DIGEST_MISMATCH", `Visual capture ${entry.object.key} failed its digest check.`)] };
                }
            }
        }
        if (artistry?.rendered && !isV7RenderedDistinctivenessReport(artistry.rendered)) {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted rendered distinctiveness evidence is invalid.")] };
        }
        if (artistry?.repairs && (artistry.repairs.some((record) => !isV7ArtistryRepairRecord(record)) ||
            artistry.repairs.some((record, index) => record.iteration !== index + 1) ||
            artistry.repairs.some((record, index) => index > 0 && record.beforeDocumentDigest !== artistry.repairs[index - 1].afterDocumentDigest))) {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted artistry repair provenance is invalid.")] };
        }
        const crossReferencesValid = manifest.documentId === document.id && intent.pageKind === document.kind &&
            storedCompiled.documentId === document.id && storedCompiled.catalog.digest === catalog.digest &&
            manifest.catalogDigest === catalog.digest && provenance.runId === runId &&
            provenance.documentId === document.id && provenance.catalogDigest === catalog.digest &&
            (manifest.schemaVersion < 4 || (JSON.stringify(provenance.style) === JSON.stringify(document.style) &&
                provenance.registerProfileDigest === resolvedRegisterProfileDigest(document, catalog.digest) &&
                provenance.selectionEvidence?.committedRegisterId === document.style.registerId &&
                provenance.selectionEvidence.source === document.style.selectionSource)) &&
            provenance.inputs.document === manifest.objects.document.digest &&
            provenance.inputs.intent === manifest.objects.intent.digest &&
            provenance.inputs.assets === manifest.objects.assets.digest &&
            provenance.outputs.compiled === manifest.objects.compiled.digest &&
            provenance.outputs.html === manifest.objects.html.digest &&
            (!provenance.authoring?.evidence || isV7AuthorshipEvidence(provenance.authoring.evidence, document)) &&
            (manifest.schemaVersion === 1 || (provenance.outputs.artistry === manifest.objects.artistry?.digest &&
                artistry?.schemaVersion === 1 &&
                artistry.static.compositionFingerprint === storedCompiled.distinctiveness?.compositionFingerprint &&
                artistryDecisionMatches(artistry.decision, artistry.rendered, document.identity.archetypeId) &&
                (!artistry.repairs?.length || artistry.repairs.at(-1).afterDocumentDigest === v7ArtistryDocumentDigest(document)) &&
                (manifest.schemaVersion < 3 || (provenance.outputs.captures === manifest.objects.captures?.digest &&
                    (artistry.rendered?.schemaVersion !== 3 || captureIndex !== null)))));
        if (!crossReferencesValid) {
            return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted v7 artifact cross-references are inconsistent.")] };
        }
        let compiled = storedCompiled;
        if (!storedCompiled.distinctiveness || !storedCompiled.artistry) {
            const recompiled = compilePageDocument(document);
            if (!recompiled.ok || !recompiled.page || recompiled.page.catalog.digest !== catalog.digest) {
                return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Legacy v7 artistry migration cannot reproduce the stored catalog.")] };
            }
            compiled = recompiled.page;
        }
        artistry ??= { schemaVersion: 1, static: compiled.distinctiveness, rendered: null };
        const assetDiagnostics = validateRenderableAssets(compiled, assets);
        if (assetDiagnostics.length > 0)
            return { ok: false, diagnostics: assetDiagnostics };
        return {
            ok: true,
            diagnostics: [],
            artifact: {
                manifest,
                document,
                intent,
                compiled,
                catalog,
                assets,
                provenance,
                html: texts.html,
                artistry,
                captures: captureIndex,
            },
        };
    }
    catch {
        return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `A JSON object in v7 run "${runId}" is invalid.`)] };
    }
}
/**
 * Explicit erasure boundary for user-requested design deletion. Normal generation/refinement code has
 * no delete path; this removes every object below one verified tenant/run prefix and nothing else.
 */
export async function purgeV7ArtifactRun(runId, options = {}) {
    assertRunId(runId);
    const store = options.store ?? getObjectStore();
    const tenantId = options.tenantId ?? currentTenant();
    const prefix = v7ArtifactPrefix(tenantId, runId);
    const keys = await store.list(prefix);
    if (keys.some((key) => !key.startsWith(prefix)))
        throw new Error("Object store returned a key outside the requested v7 run prefix.");
    await Promise.all(keys.map((key) => store.delete(key)));
    return keys.length;
}
//# sourceMappingURL=artifacts.js.map