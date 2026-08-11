import { createHash, randomUUID } from "node:crypto";
import type { AuthContext } from "../../auth/types.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/resolve.js";
import type { AssetRecord, WorkbenchSystem } from "../workbench/types.js";
import type { DesignSystem } from "../design-system/types.js";
import type { WorkbenchRevisionStore } from "../workbench/revisions.js";
import { WorkbenchRevisionConflict, workbenchDocumentDigest, workbenchRenderedDigest } from "../workbench/revisions.js";
import { AuthoringSession } from "../v7/authoring-session.js";
import type { AuthoringOperation } from "../v7/authoring-operations.js";
import { compilePageDocument } from "../v7/compiler.js";
import type { Diagnostic, PageDocument } from "../v7/contracts.js";
import { createFallbackIntentPlan } from "../v7/intent.js";
import { renderPageDocument } from "../v7/render-page-document.js";
import type { RenderableV7Asset } from "../v7/renderer-preact.js";
import { createPageSeedDocument } from "../v7/seed.js";
import { retrieveCatalogForIntent } from "../v7/retrieval.js";
import { getArchetypeProfile } from "../v7/profiles.js";
import { V7PreviewCancelledError, type V7NodeInspection, type V7PreviewEngine, type V7PreviewResult } from "../v7/preview-service.js";
import type { V7VisualViewportId } from "../v7/visual-evidence.js";
import { applyAssetEdit, type AssetRevisionStore, type V7AssetEditOperation } from "../workbench/asset-revisions.js";
import type { AssetArtifactStore, V7AssetRenderedArtifact } from "../workbench/asset-artifacts.js";
import { v7ShadowConfig, type V7RegisterMode } from "../../config.js";

export const ASA_SCOPES = ["asa:read", "asa:author", "asa:assets", "asa:publish", "asa:admin"] as const;
export type AsaScope = (typeof ASA_SCOPES)[number];

export interface AsaAuthorizationContext extends AuthContext {
  scopes: ReadonlySet<AsaScope>;
  client: { name: string; version?: string };
}

export interface AsaMcpSession {
  sessionId: string;
  tenantId: string;
  userId: string;
  client: { name: string; version?: string };
  createdAt: string;
}

export type V7QualityTier = "governed" | "expressive";
export type DraftState = "active" | "validated" | "committed" | "discarded" | "invalid";
export interface V7AuthoringDraft {
  draftId: string;
  sessionId: string;
  systemId: string;
  pageId: string;
  baseRunId: string | null;
  qualityTier: V7QualityTier;
  committedSnapshot: PageDocument;
  document: PageDocument;
  state: DraftState;
  warnings: Diagnostic[];
  operationProvenance: Array<{ sequence: number; operation: AuthoringOperation; client: string }>;
  previewCount: number;
  inspectionCount: number;
  consecutiveCaptureFailures: number;
  previewEvidence?: { digest: string; diagnostics: import("../v7/preview-service.js").V7PreviewDiagnostic[] };
}

export interface V7CandidateSet {
  candidateSetId: string;
  candidateIds: string[];
  activeCandidateId: string;
  promotedCandidateId: string | null;
  ranking: string[];
  judgements: Array<{ candidateId: string; score: number; previewDigest: string }>;
  usage: { inputTokens?: number; outputTokens?: number; costUsd?: number; priced: boolean };
}

export interface AsaWorkbenchReader {
  get(systemId: string): Promise<WorkbenchSystem | null>;
  list(limit?: number): Promise<Array<{ id: string; prompt: string; archetypeId: string; createdAt: Date }>>;
  commit?(input: { vibeId: string | null; prompt: string; archetypeId: string; ds: DesignSystem; seedHtml: string; seedTitle?: string }): Promise<WorkbenchSystem>;
}

export type AsaAssetSourceRenderer = (input: { asset: AssetRecord; source: Record<string, unknown>; operation: V7AssetEditOperation }) => Promise<{
  bytes: Buffer | string;
  mimeType: V7AssetRenderedArtifact["mimeType"];
}>;

export class AsaCommandError extends Error {
  constructor(readonly code: string, message: string, readonly details?: unknown) { super(message); }
}

function sha256(value: string): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function visibleDocumentChanges(current: PageDocument, parent?: PageDocument): string[] {
  if (!parent) return [`Initial ${current.kind} PageDocument with ${current.nodes.length} top-level sections.`];
  const changes: string[] = [];
  if (current.style.registerId !== parent.style.registerId) changes.push(`Register changed from ${parent.style.registerId} to ${current.style.registerId}.`);
  if (JSON.stringify(current.style.axes) !== JSON.stringify(parent.style.axes)) changes.push("Governed style axes changed.");
  const flatten = (document: PageDocument) => {
    const result = new Map<string, PageDocument["nodes"][number]>();
    const visit = (nodes: PageDocument["nodes"]): void => { for (const node of nodes) { result.set(node.id, node); for (const children of Object.values(node.slots ?? {})) visit(children); } };
    visit(document.nodes); return result;
  };
  const before = flatten(parent); const after = flatten(current);
  for (const [id, node] of after) {
    const prior = before.get(id);
    if (!prior) changes.push(`Added ${node.component} node ${id}.`);
    else if (JSON.stringify(node) !== JSON.stringify(prior)) changes.push(`Updated ${node.component} node ${id}.`);
  }
  for (const [id, node] of before) if (!after.has(id)) changes.push(`Removed ${node.component} node ${id}.`);
  if (JSON.stringify(current.nodes.map((node) => node.id)) !== JSON.stringify(parent.nodes.map((node) => node.id))) changes.push("Top-level section order changed.");
  return changes.slice(0, 20).concat(changes.length > 20 ? [`${changes.length - 20} additional node changes.`] : []);
}

function compositionSignature(document: PageDocument): string[] {
  const signature: string[] = [`stage:${JSON.stringify(document.stage ?? null)}`];
  const visit = (nodes: PageDocument["nodes"], parent: string): void => {
    nodes.forEach((node, index) => {
      signature.push(JSON.stringify({ parent, index, component: node.component, variant: node.variant ?? null,
        placement: node.placement ?? "flow", composition: node.composition ?? null, marks: node.marks ?? null,
        slots: Object.keys(node.slots ?? {}).sort() }));
      for (const [slot, children] of Object.entries(node.slots ?? {}).sort(([left], [right]) => left.localeCompare(right))) {
        visit(children, `${parent}/${index}:${slot}`);
      }
    });
  };
  visit(document.nodes, "root");
  return signature;
}

function scopesFromClaims(claims: Record<string, unknown> | undefined): ReadonlySet<AsaScope> {
  const raw = claims?.scope ?? claims?.scp;
  const values = typeof raw === "string" ? raw.split(/\s+/) : Array.isArray(raw) ? raw : [];
  return new Set(values.filter((scope): scope is AsaScope => ASA_SCOPES.includes(scope as AsaScope)));
}

export function authorizationContext(auth: AuthContext, client = { name: "unknown" }): AsaAuthorizationContext {
  return { ...auth, scopes: scopesFromClaims(auth.claims), client };
}

export function localAuthorizationContext(client = { name: "stdio" }): AsaAuthorizationContext {
  return { tenantId: "default", userId: "local", scopes: new Set(ASA_SCOPES), client };
}

