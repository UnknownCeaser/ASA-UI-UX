import { createHash } from "node:crypto";
import { getObjectStore, type ObjectStore } from "../../storage/index.js";
import { v7Artifact, v7ArtifactPrefix } from "../../storage/keys.js";
import { currentTenant } from "../../tenancy/context.js";
import {
  COMPILER_VERSION,
  RENDERER_PREACT_VERSION,
  V7_ARTIFACT_VERSION,
  type CatalogLockfile,
  type CompiledPage,
  type Diagnostic,
  type PageDocument,
} from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import type { IntentPlan } from "./intent.js";
import { validateIntentPlan } from "./intent.js";
import type { RenderableV7Asset, RenderedV7Page } from "./renderer-preact.js";
import { validateRenderableAssets } from "./renderer-preact.js";
import { validatePageDocument } from "./validate.js";
import { migratePageDocument } from "./migrate.js";
import { getArchetypeRegister } from "./profiles.js";
import type { LayoutStructure } from "../design-system/types.js";
import {
  isV7RenderedDistinctivenessReport,
  type V7CapturedCandidate,
  type V7RenderedDistinctivenessReport,
  type V7VisualViewportId,
} from "./visual-evidence.js";
import {
  isV7ArtistryRepairRecord,
  v7ArtistryDocumentDigest,
  type V7ArtistryRepairRecord,
} from "./artistry-repair.js";
import { isV7AuthorshipEvidence, type V7AuthorshipEvidence } from "./authorship.js";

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
} as const;
const ARTISTRY_FILE = "artistry.json";
const CAPTURE_INDEX_FILE = "visual-captures.json";

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, child]) => child !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
    .join(",")}}`;
}

export function canonicalV7Json(value: unknown): string {
  return `${canonical(value)}\n`;
}

export function v7Sha256(value: string | Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function resolvedRegisterProfileDigest(document: PageDocument, catalogDigest: string): string {
  const register = getArchetypeRegister(document.identity.archetypeId, document.style.registerId);
  if (!register) throw new Error(`Cannot bind artifact provenance to unknown register ${document.style.registerId}.`);
  return v7Sha256(canonicalV7Json({
    archetypeId: document.identity.archetypeId,
    register,
    catalogDigest,
  }));
}

export interface V7ArtifactObjectRef {
  key: string;
  digest: string;
  bytes: number;
  contentType: string;
}

export interface V7ArtifactProvenance {
  schemaVersion: 1 | 2 | 3 | 4;
  runId: string;
  createdAt: string;
  source: {
    mode: "shadow" | "direct";
    legacyDesignId?: string;
    /** Immutable lineage for document-native refinements. */
    parentRunId?: string;
    refinementTurnDigest?: string;
    targetNodeId?: string;
  };
  engine: {
    compilerVersion: 1;
    renderer: "preact-ssr";
    rendererVersion: 1;
  };
  documentId: string;
  identity: PageDocument["identity"];
  style?: PageDocument["style"];
  registerProfileDigest?: string;
  selectionEvidence?: {
    source: PageDocument["style"]["selectionSource"];
    fallbackRegisterId?: string;
    committedRegisterId: string;
    shortlist: readonly { registerId: string; score: number; reasons: readonly string[] }[];
  };
  catalogDigest: string;
  inputs: {
    document: string;
    intent: string;
    assets: string;
  };
  outputs: {
    compiled: string;
    html: string;
    artistry?: string;
    captures?: string;
  };
  authoring?: {
    summary: string;
    toolCalls: Array<{ name: string; args: unknown }>;
    /** Cryptographically binds the pre-agent baseline, accepted mutations, and final document. */
    evidence?: V7AuthorshipEvidence;
  };
}

export interface V7ArtifactManifest {
  schemaVersion: 1 | 2 | 3 | 4;
  status: "complete";
  runId: string;
  tenantId: string;
  createdAt: string;
  documentId: string;
  catalogDigest: string;
  objects: {
    document: V7ArtifactObjectRef;
    intent: V7ArtifactObjectRef;
    compiled: V7ArtifactObjectRef;
    catalog: V7ArtifactObjectRef;
    assets: V7ArtifactObjectRef;
    provenance: V7ArtifactObjectRef;
    html: V7ArtifactObjectRef;
    artistry?: V7ArtifactObjectRef;
    captures?: V7ArtifactObjectRef;
  };
}

export interface V7ArtifactCaptureEntry {
  candidateId: string;
  archetypeId: string;
  viewport: V7VisualViewportId;
  kind: "viewport" | "full-page" | "evidence-node";
  nodeId?: string;
  width: number;
  height: number;
  object: V7ArtifactObjectRef;
}

export interface V7ArtifactCaptureIndex {
  schemaVersion: 1;
  entries: readonly V7ArtifactCaptureEntry[];
}

export interface V7ArtifactArtistry {
  schemaVersion: 1;
  decision?: "unassessed" | "accepted" | "rejected";
  static: CompiledPage["distinctiveness"];
  rendered: V7RenderedDistinctivenessReport | null;
  repairs?: readonly V7ArtistryRepairRecord[];
}

function artistryDecisionMatches(
  decision: V7ArtifactArtistry["decision"],
  rendered: V7RenderedDistinctivenessReport | null | undefined,
  archetypeId: string,
): boolean {
  if (decision === undefined || decision === "unassessed") return true;
  if (decision !== "accepted" && decision !== "rejected") return false;
  const candidates = rendered?.candidates.filter((candidate) => candidate.archetypeId === archetypeId) ?? [];
  return candidates.length === 1 && (decision === "accepted"
    ? candidates[0]!.status === "accepted"
    : candidates[0]!.status !== "accepted");
}

export interface PersistV7ArtifactInput {
  runId: string;
  document: PageDocument;
  intent: IntentPlan;
  rendered: RenderedV7Page;
  assets?: readonly RenderableV7Asset[];
  source?: V7ArtifactProvenance["source"];
  authoring?: V7ArtifactProvenance["authoring"];
  visualDistinctiveness?: V7RenderedDistinctivenessReport;
  visualCaptures?: readonly V7CapturedCandidate[];
  artistryRepairs?: readonly V7ArtistryRepairRecord[];
  artistryDecision?: "unassessed" | "accepted" | "rejected";
  layoutStructure?: LayoutStructure;
  selectionEvidence?: V7ArtifactProvenance["selectionEvidence"];
}

export interface PersistV7ArtifactOptions {
  store?: ObjectStore;
  tenantId?: string;
  now?: () => Date;
}

export interface PersistedV7Artifact {
  manifest: V7ArtifactManifest;
  manifestKey: string;
  compiled: CompiledPage;
  provenance: V7ArtifactProvenance;
}

function artifactDiagnostic(code: Diagnostic["code"], message: string): Diagnostic {
  return { code, severity: "error", owner: "persistence", message };
}

function assertRunId(runId: string): void {
  if (!RUN_ID.test(runId)) throw new Error(`Invalid v7 artifact run id: ${JSON.stringify(runId)}`);
}

function objectRef(key: string, body: string | Buffer, contentType: string): V7ArtifactObjectRef {
  return { key, digest: v7Sha256(body), bytes: Buffer.byteLength(body), contentType };
}

interface CaptureArchiveBuild {
  index: V7ArtifactCaptureIndex;
  bodies: readonly { key: string; body: Buffer; ref: V7ArtifactObjectRef }[];
}

function buildCaptureArchive(
  report: V7RenderedDistinctivenessReport,
  captures: readonly V7CapturedCandidate[],
  tenantId: string,
  runId: string,
): CaptureArchiveBuild {
  if (report.schemaVersion !== 3) throw new Error("Immutable capture archives require rendered evidence schema v3.");
  const bodies: Array<{ key: string; body: Buffer; ref: V7ArtifactObjectRef }> = [];
  const entries: V7ArtifactCaptureEntry[] = [];
  const add = (
    candidateId: string,
    archetypeId: string,
    viewport: V7VisualViewportId,
    kind: V7ArtifactCaptureEntry["kind"],
    png: Buffer,
    expected: { digest: string; bytes: number; width: number; height: number },
    nodeId?: string,
  ): void => {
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
    if (!RUN_ID.test(candidate.candidateId)) throw new Error(`Unsafe visual candidate id ${candidate.candidateId}.`);
    const captured = captures.find((item) => item.candidateId === candidate.candidateId && item.archetypeId === candidate.archetypeId);
    if (!captured) throw new Error(`Missing immutable capture bytes for ${candidate.candidateId}.`);
    for (const evidence of candidate.captures) {
      const raw = captured.captures.find((item) => item.viewport.id === evidence.viewport);
      if (!raw || !raw.fullPagePng || !raw.evidenceNodes || !evidence.fullPage || !evidence.evidenceNodes) {
        throw new Error(`Incomplete immutable capture bytes for ${candidate.candidateId}/${evidence.viewport}.`);
      }
      add(candidate.candidateId, candidate.archetypeId, evidence.viewport, "viewport", raw.png, evidence);
      add(candidate.candidateId, candidate.archetypeId, evidence.viewport, "full-page", raw.fullPagePng, evidence.fullPage);
      for (const node of evidence.evidenceNodes) {
        if (!RUN_ID.test(node.nodeId)) throw new Error(`Unsafe visual evidence node id ${node.nodeId}.`);
        const rawNode = raw.evidenceNodes.find((item) => item.nodeId === node.nodeId);
        if (!rawNode) throw new Error(`Missing immutable evidence crop ${node.nodeId}.`);
        add(candidate.candidateId, candidate.archetypeId, evidence.viewport, "evidence-node", rawNode.png, node, node.nodeId);
      }
    }
  }
  if (new Set(bodies.map((item) => item.key)).size !== bodies.length) throw new Error("Visual capture archive contains duplicate paths.");
  return { index: { schemaVersion: 1, entries }, bodies };
}

/**
 * Persist a reproducible v7 bundle. Data objects are written first and `manifest.json` last; readers
 * therefore never treat a partially-written run as complete. Failed writes are cleaned up best-effort.
 */
export async function persistV7Artifact(
  input: PersistV7ArtifactInput,
  options: PersistV7ArtifactOptions = {},
): Promise<PersistedV7Artifact> {
  assertRunId(input.runId);
  const checkedDocument = validatePageDocument(input.document);
  if (!checkedDocument.ok) throw new Error(`Invalid v7 PageDocument: ${checkedDocument.diagnostics.map((item) => item.message).join("; ")}`);
  const checkedIntent = validateIntentPlan(input.intent);
  if (!checkedIntent.ok) throw new Error(`Invalid v7 IntentPlan: ${checkedIntent.diagnostics.map((item) => item.message).join("; ")}`);
  if (input.intent.pageKind !== input.document.kind) throw new Error("IntentPlan page kind does not match PageDocument kind.");
  if (input.visualDistinctiveness && !isV7RenderedDistinctivenessReport(input.visualDistinctiveness)) {
    throw new Error("Invalid v7 rendered distinctiveness report.");
  }
  const repairRecords = [...(input.artistryRepairs ?? [])];
  if (repairRecords.some((record) => !isV7ArtistryRepairRecord(record)) ||
      repairRecords.some((record, index) => record.iteration !== index + 1) ||
      repairRecords.some((record, index) => index > 0 && record.beforeDocumentDigest !== repairRecords[index - 1]!.afterDocumentDigest) ||
      (repairRecords.length > 0 && repairRecords.at(-1)!.afterDocumentDigest !== v7ArtistryDocumentDigest(input.document))) {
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
  const artistry: V7ArtifactArtistry = {
    schemaVersion: 1,
    decision: artistryDecision,
    static: compiled.distinctiveness,
    rendered: input.visualDistinctiveness ?? null,
    repairs: repairRecords,
  };
  const artistryBody = canonicalV7Json(artistry);
  const captureIndexBody = captureArchive ? canonicalV7Json(captureArchive.index) : undefined;
  const provenance: V7ArtifactProvenance = {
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
  } as const;
  const objects = Object.fromEntries(Object.entries(objectBodies).map(([name, object]) => {
    const key = v7Artifact(tenantId, input.runId, object.file);
    return [name, objectRef(key, object.body, object.contentType)];
  })) as unknown as V7ArtifactManifest["objects"];
  const manifest: V7ArtifactManifest = {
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
  if (await store.head(manifestKey)) throw new Error(`Committed v7 artifact "${input.runId}" is immutable and already exists.`);
  const written: string[] = [];
  try {
    for (const [name, object] of Object.entries(objectBodies)) {
      const ref = objects[name as keyof typeof objects]!;
      await store.put(ref.key, object.body, { contentType: object.contentType });
      written.push(ref.key);
    }
    for (const capture of captureArchive?.bodies ?? []) {
      await store.put(capture.key, capture.body, { contentType: "image/png" });
      written.push(capture.key);
    }
    await store.put(manifestKey, canonicalV7Json(manifest), { contentType: JSON_CONTENT_TYPE });
  } catch (error) {
    await Promise.allSettled([...written, manifestKey].map((key) => store.delete(key)));
    throw error;
  }
  return { manifest, manifestKey, compiled, provenance };
}

export interface LoadedV7Artifact {
  manifest: V7ArtifactManifest;
  document: PageDocument;
  intent: IntentPlan;
  compiled: CompiledPage;
  catalog: CatalogLockfile;
  assets: RenderableV7Asset[];
  provenance: V7ArtifactProvenance;
  html: string;
  artistry: V7ArtifactArtistry;
  captures: V7ArtifactCaptureIndex | null;
}

export type LoadV7ArtifactResult =
  | { ok: true; artifact: LoadedV7Artifact; diagnostics: [] }
  | { ok: false; diagnostics: Diagnostic[] };

function isManifest(value: unknown, runId: string, tenantId: string): value is V7ArtifactManifest {
  if (!value || typeof value !== "object") return false;
  const manifest = value as Partial<V7ArtifactManifest>;
  return (manifest.schemaVersion === 1 || manifest.schemaVersion === 2 || manifest.schemaVersion === 3 || manifest.schemaVersion === 4) &&
    manifest.status === "complete" && manifest.runId === runId &&
    manifest.tenantId === tenantId && !!manifest.objects && typeof manifest.objects === "object";
}

function isCaptureIndex(value: unknown): value is V7ArtifactCaptureIndex {
  if (!value || typeof value !== "object") return false;
  const index = value as Partial<V7ArtifactCaptureIndex>;
  if (index.schemaVersion !== 1 || !Array.isArray(index.entries) || index.entries.length < 1 || index.entries.length > 512) return false;
  return index.entries.every((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const item = entry as V7ArtifactCaptureEntry;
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

function expectedCaptureEntryKey(tenantId: string, runId: string, entry: V7ArtifactCaptureEntry): string {
  const suffix = entry.kind === "evidence-node" ? `node-${entry.nodeId}.png` : `${entry.kind}.png`;
  return v7Artifact(tenantId, runId, `captures/${entry.candidateId}/${entry.viewport}/${suffix}`);
}

/** Load only committed bundles and verify every byte against the manifest before parsing it. */
export async function loadV7Artifact(
  runId: string,
  options: Pick<PersistV7ArtifactOptions, "store" | "tenantId"> = {},
): Promise<LoadV7ArtifactResult> {
  assertRunId(runId);
  const store = options.store ?? getObjectStore();
  const tenantId = options.tenantId ?? currentTenant();
  const manifestText = await store.getText(v7Artifact(tenantId, runId, "manifest.json"));
  if (manifestText === null) return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", `No committed manifest exists for v7 run "${runId}".`)] };
  let parsedManifest: unknown;
  try {
    parsedManifest = JSON.parse(manifestText);
  } catch {
    return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `The v7 manifest for "${runId}" is not valid JSON.`)] };
  }
  if (!isManifest(parsedManifest, runId, tenantId)) {
    return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `The v7 manifest for "${runId}" has an invalid shape or ownership.`)] };
  }
  const manifest = parsedManifest;
  const texts: Record<string, string> = {};
  for (const [name, file] of Object.entries(CORE_ARTIFACT_FILES)) {
    const ref = manifest.objects[name as keyof typeof manifest.objects];
    if (!ref || typeof ref.key !== "string" || typeof ref.digest !== "string") {
      return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `Manifest object "${name}" is invalid.`)] };
    }
    if (ref.key !== v7Artifact(tenantId, runId, file)) {
      return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `Manifest object "${name}" points outside its immutable run path.`)] };
    }
    const body = await store.getText(ref.key);
    if (body === null) return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", `Artifact object "${name}" is missing.`)] };
    if (v7Sha256(body) !== ref.digest) return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_DIGEST_MISMATCH", `Artifact object "${name}" failed its digest check.`)] };
    texts[name] = body;
  }
  if (manifest.schemaVersion !== 1) {
    const ref = manifest.objects.artistry;
    if (!ref || ref.key !== v7Artifact(tenantId, runId, ARTISTRY_FILE)) {
      return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Manifest object \"artistry\" is invalid.")] };
    }
    const body = await store.getText(ref.key);
    if (body === null) return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", "Artifact object \"artistry\" is missing.")] };
    if (v7Sha256(body) !== ref.digest) return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_DIGEST_MISMATCH", "Artifact object \"artistry\" failed its digest check.")] };
    texts.artistry = body;
  }
  if (manifest.schemaVersion >= 3 && manifest.objects.captures) {
    const ref = manifest.objects.captures;
    if (ref.key !== v7Artifact(tenantId, runId, CAPTURE_INDEX_FILE)) {
      return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Manifest visual-capture index points outside its immutable run path.")] };
    }
    const body = await store.getText(ref.key);
    if (body === null) return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", "Visual-capture index is missing.")] };
    if (v7Sha256(body) !== ref.digest) return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_DIGEST_MISMATCH", "Visual-capture index failed its digest check.")] };
    texts.captures = body;
  }
  try {
    const rawDocument = JSON.parse(texts.document!) as PageDocument;
    const intent = JSON.parse(texts.intent!) as IntentPlan;
    const checkedDocument = migratePageDocument(rawDocument);
    const checkedIntent = validateIntentPlan(intent);
    if (!checkedDocument.ok || !checkedDocument.value || !checkedIntent.ok) {
      return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted v7 inputs no longer satisfy their runtime schemas.")] };
    }
    const document = checkedDocument.value;
    const storedCompiled = JSON.parse(texts.compiled!) as CompiledPage;
    const catalog = JSON.parse(texts.catalog!) as CatalogLockfile;
    const assets = JSON.parse(texts.assets!) as RenderableV7Asset[];
    const provenance = JSON.parse(texts.provenance!) as V7ArtifactProvenance;
    let artistry = texts.artistry ? JSON.parse(texts.artistry) as V7ArtifactArtistry : null;
    const captureIndex = texts.captures ? JSON.parse(texts.captures) as V7ArtifactCaptureIndex : null;
    if (captureIndex && !isCaptureIndex(captureIndex)) {
      return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted visual-capture index is invalid.")] };
    }
    if (captureIndex) {
      const keys = new Set<string>();
      for (const entry of captureIndex.entries) {
        if (entry.object.key !== expectedCaptureEntryKey(tenantId, runId, entry) || keys.has(entry.object.key)) {
          return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Visual-capture entry has an invalid or duplicate path.")] };
        }
        keys.add(entry.object.key);
        const bytes = await store.get(entry.object.key);
        if (!bytes) return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INCOMPLETE", `Visual capture ${entry.object.key} is missing.`)] };
        if (bytes.byteLength !== entry.object.bytes || v7Sha256(bytes) !== entry.object.digest) {
          return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_DIGEST_MISMATCH", `Visual capture ${entry.object.key} failed its digest check.`)] };
        }
      }
    }
    if (artistry?.rendered && !isV7RenderedDistinctivenessReport(artistry.rendered)) {
      return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted rendered distinctiveness evidence is invalid.")] };
    }
    if (artistry?.repairs && (
      artistry.repairs.some((record) => !isV7ArtistryRepairRecord(record)) ||
      artistry.repairs.some((record, index) => record.iteration !== index + 1) ||
      artistry.repairs.some((record, index) => index > 0 && record.beforeDocumentDigest !== artistry!.repairs![index - 1]!.afterDocumentDigest)
    )) {
      return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", "Persisted artistry repair provenance is invalid.")] };
    }
    const crossReferencesValid = manifest.documentId === document.id && intent.pageKind === document.kind &&
      storedCompiled.documentId === document.id && storedCompiled.catalog.digest === catalog.digest &&
      manifest.catalogDigest === catalog.digest && provenance.runId === runId &&
      provenance.documentId === document.id && provenance.catalogDigest === catalog.digest &&
      (manifest.schemaVersion < 4 || (
        JSON.stringify(provenance.style) === JSON.stringify(document.style) &&
        provenance.registerProfileDigest === resolvedRegisterProfileDigest(document, catalog.digest) &&
        provenance.selectionEvidence?.committedRegisterId === document.style.registerId &&
        provenance.selectionEvidence.source === document.style.selectionSource
      )) &&
      provenance.inputs.document === manifest.objects.document.digest &&
      provenance.inputs.intent === manifest.objects.intent.digest &&
      provenance.inputs.assets === manifest.objects.assets.digest &&
      provenance.outputs.compiled === manifest.objects.compiled.digest &&
      provenance.outputs.html === manifest.objects.html.digest &&
      (!provenance.authoring?.evidence || isV7AuthorshipEvidence(provenance.authoring.evidence, document)) &&
      (manifest.schemaVersion === 1 || (
        provenance.outputs.artistry === manifest.objects.artistry?.digest &&
        artistry?.schemaVersion === 1 &&
        artistry.static.compositionFingerprint === storedCompiled.distinctiveness?.compositionFingerprint &&
        artistryDecisionMatches(artistry.decision, artistry.rendered, document.identity.archetypeId) &&
        (!artistry.repairs?.length || artistry.repairs.at(-1)!.afterDocumentDigest === v7ArtistryDocumentDigest(document)) &&
        (manifest.schemaVersion < 3 || (
          provenance.outputs.captures === manifest.objects.captures?.digest &&
          (artistry.rendered?.schemaVersion !== 3 || captureIndex !== null)
        ))
      ));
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
    if (assetDiagnostics.length > 0) return { ok: false, diagnostics: assetDiagnostics };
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
        html: texts.html!,
        artistry,
        captures: captureIndex,
      },
    };
  } catch {
    return { ok: false, diagnostics: [artifactDiagnostic("V7_ARTIFACT_INVALID", `A JSON object in v7 run "${runId}" is invalid.`)] };
  }
}

/**
 * Explicit erasure boundary for user-requested design deletion. Normal generation/refinement code has
 * no delete path; this removes every object below one verified tenant/run prefix and nothing else.
 */
export async function purgeV7ArtifactRun(
  runId: string,
  options: Pick<PersistV7ArtifactOptions, "store" | "tenantId"> = {},
): Promise<number> {
  assertRunId(runId);
  const store = options.store ?? getObjectStore();
  const tenantId = options.tenantId ?? currentTenant();
  const prefix = v7ArtifactPrefix(tenantId, runId);
  const keys = await store.list(prefix);
  if (keys.some((key) => !key.startsWith(prefix))) throw new Error("Object store returned a key outside the requested v7 run prefix.");
  await Promise.all(keys.map((key) => store.delete(key)));
  return keys.length;
}