function requireScope(auth: AsaAuthorizationContext, scope: AsaScope): void {
  if (!auth.scopes.has(scope) && !auth.scopes.has("asa:admin")) throw new AsaCommandError("ASA_SCOPE_REQUIRED", `Scope ${scope} is required.`);
}

function publicDraft(draft: V7AuthoringDraft): V7AuthoringDraft { return structuredClone(draft); }

/**
 * Transport-neutral, server-authoritative V7 command layer. It contains no model-provider or MCP code.
 * One service instance represents one connected client session, so unfinished drafts disappear on close.
 */
export class AsaCommandService {
  readonly session: AsaMcpSession;
  #draft: V7AuthoringDraft | null = null;
  #authoring: AuthoringSession | null = null;
  #candidateSet: V7CandidateSet | null = null;
  #candidates = new Map<string, { draft: V7AuthoringDraft; authoring: AuthoringSession }>();
  #publishTokens = new Map<string, { runId: string; pageId: string; digest: string; expiresAt: number }>();
  #exclusiveDrafts = new Set<string>();
  #ownedAssets = new Map<string, ReadonlySet<number>>();
  #expressiveAuthorized: boolean;

  constructor(
    private readonly auth: AsaAuthorizationContext,
    private readonly workbench: AsaWorkbenchReader,
    private readonly revisions: WorkbenchRevisionStore,
    options: { sessionId?: string; now?: () => Date; preview?: V7PreviewEngine; assets?: AssetRevisionStore;
      assetArtifacts?: AssetArtifactStore; renderAssetSource?: AsaAssetSourceRenderer; registerMode?: V7RegisterMode;
      expressiveAuthorized?: boolean } = {},
  ) {
    const now = options.now ?? (() => new Date());
    this.session = { sessionId: options.sessionId ?? randomUUID(), tenantId: auth.tenantId, userId: auth.userId,
      client: auth.client, createdAt: now().toISOString() };
    this.previewService = options.preview;
    this.assetRevisions = options.assets;
    this.assetArtifacts = options.assetArtifacts;
    this.renderAssetSource = options.renderAssetSource;
    this.registerMode = options.registerMode ?? v7ShadowConfig().registerMode;
    this.#expressiveAuthorized = options.expressiveAuthorized ?? false;
  }

  /** Transport adapters use this only for compatibility/read-only surfaces whose pure domain helper
   * predates the command service. Business mutations retain authorization inside their command. */
  authorize(scope: AsaScope): void { requireScope(this.auth, scope); }

  private readonly previewService: V7PreviewEngine | undefined;
  private readonly assetRevisions: AssetRevisionStore | undefined;
  private readonly assetArtifacts: AssetArtifactStore | undefined;
  private readonly renderAssetSource: AsaAssetSourceRenderer | undefined;
  private readonly registerMode: V7RegisterMode;

  adoptClientIdentity(client: { name: string; version?: string }): void {
    const name = typeof client.name === "string" && client.name.length > 0 && client.name.length <= 128
      ? client.name : "unknown";
    const normalized = { name,
      ...(typeof client.version === "string" && client.version.length <= 64 ? { version: client.version } : {}) };
    this.auth.client = normalized;
    this.session.client = normalized;
  }

  /** Set only by the authenticated MCP boundary after client certification/capability negotiation. */
  setExpressiveAuthorization(authorized: boolean): void { this.#expressiveAuthorized = authorized; }

  async listSystems(limit = 100) { requireScope(this.auth, "asa:read"); return this.workbench.list(limit); }

  async createSystem(input: { prompt: string; archetypeId: string; title?: string }) {
    requireScope(this.auth, "asa:author");
    if (!this.workbench.commit) throw new AsaCommandError("ASA_WORKBENCH_READ_ONLY", "Workbench creation is not configured.");
    const archetype = getArchetype(input.archetypeId);
    if (!archetype) throw new AsaCommandError("ASA_IDENTITY_UNKNOWN", `Unknown identity ${input.archetypeId}.`);
    const intent = createFallbackIntentPlan(input.prompt);
    if (intent.pageKind !== "marketing" && intent.pageKind !== "editorial") {
      throw new AsaCommandError("ASA_PAGE_KIND_UNSUPPORTED", `V7 does not yet seed ${intent.pageKind} pages.`);
    }
    const ds = resolveDesignSystem(archetype, { id: `mcp-${randomUUID()}`, prompt: input.prompt });
    const document = createPageSeedDocument(intent, { archetypeId: archetype.id, designSystemId: ds.meta.id, version: 1 });
    const rendered = renderPageDocument(document, ds);
    if (!rendered.ok) throw new AsaCommandError("ASA_RENDER_FAILED", "Initial Workbench page could not be rendered.", rendered.diagnostics);
    return this.workbench.commit({ vibeId: null, prompt: input.prompt, archetypeId: archetype.id, ds,
      seedHtml: rendered.rendered.html, ...(input.title ? { seedTitle: input.title } : {}) });
  }

  async getSystem(systemId: string) {
    requireScope(this.auth, "asa:read");
    const system = await this.workbench.get(systemId);
    if (!system) throw new AsaCommandError("ASA_NOT_FOUND", "Workbench system not found.");
    const pages = await Promise.all(system.pages.map(async (page) => ({ ...page,
      activeV7RunId: await this.revisions.activeRun(page.id) })));
    return { ...system, pages };
  }

  async getPage(pageId: string) {
    requireScope(this.auth, "asa:read");
    for (const summary of await this.workbench.list(500)) {
      const system = await this.getSystem(summary.id);
      const page = system?.pages.find((candidate) => candidate.id === pageId);
      if (system && page) return { systemId: system.id, page, activeRunId: page.activeV7RunId, publishedRunId: await this.revisions.publishedRun(pageId) };
    }
    throw new AsaCommandError("ASA_NOT_FOUND", "Workbench page not found.");
  }

  async getRun(runId: string) {
    requireScope(this.auth, "asa:read");
    const revision = await this.revisions.get(runId);
    if (!revision) throw new AsaCommandError("ASA_NOT_FOUND", "Immutable run not found.");
    return revision;
  }

  async listRuns(pageId: string) { requireScope(this.auth, "asa:read"); await this.getPage(pageId); return this.revisions.list(pageId); }

  async activateRun(input: { pageId: string; runId: string }) {
    requireScope(this.auth, "asa:author");
    await this.getPage(input.pageId);
    try { return await this.revisions.activate(input.pageId, input.runId); }
    catch (error) { throw new AsaCommandError("ASA_REVISION_ACTIVATION_FAILED", error instanceof Error ? error.message : "Revision activation failed."); }
  }

  async inspectAsset(input: { systemId: string; assetId: string; revision?: number }) {
    requireScope(this.auth, "asa:assets");
    if (!this.assetRevisions) throw new AsaCommandError("ASA_ASSETS_UNAVAILABLE", "Editable asset revisions are not configured.");
    const system = await this.getSystem(input.systemId);
    const asset = system.assets.find((candidate) => candidate.id === input.assetId);
    if (!asset) throw new AsaCommandError("ASA_NOT_FOUND", "Asset not found in this system.");
    const revisions = await this.assetRevisions.list(asset.id);
    const revision = input.revision ? await this.assetRevisions.get(asset.id, input.revision) : revisions[0] ?? null;
    return { asset, revision, revisions: revisions.map((item) => ({ revision: item.revision, sourceDigest: item.sourceDigest,
      renderedDigest: item.renderedDigest, parentRevision: item.parentRevision, createdAt: item.createdAt })) };
  }

  async listAssetRevisionResources(input: { systemId: string; assetId: string }) {
    requireScope(this.auth, "asa:read");
    const system = await this.getSystem(input.systemId);
    if (!system.assets.some((candidate) => candidate.id === input.assetId)) {
      throw new AsaCommandError("ASA_NOT_FOUND", "Asset not found in this system.");
    }
    if (!this.assetRevisions) return [];
    return (await this.assetRevisions.list(input.assetId)).map((item) => ({ assetId: item.assetId,
      revision: item.revision, sourceDigest: item.sourceDigest, renderedDigest: item.renderedDigest }));
  }

  async reviseAsset(input: { systemId: string; assetId: string; baseRevision: number | null; operation: V7AssetEditOperation }) {
    requireScope(this.auth, "asa:assets");
    if (!this.assetRevisions) throw new AsaCommandError("ASA_ASSETS_UNAVAILABLE", "Editable asset revisions are not configured.");
    const inspected = await this.inspectAsset({ systemId: input.systemId, assetId: input.assetId,
      ...(input.baseRevision ? { revision: input.baseRevision } : {}) });
    if (input.baseRevision !== null && inspected.revision?.revision !== input.baseRevision) throw new AsaCommandError("ASA_ASSET_STALE", "Base asset revision is missing or stale.");
    const source = inspected.revision?.source ?? (() => {
      const raw = inspected.asset.source ?? "";
      try { return JSON.parse(raw) as Record<string, unknown>; } catch { return { kind: inspected.asset.tool, source: raw }; }
    })();
    const edited = applyAssetEdit(source, input.operation);
    if (!this.renderAssetSource) throw new AsaCommandError("ASA_ASSET_RENDERER_UNAVAILABLE", "Asset revisions require a configured deterministic renderer.");
    let rendered: Awaited<ReturnType<AsaAssetSourceRenderer>>;
    try { rendered = await this.renderAssetSource({ asset: inspected.asset, source: edited, operation: input.operation }); }
    catch (error) { throw new AsaCommandError("ASA_ASSET_RENDER_FAILED", error instanceof Error ? error.message : "Edited asset could not be rendered."); }
    const bytes = Buffer.isBuffer(rendered.bytes) ? rendered.bytes : Buffer.from(rendered.bytes);
    // The renderer embeds verified revision bytes as base64. One raw MB remains below the renderer's
    // 1.4 MB data-URI ceiling after 4/3 expansion, so every accepted revision is previewable later.
    if (bytes.byteLength < 1 || bytes.byteLength > 1_000_000) throw new AsaCommandError("ASA_ASSET_RENDER_INVALID", "Rendered asset must be between 1 byte and 1 MB.");
    const certifiedMimeTypes: Record<AssetRecord["tool"], ReadonlySet<V7AssetRenderedArtifact["mimeType"]>> = {
      sanji: new Set(["image/svg+xml"]), picasso: new Set(["image/svg+xml"]),
      ascii: new Set(["image/gif"]), scopper: new Set(["video/mp4", "video/webm"]),
    };
    if (!certifiedMimeTypes[inspected.asset.tool].has(rendered.mimeType)) {
      throw new AsaCommandError("ASA_ASSET_RENDER_UNCERTIFIED", `Editable ${inspected.asset.tool} output ${rendered.mimeType} is not render-certified.`);
    }
    if (rendered.mimeType === "image/svg+xml") {
      const vector = bytes.toString("utf8");
      if (!Buffer.from(vector).equals(bytes) || !vector.trimStart().startsWith("<svg") ||
        /<script\b|javascript:|(?:href|src)\s*=\s*["']\s*(?:https?:|\/\/)|url\(\s*["']?\s*(?:https?:|\/\/)/i.test(vector)) {
        throw new AsaCommandError("ASA_ASSET_RENDER_INVALID", "Rendered vector asset contains invalid or executable content.");
      }
    } else if (rendered.mimeType === "image/gif" && bytes.subarray(0, 6).toString("ascii") !== "GIF89a" && bytes.subarray(0, 6).toString("ascii") !== "GIF87a") {
      throw new AsaCommandError("ASA_ASSET_RENDER_INVALID", "Rendered ASCII asset is not a valid GIF stream.");
    } else if (rendered.mimeType === "video/mp4" && bytes.subarray(4, 8).toString("ascii") !== "ftyp") {
      throw new AsaCommandError("ASA_ASSET_RENDER_INVALID", "Rendered Scopper asset is not a valid MP4 stream.");
    } else if (rendered.mimeType === "video/webm" && !bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
      throw new AsaCommandError("ASA_ASSET_RENDER_INVALID", "Rendered Scopper asset is not a valid WebM stream.");
    }
    const renderedDigest = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
    if (!this.assetArtifacts) throw new AsaCommandError("ASA_ASSET_ARTIFACTS_UNAVAILABLE", "Asset revisions require immutable rendered artifact storage.");
    const renderedArtifact = await this.assetArtifacts.put({ tenantId: this.auth.tenantId, systemId: input.systemId,
      assetId: input.assetId, digest: renderedDigest, mimeType: rendered.mimeType, bytes });
    const revision = await this.assetRevisions.revise({ assetId: input.assetId, systemId: input.systemId,
      baseRevision: input.baseRevision, source: edited, renderedDigest, renderedArtifact,
      tokensConsumed: input.operation.type === "bindTokens" ? input.operation.tokens : inspected.asset.tokensConsumed ?? [],
      provenance: { mode: "mcp", sessionId: this.session.sessionId, client: this.auth.client, operation: input.operation } });
    const known = new Set(this.#ownedAssets.get(input.assetId) ?? []);
    known.add(revision.revision);
    this.#ownedAssets.set(input.assetId, known);
    return revision;
  }

  async beginDraft(input: { systemId: string; pageId: string; qualityTier?: V7QualityTier }): Promise<V7AuthoringDraft> {
    requireScope(this.auth, "asa:author");
    if (input.qualityTier === "expressive") this.requireExpressiveAuthorization();
    if (this.#draft?.state === "active" || this.#draft?.state === "validated") {
      throw new AsaCommandError("ASA_DRAFT_EXISTS", "Discard or commit the active draft first.");
    }
    const system = await this.getSystem(input.systemId);
    const page = system.pages.find((candidate) => candidate.id === input.pageId);
    if (!page) throw new AsaCommandError("ASA_NOT_FOUND", "Workbench page not found in this system.");
    await this.cacheOwnedAssets(system);
    const baseRunId = await this.revisions.activeRun(page.id);
    let document: PageDocument;
    if (baseRunId) {
      const revision = await this.revisions.get(baseRunId);
      if (!revision || revision.pageId !== page.id) throw new AsaCommandError("ASA_REVISION_CORRUPT", "Active page revision is missing.");
      document = revision.document;
    } else {
      const intent = createFallbackIntentPlan(system.prompt);
      if (intent.pageKind !== "marketing" && intent.pageKind !== "editorial") {
        throw new AsaCommandError("ASA_PAGE_KIND_UNSUPPORTED", `V7 does not yet seed ${intent.pageKind} pages.`);
      }
      document = createPageSeedDocument(intent, {
        archetypeId: system.archetypeId, designSystemId: system.ds.meta.id, version: 1,
      });
    }
    this.#authoring = new AuthoringSession(document, 32, false, "draft");
    this.#draft = {
      draftId: randomUUID(), sessionId: this.session.sessionId, systemId: system.id, pageId: page.id,
      baseRunId, qualityTier: input.qualityTier ?? "governed", committedSnapshot: structuredClone(document), document: structuredClone(document), state: "active",
      warnings: [], operationProvenance: [], previewCount: 0, inspectionCount: 0, consecutiveCaptureFailures: 0,
    };
    return publicDraft(this.#draft);
  }

  getDocument(): V7AuthoringDraft {
    requireScope(this.auth, "asa:read");
    return publicDraft(this.assertActive());
  }

  draftOperationProvenance(): V7AuthoringDraft["operationProvenance"] {
    requireScope(this.auth, "asa:author");
    return structuredClone(this.#draft?.operationProvenance ?? []);
  }

  async getCatalog() {
    requireScope(this.auth, "asa:read");
    return this.catalogForDraft(this.assertActive());
  }

  private async catalogForDraft(draft: V7AuthoringDraft) {
    const system = await this.getSystem(draft.systemId);
    const components: string[] = [];
    const visit = (nodes: readonly PageDocument["nodes"][number][]): void => {
      for (const node of nodes) {
        components.push(node.component);
        for (const children of Object.values(node.slots ?? {})) visit(children);
      }
    };
    visit(draft.document.nodes);
    return retrieveCatalogForIntent(createFallbackIntentPlan(system.prompt), draft.document.identity.archetypeId, {
      registerId: draft.document.style.registerId,
      blueprintComponents: components,
    });
  }

  async commitBlueprint(input: { sections: string[] }): Promise<V7AuthoringDraft> {
    requireScope(this.auth, "asa:author");
    const draft = this.assertActive();
    const release = this.acquireDraft(draft);
    try {
      const operation = await this.blueprintOperationForDraft(draft, input);
      if (this.#draft !== draft || !this.#authoring) throw new AsaCommandError("ASA_DRAFT_CHANGED", "Active draft changed while its blueprint was prepared.");
      return this.acceptMutation(draft, this.#authoring, this.#authoring.apply(operation), "Draft blueprint was rejected.");
    } finally { release(); }
  }

  private async blueprintOperationForDraft(draft: V7AuthoringDraft, input: { sections: string[] }): Promise<AuthoringOperation> {
    if (input.sections.length < 2 || input.sections.length > 12) throw new AsaCommandError("ASA_BLUEPRINT_INVALID", "A blueprint must contain 2–12 sections.");
    if (new Set(input.sections).size !== input.sections.length) throw new AsaCommandError("ASA_BLUEPRINT_INVALID", "A blueprint cannot repeat a section component.");
    const profile = getArchetypeProfile(draft.document.identity.archetypeId);
    const register = profile?.registers.find((candidate) => candidate.id === draft.document.style.registerId);
    if (!register) throw new AsaCommandError("ASA_REGISTER_UNKNOWN", "The draft's committed register is unavailable.");
    const forbidden = input.sections.filter((component) => !register.recipes[component]);
    if (forbidden.length) throw new AsaCommandError("ASA_BLUEPRINT_INVALID", `Register ${register.id} does not admit: ${forbidden.join(", ")}.`);
    const system = await this.getSystem(draft.systemId);
    const intent = createFallbackIntentPlan(system.prompt);
    if (intent.pageKind !== "marketing" && intent.pageKind !== "editorial") throw new AsaCommandError("ASA_PAGE_KIND_UNSUPPORTED", `V7 does not support ${intent.pageKind} blueprints.`);
    const rebuilt = createPageSeedDocument(intent, draft.document.identity, draft.document.style, input.sections);
    return { type: "setStyleCommitment", style: draft.document.style, artistry: rebuilt.artistry, nodes: rebuilt.nodes };
  }

  apply(operation: AuthoringOperation): V7AuthoringDraft {
    requireScope(this.auth, "asa:author");
    const draft = this.assertActive();
    this.assertMutationAvailable(draft);
    this.assertAssetOperations([operation]);
    return this.acceptMutation(draft, this.#authoring!, this.#authoring!.apply(operation), "Draft mutation was rejected.");
  }

  applyBatch(operations: AuthoringOperation[]): V7AuthoringDraft {
    requireScope(this.auth, "asa:author");
    const draft = this.assertActive();
    this.assertMutationAvailable(draft);
    this.assertAssetOperations(operations);
    return this.acceptMutation(draft, this.#authoring!, this.#authoring!.applyBatch(operations), "Atomic draft mutation batch was rejected.");
  }

  private acceptMutation(
    draft: V7AuthoringDraft,
    authoring: AuthoringSession,
    result: ReturnType<AuthoringSession["apply"]>,
    message: string,
  ): V7AuthoringDraft {
    if (!result.ok || !result.document) throw new AsaCommandError("ASA_MUTATION_REJECTED", message, result.diagnostics);
    draft.document = result.document;
    // A visual judgement is valid only for the exact document that produced it. Any accepted mutation
    // invalidates the prior capture so candidate ranking cannot bind a fresh score to stale pixels.
    delete draft.previewEvidence;
    draft.warnings = result.diagnostics.filter((item) => item.severity !== "error");
    draft.state = "active";
    draft.operationProvenance = authoring.history().map((entry) => ({
      sequence: entry.sequence, operation: entry.operation, client: this.auth.client.name,
    }));
    return publicDraft(draft);
  }

  validateDraft(): { valid: boolean; diagnostics: Diagnostic[]; draft: V7AuthoringDraft } {
    requireScope(this.auth, "asa:author");
    const draft = this.assertActive();
    const compiled = compilePageDocument(draft.document);
    draft.warnings = compiled.diagnostics.filter((item) => item.severity !== "error");
    if (compiled.ok) draft.state = "validated";
    return { valid: compiled.ok, diagnostics: compiled.diagnostics, draft: publicDraft(draft) };
  }

  async previewPage(signal?: AbortSignal): Promise<V7PreviewResult> {
    requireScope(this.auth, "asa:author");
    return this.previewDraft(this.assertActive(), signal);
  }

  private async previewDraft(draft: V7AuthoringDraft, signal?: AbortSignal): Promise<V7PreviewResult> {
    if (!this.previewService) throw new AsaCommandError("ASA_PREVIEW_UNAVAILABLE", "Visual preview is not configured.");
    if (draft.previewCount >= 3) throw new AsaCommandError("ASA_PREVIEW_BUDGET", "This draft has used all three full previews.");
    draft.previewCount += 1;
    const capturedDocumentDigest = workbenchDocumentDigest(draft.document);
    try {
      const system = await this.getSystem(draft.systemId);
      const assets = await this.renderableAssets(draft.document, system);
      const rendered = renderPageDocument(draft.document, system.ds, { assets });
      if (!rendered.ok) throw new AsaCommandError("ASA_RENDER_FAILED", "Draft could not be rendered for preview.", rendered.diagnostics);
      const result = await this.previewService.preview(rendered.rendered.html, signal);
      if (capturedDocumentDigest !== workbenchDocumentDigest(draft.document)) {
        throw new AsaCommandError("ASA_DRAFT_CHANGED_DURING_CAPTURE", "Draft changed during visual capture; discard this evidence and preview again.");
      }
      draft.consecutiveCaptureFailures = 0;
      draft.previewEvidence = { digest: result.digest, diagnostics: result.diagnostics };
      return result;
    } catch (error) {
      if (error instanceof V7PreviewCancelledError || signal?.aborted) {
        throw new AsaCommandError("ASA_CANCELLED", "Visual preview was cancelled.");
      }
      if (error instanceof AsaCommandError && error.code === "ASA_DRAFT_CHANGED_DURING_CAPTURE") throw error;
      draft.consecutiveCaptureFailures += 1;
      if (draft.consecutiveCaptureFailures >= 2) draft.state = "invalid";
      const message = error instanceof Error ? error.message : "Preview capture failed.";
      throw new AsaCommandError(draft.state === "invalid" ? "ASA_CAPTURE_FAILED" : "ASA_CAPTURE_RETRYABLE", message,
        { retryable: draft.state !== "invalid", consecutiveFailures: draft.consecutiveCaptureFailures,
          ...(error instanceof AsaCommandError ? { causeCode: error.code, causeDetails: error.details } : {}) });
    }
  }

  async inspectNode(input: { nodeId: string; viewport: V7VisualViewportId }, signal?: AbortSignal): Promise<V7NodeInspection> {
    requireScope(this.auth, "asa:author");
    return this.inspectDraft(this.assertActive(), input, signal);
  }

  private async inspectDraft(draft: V7AuthoringDraft, input: { nodeId: string; viewport: V7VisualViewportId }, signal?: AbortSignal): Promise<V7NodeInspection> {
    if (!this.previewService) throw new AsaCommandError("ASA_PREVIEW_UNAVAILABLE", "Visual preview is not configured.");
    if (draft.inspectionCount >= 6) throw new AsaCommandError("ASA_INSPECTION_BUDGET", "This draft has used all six node inspections.");
    draft.inspectionCount += 1;
    try {
      const system = await this.getSystem(draft.systemId);
      const assets = await this.renderableAssets(draft.document, system);
      const rendered = renderPageDocument(draft.document, system.ds, { assets });
      if (!rendered.ok) throw new AsaCommandError("ASA_RENDER_FAILED", "Draft could not be rendered for inspection.", rendered.diagnostics);
      const result = await this.previewService.inspect(rendered.rendered.html, input.nodeId, input.viewport, signal);
      draft.consecutiveCaptureFailures = 0;
      return result;
    } catch (error) {
      if (error instanceof V7PreviewCancelledError || signal?.aborted) {
        throw new AsaCommandError("ASA_CANCELLED", "Node inspection was cancelled.");
      }
      draft.consecutiveCaptureFailures += 1;
      if (draft.consecutiveCaptureFailures >= 2) draft.state = "invalid";
      const message = error instanceof Error ? error.message : "Node inspection capture failed.";
      throw new AsaCommandError(draft.state === "invalid" ? "ASA_CAPTURE_FAILED" : "ASA_CAPTURE_RETRYABLE", message,
        { retryable: draft.state !== "invalid", consecutiveFailures: draft.consecutiveCaptureFailures,
          ...(error instanceof AsaCommandError ? { causeCode: error.code, causeDetails: error.details } : {}) });
    }
  }

  createCandidateSet(input: { count?: number }): V7CandidateSet {
    requireScope(this.auth, "asa:author");
    this.requireExpressiveAuthorization();
    const base = this.assertActive();
    this.assertMutationAvailable(base);
    const count = input.count ?? 3;
    if (count !== 3) throw new AsaCommandError("ASA_CANDIDATE_COUNT", "Expressive candidate sets contain exactly three independent drafts.");
    this.#candidates.clear();
    base.qualityTier = "expressive";
    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const candidateId = `candidate_${index + 1}_${randomUUID().slice(0, 8)}`;
      const document = structuredClone(base.committedSnapshot);
      const authoring = new AuthoringSession(document, 32, false, "draft");
      const draft: V7AuthoringDraft = { ...structuredClone(base), draftId: randomUUID(), committedSnapshot: document,
        document: structuredClone(document), state: "active", warnings: [], operationProvenance: [], previewCount: 0,
        inspectionCount: 0, consecutiveCaptureFailures: 0 };
      this.#candidates.set(candidateId, { draft, authoring });
      ids.push(candidateId);
    }
    this.#candidateSet = { candidateSetId: randomUUID(), candidateIds: ids, activeCandidateId: ids[0]!,
      promotedCandidateId: null, ranking: [], judgements: [], usage: { priced: false } };
    this.selectCandidate({ candidateId: ids[0]! });
    return structuredClone(this.#candidateSet);
  }

  selectCandidate(input: { candidateId: string }): V7CandidateSet {
    requireScope(this.auth, "asa:author");
    if (!this.#candidateSet) throw new AsaCommandError("ASA_NO_CANDIDATE_SET", "Create a candidate set first.");
    if (this.#candidateSet.promotedCandidateId && input.candidateId !== this.#candidateSet.promotedCandidateId) {
      throw new AsaCommandError("ASA_CANDIDATE_LOCKED", "Only the promoted winner may be refined.");
    }
    const candidate = this.#candidates.get(input.candidateId);
    if (!candidate) throw new AsaCommandError("ASA_CANDIDATE_UNKNOWN", "Candidate does not belong to this set.");
    this.assertMutationAvailable(candidate.draft);
    this.#draft = candidate.draft; this.#authoring = candidate.authoring;
    this.#candidateSet.activeCandidateId = input.candidateId;
    return structuredClone(this.#candidateSet);
  }

  /** Candidate-scoped commands let independent sampling loops run concurrently without racing the
   * session's manual-mode active-candidate pointer. They are intentionally not separate documents or
   * transports: each still uses the same governed operation and preview implementations. */
  candidateDocument(candidateId: string): V7AuthoringDraft {
    requireScope(this.auth, "asa:read");
    return publicDraft(this.assertCandidate(candidateId).draft);
  }

  async candidateCatalog(candidateId: string) {
    requireScope(this.auth, "asa:read");
    return this.catalogForDraft(this.assertCandidate(candidateId).draft);
  }

  applyCandidate(candidateId: string, operation: AuthoringOperation): V7AuthoringDraft {
    requireScope(this.auth, "asa:author");
    const candidate = this.assertCandidate(candidateId);
    this.assertMutationAvailable(candidate.draft);
    this.assertAssetOperations([operation]);
    return this.acceptMutation(candidate.draft, candidate.authoring, candidate.authoring.apply(operation), "Candidate mutation was rejected.");
  }

  applyCandidateBatch(candidateId: string, operations: AuthoringOperation[]): V7AuthoringDraft {
    requireScope(this.auth, "asa:author");
    const candidate = this.assertCandidate(candidateId);
    this.assertMutationAvailable(candidate.draft);
    this.assertAssetOperations(operations);
    return this.acceptMutation(candidate.draft, candidate.authoring, candidate.authoring.applyBatch(operations), "Atomic candidate mutation batch was rejected.");
  }

  async commitCandidateBlueprint(candidateId: string, input: { sections: string[] }): Promise<V7AuthoringDraft> {
    requireScope(this.auth, "asa:author");
    const candidate = this.assertCandidate(candidateId);
    const release = this.acquireDraft(candidate.draft);
    try {
      const operation = await this.blueprintOperationForDraft(candidate.draft, input);
      return this.acceptMutation(candidate.draft, candidate.authoring, candidate.authoring.apply(operation), "Candidate blueprint was rejected.");
    } finally { release(); }
  }

  previewCandidate(candidateId: string, signal?: AbortSignal): Promise<V7PreviewResult> {
    requireScope(this.auth, "asa:author");
    return this.previewDraft(this.assertCandidate(candidateId).draft, signal);
  }

  inspectCandidate(candidateId: string, input: { nodeId: string; viewport: V7VisualViewportId }, signal?: AbortSignal): Promise<V7NodeInspection> {
    requireScope(this.auth, "asa:author");
    return this.inspectDraft(this.assertCandidate(candidateId).draft, input, signal);
  }

  validateCandidate(candidateId: string): { valid: boolean; diagnostics: Diagnostic[]; draft: V7AuthoringDraft } {
    requireScope(this.auth, "asa:author");
    const draft = this.assertCandidate(candidateId).draft;
    const compiled = compilePageDocument(draft.document);
    draft.warnings = compiled.diagnostics.filter((item) => item.severity !== "error");
    if (compiled.ok) draft.state = "validated";
    return { valid: compiled.ok, diagnostics: compiled.diagnostics, draft: publicDraft(draft) };
  }

  rankCandidates(input: { judgements: Array<{ candidateId: string; score: number; previewDigest: string }>; usage?: { inputTokens?: number; outputTokens?: number; costUsd?: number } }): V7CandidateSet {
    requireScope(this.auth, "asa:author");
    const set = this.#candidateSet;
    if (!set) throw new AsaCommandError("ASA_NO_CANDIDATE_SET", "Create a candidate set first.");
    if (set.promotedCandidateId) throw new AsaCommandError("ASA_CANDIDATE_LOCKED", "The promoted winner is immutable as the candidate-set decision.");
    if ([...this.#candidates.values()].some((candidate) => this.#exclusiveDrafts.has(candidate.draft.draftId))) {
      throw new AsaCommandError("ASA_MUTATION_STREAM_BUSY", "Wait for candidate mutations to finish before ranking.");
    }
    const scores = new Map(input.judgements.map((item) => [item.candidateId, item.score]));
    const fingerprints = new Map<string, string>();
    const signatures: string[][] = [];
    const valid: string[] = [];
    for (const id of set.candidateIds) {
      const candidate = this.#candidates.get(id)!;
      const compiled = compilePageDocument(candidate.draft.document);
      const judgement = input.judgements.find((item) => item.candidateId === id);
      const evidence = candidate.draft.previewEvidence;
      if (!compiled.ok || !scores.has(id) || !evidence || judgement?.previewDigest !== evidence.digest ||
          evidence.diagnostics.some((item) => item.severity === "error")) continue;
      const signature = compositionSignature(candidate.draft.document);
      const topology = JSON.stringify(signature);
      const fingerprint = sha256(topology);
      if ([...fingerprints.values()].includes(fingerprint)) continue;
      const nearDuplicate = signatures.some((prior) => {
        const length = Math.max(prior.length, signature.length);
        const same = Array.from({ length }, (_, index) => prior[index] === signature[index]).filter(Boolean).length;
        return length > 0 && same / length >= 0.8;
      });
      if (nearDuplicate) continue;
      fingerprints.set(id, fingerprint); valid.push(id);
      signatures.push(signature);
    }
    if (valid.length === 0) throw new AsaCommandError("ASA_NO_VALID_CANDIDATES", "No unique candidate passed mechanical validation.");
    set.ranking = valid.sort((left, right) => (scores.get(right)! - scores.get(left)!) || left.localeCompare(right));
    set.judgements = input.judgements.filter((judgement) => valid.includes(judgement.candidateId))
      .sort((left, right) => set.ranking.indexOf(left.candidateId) - set.ranking.indexOf(right.candidateId));
    set.usage = input.usage ? { ...input.usage, priced: typeof input.usage.costUsd === "number" } : { priced: false };
    return structuredClone(set);
  }

  promoteCandidate(input: { candidateId: string }): V7CandidateSet {
    requireScope(this.auth, "asa:author");
    const set = this.#candidateSet;
    if (!set || set.ranking.length === 0) throw new AsaCommandError("ASA_CANDIDATES_UNRANKED", "Rank valid candidates before promotion.");
    if (set.promotedCandidateId && set.promotedCandidateId !== input.candidateId) {
      throw new AsaCommandError("ASA_CANDIDATE_LOCKED", "A different candidate has already been promoted.");
    }
    if (set.ranking[0] !== input.candidateId) throw new AsaCommandError("ASA_CANDIDATE_INVALID", "Only the highest-ranked valid candidate may be promoted.");
    set.promotedCandidateId = input.candidateId;
    return this.selectCandidate(input);
  }

  async commitDraft(): Promise<{ runId: string; documentDigest: string; renderedDigest: string;
    diagnostics: Diagnostic[]; operationProvenance: V7AuthoringDraft["operationProvenance"] }> {
    requireScope(this.auth, "asa:author");
    const draft = this.assertActive();
    const release = this.acquireDraft(draft);
    try {
    if (this.#candidateSet && this.#candidateSet.promotedCandidateId !== this.#candidateSet.activeCandidateId) {
      throw new AsaCommandError("ASA_CANDIDATE_NOT_PROMOTED", "Promote the winning candidate before commit.");
    }
    const validation = this.validateDraft();
    if (!validation.valid) throw new AsaCommandError("ASA_DRAFT_INVALID", "Draft failed release validation.", validation.diagnostics);
    if (draft.qualityTier === "expressive" && !draft.previewEvidence) {
      throw new AsaCommandError("ASA_EXPRESSIVE_EVIDENCE_REQUIRED", "Expressive commits require visual preview evidence for the exact document revision.");
    }
    const system = await this.getSystem(draft.systemId);
    const assets = await this.renderableAssets(draft.document, system);
    const rendered = renderPageDocument(draft.document, system.ds, { assets });
    if (!rendered.ok) throw new AsaCommandError("ASA_RENDER_FAILED", "Draft could not be rendered.", rendered.diagnostics);
    const documentDigest = workbenchDocumentDigest(draft.document);
    const renderedDigest = workbenchRenderedDigest(rendered.rendered.html);
    const runId = `mcp_${randomUUID().replaceAll("-", "")}`;
    try {
      await this.revisions.commit({ runId, systemId: draft.systemId, pageId: draft.pageId,
        baseRunId: draft.baseRunId, document: draft.document, renderedHtml: rendered.rendered.html,
        documentDigest, renderedDigest,
        provenance: { mode: "mcp", sessionId: this.session.sessionId, userId: this.session.userId,
          qualityTier: draft.qualityTier, operations: draft.operationProvenance,
          ...(draft.previewEvidence ? { previewEvidence: draft.previewEvidence } : {}),
          ...(this.#candidateSet?.promotedCandidateId ? { acceptedCandidateId: this.#candidateSet.promotedCandidateId,
            candidateRanking: this.#candidateSet.ranking, candidateJudgements: this.#candidateSet.judgements,
            candidatePreviewEvidence: this.#candidates.get(this.#candidateSet.promotedCandidateId)?.draft.previewEvidence,
            usage: this.#candidateSet.usage } : {}) }, clientIdentity: this.auth.client });
    } catch (error) {
      if (error instanceof WorkbenchRevisionConflict) throw new AsaCommandError(error.code, error.message, { expected: error.expected, actual: error.actual });
      throw error;
    }
      draft.state = "committed";
      return { runId, documentDigest, renderedDigest, diagnostics: validation.diagnostics,
        operationProvenance: structuredClone(draft.operationProvenance) };
    } finally { release(); }
  }

  discardDraft(): { discarded: true } {
    requireScope(this.auth, "asa:author");
    if (this.#draft?.state === "discarded") return { discarded: true };
    const draft = this.assertActive();
    this.assertMutationAvailable(draft);
    draft.state = "discarded";
    this.#authoring = null;
    return { discarded: true };
  }

  async preparePublish(input: { runId: string }): Promise<{ runId: string; digest: string; blockers: string[]; confirmationToken?: string; expiresAt?: string; visibleChanges: string[] }> {
    requireScope(this.auth, "asa:publish");
    const revision = await this.revisions.get(input.runId);
    if (!revision) throw new AsaCommandError("ASA_NOT_FOUND", "Immutable run not found.");
    const active = await this.revisions.activeRun(revision.pageId);
    const blockers: string[] = [];
    if (active !== revision.runId) blockers.push("STALE_ACTIVE_RUN");
    if (this.registerMode === "measure") blockers.push("REGISTER_MODE_MEASURE");
    if (revision.documentDigest !== workbenchDocumentDigest(revision.document) ||
        revision.renderedDigest !== workbenchRenderedDigest(revision.renderedHtml)) blockers.push("ARTIFACT_DIGEST_MISMATCH");
    if (!compilePageDocument(revision.document).ok) blockers.push("DOCUMENT_INVALID");
    const qualityTier: V7QualityTier = revision.provenance.qualityTier === "expressive" ? "expressive" : "governed";
    if (qualityTier === "expressive") {
      const preview = revision.provenance.previewEvidence as V7AuthoringDraft["previewEvidence"] | undefined;
      if (!preview || preview.diagnostics.some((item) => item.severity === "error")) blockers.push("RENDERED_EVIDENCE_MISSING_OR_INVALID");
      const accepted = revision.provenance.acceptedCandidateId;
      const ranking = revision.provenance.candidateRanking;
      if ((accepted !== undefined || ranking !== undefined) &&
          (typeof accepted !== "string" || !Array.isArray(ranking) || ranking[0] !== accepted)) {
        blockers.push("EXPRESSIVE_CANDIDATE_NOT_ACCEPTED");
      }
    }
    const digest = sha256(JSON.stringify({ runId: revision.runId, documentDigest: revision.documentDigest,
      renderedDigest: revision.renderedDigest, pageId: revision.pageId }));
    const parent = revision.parentRunId ? await this.revisions.get(revision.parentRunId) : null;
    const visibleChanges = visibleDocumentChanges(revision.document, parent?.document);
    if (blockers.length) return { runId: revision.runId, digest, blockers, visibleChanges };
    const confirmationToken = randomUUID();
    const expiresAt = Date.now() + 5 * 60_000;
    this.#publishTokens.set(confirmationToken, { runId: revision.runId, pageId: revision.pageId, digest, expiresAt });
    return { runId: revision.runId, digest, blockers, visibleChanges, confirmationToken, expiresAt: new Date(expiresAt).toISOString() };
  }

  async publishRun(input: { runId: string; preparedDigest: string; confirmationToken: string }): Promise<{ published: true; runId: string }> {
    requireScope(this.auth, "asa:publish");
    const prepared = this.#publishTokens.get(input.confirmationToken);
    if (!prepared || prepared.expiresAt <= Date.now()) throw new AsaCommandError("ASA_PUBLISH_CONFIRMATION_EXPIRED", "Publish confirmation is missing or expired.");
    if (prepared.runId !== input.runId || prepared.digest !== input.preparedDigest) throw new AsaCommandError("ASA_PUBLISH_CONFIRMATION_MISMATCH", "Prepared digest does not match this run.");
    await this.revisions.publish(prepared.pageId, prepared.runId);
    this.#publishTokens.delete(input.confirmationToken);
    return { published: true, runId: prepared.runId };
  }

  close(): void { this.#draft = null; this.#authoring = null; this.#candidateSet = null; this.#candidates.clear(); this.#publishTokens.clear(); this.#exclusiveDrafts.clear(); this.#ownedAssets.clear(); }

  private async cacheOwnedAssets(system: WorkbenchSystem): Promise<void> {
    this.#ownedAssets.clear();
    await Promise.all(system.assets.map(async (asset) => {
      const revisions = this.assetRevisions ? await this.assetRevisions.list(asset.id) : [];
      for (const revision of revisions) {
        if (revision.systemId !== system.id) {
          throw new AsaCommandError("ASA_ASSET_PROVENANCE", `Asset ${asset.id} has a revision owned by another Workbench system.`);
        }
      }
      this.#ownedAssets.set(asset.id, new Set(revisions.map((revision) => revision.revision)));
    }));
  }

  private async renderableAssets(document: PageDocument, system: WorkbenchSystem): Promise<RenderableV7Asset[]> {
    const requested = new Map<string, number | undefined>();
    const visit = (nodes: PageDocument["nodes"]): void => {
      for (const node of nodes) {
        for (const binding of Object.values(node.bindings?.assets ?? {})) {
          const prior = requested.get(binding.assetId);
          if (requested.has(binding.assetId) && prior !== binding.revision) {
            throw new AsaCommandError("ASA_ASSET_REVISION_CONFLICT", `Asset ${binding.assetId} is bound at multiple revisions in one document.`);
          }
          requested.set(binding.assetId, binding.revision);
        }
        for (const children of Object.values(node.slots ?? {})) visit(children);
      }
    };
    visit(document.nodes);
    const result: RenderableV7Asset[] = [];
    for (const [assetId, revisionNumber] of requested) {
      const asset = system.assets.find((candidate) => candidate.id === assetId);
      if (!asset) throw new AsaCommandError("ASA_ASSET_PROVENANCE", `Asset ${assetId} is not owned by the active Workbench system.`);
      if (revisionNumber !== undefined) {
        if (!this.assetRevisions || !this.assetArtifacts) throw new AsaCommandError("ASA_ASSETS_UNAVAILABLE", "Revisioned asset rendering is not configured.");
        const revision = await this.assetRevisions.get(assetId, revisionNumber);
        if (!revision || revision.systemId !== system.id) throw new AsaCommandError("ASA_ASSET_REVISION_MISSING", `Asset ${assetId} revision ${revisionNumber} is unavailable.`);
        if (!revision.renderedArtifact) throw new AsaCommandError("ASA_ASSET_ARTIFACT_MISSING", `Asset ${assetId} revision ${revisionNumber} predates immutable rendered artifacts and cannot be rendered as a revisioned binding.`);
        let bytes: Buffer;
        try {
          bytes = await this.assetArtifacts.read({ tenantId: this.auth.tenantId, systemId: system.id, assetId,
            artifact: revision.renderedArtifact, expectedDigest: revision.renderedDigest });
        } catch (error) {
          throw new AsaCommandError("ASA_ASSET_ARTIFACT_INTEGRITY", error instanceof Error ? error.message : "Rendered asset artifact failed verification.");
        }
        result.push(this.renderableAsset(asset, revision.renderedArtifact.mimeType,
          `data:${revision.renderedArtifact.mimeType};base64,${bytes.toString("base64")}`, revision.sourceDigest, undefined, revision.source));
        continue;
      }
      if (asset.status !== "ready" || !asset.renderedPath) throw new AsaCommandError("ASA_ASSET_UNAVAILABLE", `Legacy asset ${assetId} is not ready.`);
      const mimeType = this.legacyAssetMime(asset);
      result.push(this.renderableAsset(asset, mimeType, asset.renderedPath, sha256(asset.source ?? asset.id), asset.renderedPath));
    }
    return result;
  }

  private renderableAsset(
    asset: AssetRecord,
    mimeType: V7AssetRenderedArtifact["mimeType"],
    src: string,
    sourceDigest: string,
    legacyRenderedPath?: string,
    revisionSource?: Record<string, unknown>,
  ): RenderableV7Asset {
    const kind = asset.tool === "sanji" ? "logo" : asset.tool === "scopper" ? "video" : "illustration";
    if (kind === "video" && mimeType !== "video/mp4" && mimeType !== "video/webm") {
      throw new AsaCommandError("ASA_ASSET_FORMAT_UNSUPPORTED", `Asset ${asset.id} does not have certified video output.`);
    }
    const crop = revisionSource?.crop && typeof revisionSource.crop === "object" && !Array.isArray(revisionSource.crop)
      ? revisionSource.crop as Record<string, unknown> : undefined;
    const focal = revisionSource?.focalPoint && typeof revisionSource.focalPoint === "object" && !Array.isArray(revisionSource.focalPoint)
      ? revisionSource.focalPoint as Record<string, unknown> : undefined;
    const normalizedPoint = focal && typeof focal.x === "number" && typeof focal.y === "number"
      ? { x: focal.x, y: focal.y }
      : crop && [crop.x, crop.y, crop.width, crop.height].every((value) => typeof value === "number")
        ? { x: Number(crop.x) + Number(crop.width) / 2, y: Number(crop.y) + Number(crop.height) / 2 }
        : undefined;
    const presentation = normalizedPoint ? { ...(crop ? { fit: "cover" as const } : {}),
      focalPoint: { x: Math.round(normalizedPoint.x * 10_000) / 100, y: Math.round(normalizedPoint.y * 10_000) / 100 } } : undefined;
    const dimensions = crop && typeof crop.width === "number" && typeof crop.height === "number"
      ? { width: Math.max(1, Math.round(crop.width * 1_000)), height: Math.max(1, Math.round(crop.height * 1_000)) } : {};
    const mask = revisionSource?.mask && typeof revisionSource.mask === "object" && !Array.isArray(revisionSource.mask)
      ? revisionSource.mask as RenderableV7Asset["mask"] : undefined;
    return { id: asset.id, kind, src, mimeType, lifecycle: "ready", ...dimensions, ...(presentation ? { presentation } : {}), ...(mask ? { mask } : {}),
      provenance: { origin: "v6-bench", sourceDigest, legacySlot: asset.slot, tool: asset.tool,
        ...(legacyRenderedPath ? { legacyRenderedPath } : {}) } };
  }

  private legacyAssetMime(asset: AssetRecord): V7AssetRenderedArtifact["mimeType"] {
    const pathname = (asset.renderedPath ?? "").split(/[?#]/, 1)[0]!.toLowerCase();
    if (!pathname.startsWith("/vibes/") || pathname.startsWith("//")) throw new AsaCommandError("ASA_ASSET_PROVENANCE", `Legacy asset ${asset.id} has an unsafe rendered path.`);
    if (pathname.endsWith(".svg")) return "image/svg+xml";
    if (pathname.endsWith(".png")) return "image/png";
    if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) return "image/jpeg";
    if (pathname.endsWith(".webp")) return "image/webp";
    if (pathname.endsWith(".gif")) return "image/gif";
    if (pathname.endsWith(".mp4")) return "video/mp4";
    if (pathname.endsWith(".webm")) return "video/webm";
    throw new AsaCommandError("ASA_ASSET_FORMAT_UNSUPPORTED", `Legacy asset ${asset.id} has an unsupported rendered format.`);
  }

  private assertAssetOperations(operations: readonly AuthoringOperation[]): void {
    for (const operation of operations) {
      if (operation.type !== "bindAsset") continue;
      const revisions = this.#ownedAssets.get(operation.binding.assetId);
      if (!revisions) {
        throw new AsaCommandError("ASA_ASSET_PROVENANCE", `Asset ${operation.binding.assetId} is not owned by the active Workbench system.`);
      }
      if (operation.binding.revision !== undefined) {
        if (!this.assetRevisions) {
          throw new AsaCommandError("ASA_ASSETS_UNAVAILABLE", "Revisioned asset bindings require the immutable asset revision store.");
        }
        if (!revisions.has(operation.binding.revision)) {
          throw new AsaCommandError("ASA_ASSET_REVISION_MISSING", `Asset ${operation.binding.assetId} revision ${operation.binding.revision} does not exist in the active Workbench system.`);
        }
      }
    }
  }

  private assertMutationAvailable(draft: V7AuthoringDraft): void {
    if (this.#exclusiveDrafts.has(draft.draftId)) throw new AsaCommandError("ASA_MUTATION_STREAM_BUSY", "This draft already has an active mutation stream.");
  }

  private requireExpressiveAuthorization(): void {
    if (!this.#expressiveAuthorized) throw new AsaCommandError("ASA_EXPRESSIVE_CLIENT_UNCERTIFIED",
      "This client is certified for governed authoring only. Use a certified visual client or MCP sampling with tool support.");
  }

  private acquireDraft(draft: V7AuthoringDraft): () => void {
    this.assertMutationAvailable(draft);
    this.#exclusiveDrafts.add(draft.draftId);
    return () => this.#exclusiveDrafts.delete(draft.draftId);
  }

  private assertActive(): V7AuthoringDraft {
    if (!this.#draft || !this.#authoring || !["active", "validated"].includes(this.#draft.state)) {
      throw new AsaCommandError("ASA_NO_ACTIVE_DRAFT", "Begin a draft first.");
    }
    return this.#draft;
  }

  private assertCandidate(candidateId: string) {
    if (!this.#candidateSet) throw new AsaCommandError("ASA_NO_CANDIDATE_SET", "Create a candidate set first.");
    if (this.#candidateSet.promotedCandidateId && candidateId !== this.#candidateSet.promotedCandidateId) {
      throw new AsaCommandError("ASA_CANDIDATE_LOCKED", "Only the promoted winner may be refined.");
    }
    const candidate = this.#candidates.get(candidateId);
    if (!candidate) throw new AsaCommandError("ASA_CANDIDATE_UNKNOWN", "Candidate does not belong to this set.");
    if (!["active", "validated"].includes(candidate.draft.state)) throw new AsaCommandError("ASA_CANDIDATE_INACTIVE", "Candidate is not active.");
    return candidate;
  }
}

/** Resolve a standalone identity for compatibility commands without crossing the command boundary. */
export function resolveCommandIdentity(archetypeId: string, prompt = "") {
  const archetype = getArchetype(archetypeId);
  if (!archetype) throw new AsaCommandError("ASA_IDENTITY_UNKNOWN", `Unknown identity ${archetypeId}.`);
  return resolveDesignSystem(archetype, { id: `mcp-${archetypeId}`, ...(prompt ? { prompt } : {}) });
}
