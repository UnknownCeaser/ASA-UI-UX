import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/resolve.js";
import type { WorkbenchSystem } from "../workbench/types.js";
import { MemoryWorkbenchRevisionStore, WorkbenchRevisionIntegrityError } from "../workbench/revisions.js";
import { AsaCommandError, AsaCommandService, localAuthorizationContext, type AsaWorkbenchReader } from "./asa-command-service.js";
import { V7_VISUAL_VIEWPORTS } from "../v7/visual-evidence.js";
import { V7PreviewCancelledError } from "../v7/preview-service.js";
import { MemoryAssetRevisionStore } from "../workbench/asset-revisions.js";
import { MemoryAssetArtifactStore } from "../workbench/asset-artifacts.js";

function fixture(): { reader: AsaWorkbenchReader; system: WorkbenchSystem } {
  const archetype = getArchetype("swiss-modernist")!;
  const system: WorkbenchSystem = {
    id: "11111111-1111-4111-8111-111111111111", vibeId: null,
    prompt: "Create a marketing site for Northstar, a research archive for careful teams.",
    archetypeId: archetype.id, ds: resolveDesignSystem(archetype, { id: "ds_mcp_test" }), assets: [],
    pages: [{ id: "22222222-2222-4222-8222-222222222222", systemId: "11111111-1111-4111-8111-111111111111",
      idx: 0, title: "Home", html: "<p>legacy</p>", docRef: null, activeV7RunId: null, createdAt: new Date(0) }],
    createdAt: new Date(0),
  };
  return { system, reader: { async get(id) { return id === system.id ? structuredClone(system) : null; }, async list() { return [{ id: system.id, prompt: system.prompt, archetypeId: system.archetypeId, createdAt: system.createdAt }]; } } };
}

test("transport-neutral commands own a transactional draft and immutable commit", async () => {
  const { reader, system } = fixture();
  const revisions = new MemoryWorkbenchRevisionStore(() => new Date("2026-08-06T00:00:00Z"));
  const service = new AsaCommandService(localAuthorizationContext({ name: "test-client" }), reader, revisions, { sessionId: "session-a" });
  const draft = await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  const hero = draft.document.nodes.find((node) => node.component === "Hero")!;
  const changed = service.apply({ type: "setProps", nodeId: hero.id, props: { headline: "A server-authoritative design engine." } });
  assert.equal((changed.document.nodes.find((node) => node.id === hero.id)!.props as { headline: string }).headline, "A server-authoritative design engine.");
  assert.equal(changed.operationProvenance[0]!.client, "test-client");
  assert.equal(service.validateDraft().valid, true);
  const committed = await service.commitDraft();
  assert.match(committed.runId, /^mcp_/);
  assert.equal((await revisions.get(committed.runId))?.parentRunId, null);
  assert.equal(await revisions.activeRun(system.pages[0]!.id), committed.runId);
  assert.equal((await service.getSystem(system.id)).pages[0]!.activeV7RunId, committed.runId);
  await service.activateRun({ pageId: system.pages[0]!.id, runId: committed.runId });
  assert.equal(await revisions.activeRun(system.pages[0]!.id), committed.runId);
  assert.throws(() => service.getDocument(), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_NO_ACTIVE_DRAFT");
});

test("quality tiers preserve governed publication and require exact visual evidence for expressive runs", async () => {
  const { reader, system } = fixture();
  const revisions = new MemoryWorkbenchRevisionStore();
  const uncertified = new AsaCommandService(localAuthorizationContext({ name: "text-only-client" }), reader, revisions);
  await assert.rejects(() => uncertified.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id, qualityTier: "expressive" }),
    (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_EXPRESSIVE_CLIENT_UNCERTIFIED");
  const governed = new AsaCommandService(localAuthorizationContext(), reader, revisions, { registerMode: "active" });
  const governedDraft = await governed.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  assert.equal(governedDraft.qualityTier, "governed");
  const governedRun = await governed.commitDraft();
  assert.deepEqual((await governed.preparePublish({ runId: governedRun.runId })).blockers, [],
    "governed authoring does not inherit expressive candidate requirements");

  const preview = { async preview() { return { mimeType: "image/png" as const, image: Buffer.from("png"), bytes: 3,
    digest: `sha256:${"d".repeat(64)}`, diagnostics: [], viewports: V7_VISUAL_VIEWPORTS }; },
    async inspect(): Promise<never> { throw new Error("unused"); } };
  const expressive = new AsaCommandService(localAuthorizationContext(), reader, revisions, { preview, registerMode: "active", expressiveAuthorized: true });
  const expressiveDraft = await expressive.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id, qualityTier: "expressive" });
  assert.equal(expressiveDraft.qualityTier, "expressive");
  await assert.rejects(() => expressive.commitDraft(), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_EXPRESSIVE_EVIDENCE_REQUIRED");
  await expressive.previewPage();
  const expressiveRun = await expressive.commitDraft();
  assert.deepEqual((await expressive.preparePublish({ runId: expressiveRun.runId })).blockers, []);
  assert.equal((await revisions.get(expressiveRun.runId))?.provenance.qualityTier, "expressive");
});

test("immutable Workbench runs reject inconsistent writes and verify digests on read", async () => {
  const { reader, system } = fixture();
  const revisions = new MemoryWorkbenchRevisionStore();
  const service = new AsaCommandService(localAuthorizationContext(), reader, revisions);
  await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  const committed = await service.commitDraft();
  revisions.revisions.get(committed.runId)!.renderedHtml = "tampered";
  await assert.rejects(() => revisions.get(committed.runId), WorkbenchRevisionIntegrityError);

  const document = (await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id }).catch(() => null));
  assert.equal(document, null, "the committed session cannot silently reopen over a corrupt active run");
  const raw = revisions.revisions.get(committed.runId)!;
  raw.renderedHtml = "restored";
  raw.renderedDigest = `sha256:${createHash("sha256").update(raw.renderedHtml).digest("hex")}`;
  assert.equal((await revisions.get(committed.runId))?.runId, committed.runId);
});

test("Workbench creation resolves an identity and persists a governed seed page", async () => {
  const { reader } = fixture();
  let committed: Parameters<NonNullable<AsaWorkbenchReader["commit"]>>[0] | undefined;
  const writable: AsaWorkbenchReader = { ...reader, async commit(input) {
    committed = input;
    return { id: "new-system", vibeId: null, prompt: input.prompt, archetypeId: input.archetypeId, ds: input.ds,
      assets: [], pages: [], createdAt: new Date(0) };
  } };
  const service = new AsaCommandService(localAuthorizationContext(), writable, new MemoryWorkbenchRevisionStore());
  const created = await service.createSystem({ prompt: "An editorial field guide for alpine plants", archetypeId: "swiss-modernist", title: "Field guide" });
  assert.equal(created.id, "new-system");
  assert.equal(committed?.seedTitle, "Field guide");
  assert.match(committed?.seedHtml ?? "", /<!doctype html>/i);
});

test("compare-and-swap prevents a stale MCP session from replacing a newer run", async () => {
  const { reader, system } = fixture();
  const revisions = new MemoryWorkbenchRevisionStore();
  const a = new AsaCommandService(localAuthorizationContext({ name: "a" }), reader, revisions);
  const b = new AsaCommandService(localAuthorizationContext({ name: "b" }), reader, revisions);
  await a.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  await b.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  await a.commitDraft();
  await assert.rejects(() => b.commitDraft(), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_STALE_BASE_RUN");
});

test("a new MCP session rehydrates the authoritative PageDocument from immutable history", async () => {
  const { reader, system } = fixture(); const revisions = new MemoryWorkbenchRevisionStore();
  const first = new AsaCommandService(localAuthorizationContext({ name: "first" }), reader, revisions);
  const opened = await first.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  const hero = opened.document.nodes.find((node) => node.component === "Hero")!;
  first.apply({ type: "setProps", nodeId: hero.id, props: { headline: "Durable across sessions" } });
  const committed = await first.commitDraft(); first.close();
  const restarted = new AsaCommandService(localAuthorizationContext({ name: "restarted" }), reader, revisions);
  const rehydrated = await restarted.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  assert.equal(rehydrated.baseRunId, committed.runId);
  assert.equal((rehydrated.document.nodes.find((node) => node.id === hero.id)!.props as { headline: string }).headline, "Durable across sessions");
});

test("scope checks happen in the command layer, independent of transport", async () => {
  const { reader, system } = fixture();
  const service = new AsaCommandService({ tenantId: "t", userId: "u", scopes: new Set(["asa:read"]), client: { name: "reader" } }, reader, new MemoryWorkbenchRevisionStore());
  await assert.rejects(() => service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id }), /Scope asa:author is required/);
  assert.equal((await service.listSystems()).length, 1);
});

test("visual commands enforce bounded calls and invalidate a draft after two capture failures", async () => {
  const { reader, system } = fixture();
  let calls = 0;
  const preview = {
    async preview() { calls += 1; if (calls <= 2) throw new Error("chromium unavailable"); throw new Error("must not retry invalid draft"); },
    async inspect() { throw new Error("unused"); },
  };
  const service = new AsaCommandService(localAuthorizationContext(), reader, new MemoryWorkbenchRevisionStore(), { preview });
  await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  await assert.rejects(() => service.previewPage(), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_CAPTURE_RETRYABLE" && error.details !== undefined);
  await assert.rejects(() => service.previewPage(), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_CAPTURE_FAILED");
  await assert.rejects(() => service.previewPage(), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_NO_ACTIVE_DRAFT");
  assert.equal(calls, 2);
});

test("visual cancellation propagates through commands without counting as capture failure", async () => {
  const { reader, system } = fixture();
  let receivedSignal: AbortSignal | undefined;
  const preview = {
    async preview(_html: string, signal?: AbortSignal): Promise<never> {
      receivedSignal = signal;
      if (!signal?.aborted) await new Promise<void>((resolve) => signal?.addEventListener("abort", () => resolve(), { once: true }));
      throw new V7PreviewCancelledError();
    },
    async inspect(): Promise<never> { throw new Error("unused"); },
  };
  const service = new AsaCommandService(localAuthorizationContext(), reader, new MemoryWorkbenchRevisionStore(), { preview });
  await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  const controller = new AbortController();
  const pending = service.previewPage(controller.signal);
  controller.abort();
  await assert.rejects(pending, (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_CANCELLED");
  assert.equal(receivedSignal, controller.signal);
  assert.equal(service.getDocument().consecutiveCaptureFailures, 0);
  assert.equal(service.getDocument().state, "active");
});

test("a concurrent mutation cannot bind stale preview evidence to a newer document", async () => {
  const { reader, system } = fixture();
  let captureStarted!: () => void; let finishCapture!: () => void;
  const started = new Promise<void>((resolve) => { captureStarted = resolve; });
  const finish = new Promise<void>((resolve) => { finishCapture = resolve; });
  const preview = { async preview() { captureStarted(); await finish; return { mimeType: "image/png" as const,
    image: Buffer.from("png"), bytes: 3, digest: `sha256:${"b".repeat(64)}`, diagnostics: [], viewports: V7_VISUAL_VIEWPORTS }; },
    async inspect(): Promise<never> { throw new Error("unused"); } };
  const service = new AsaCommandService(localAuthorizationContext(), reader, new MemoryWorkbenchRevisionStore(), { preview });
  const draft = await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  const pending = service.previewPage();
  await started;
  const hero = draft.document.nodes.find((node) => node.component === "Hero")!;
  service.apply({ type: "setProps", nodeId: hero.id, props: { headline: "Changed during capture" } });
  finishCapture();
  await assert.rejects(pending, (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_DRAFT_CHANGED_DURING_CAPTURE");
  assert.equal(service.getDocument().previewEvidence, undefined);
  assert.equal(service.getDocument().consecutiveCaptureFailures, 0);
});

test("candidate orchestration isolates drafts, rejects duplicates, and locks refinement to the winner", async () => {
  const { reader, system } = fixture();
  const revisions = new MemoryWorkbenchRevisionStore();
  let previewIndex = 0;
  const preview = { async preview() { previewIndex += 1; return { mimeType: "image/png" as const, image: Buffer.from("png"), bytes: 3,
    digest: `sha256:${String(previewIndex).padStart(64, "0")}`, diagnostics: [], viewports: V7_VISUAL_VIEWPORTS }; },
    async inspect() { throw new Error("unused"); } };
  const service = new AsaCommandService(localAuthorizationContext({ name: "visual-client" }), reader, revisions,
    { preview, registerMode: "active", expressiveAuthorized: true });
  const base = await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  const set = service.createCandidateSet({ count: 3 });
  const evidence = new Map<string, string>();
  evidence.set(set.candidateIds[0]!, (await service.previewPage()).digest);
  service.selectCandidate({ candidateId: set.candidateIds[1]! });
  service.apply({ type: "moveNode", nodeId: base.document.nodes[1]!.id, index: 2 });
  evidence.set(set.candidateIds[1]!, (await service.previewPage()).digest);
  service.selectCandidate({ candidateId: set.candidateIds[2]! });
  service.apply({ type: "moveNode", nodeId: base.document.nodes[3]!.id, index: 1 });
  evidence.set(set.candidateIds[2]!, (await service.previewPage()).digest);
  const ranked = service.rankCandidates({ judgements: set.candidateIds.map((candidateId, index) => ({ candidateId, score: 80 + index, previewDigest: evidence.get(candidateId)! })), usage: { inputTokens: 1200 } });
  assert.equal(ranked.ranking.length, 3);
  assert.equal(ranked.usage.priced, false, "missing price is unpriced, never zero-cost");
  service.promoteCandidate({ candidateId: ranked.ranking[0]! });
  assert.throws(() => service.selectCandidate({ candidateId: ranked.ranking[1]! }), /Only the promoted winner/);
  assert.throws(() => service.promoteCandidate({ candidateId: ranked.ranking[1]! }), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_CANDIDATE_LOCKED");
  assert.throws(() => service.rankCandidates({ judgements: [] }), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_CANDIDATE_LOCKED");
  const committed = await service.commitDraft();
  const prepared = await service.preparePublish({ runId: committed.runId });
  assert.deepEqual(prepared.blockers, []);
  assert.ok(prepared.confirmationToken);
  await service.publishRun({ runId: committed.runId, preparedDigest: prepared.digest, confirmationToken: prepared.confirmationToken! });
  assert.equal(await revisions.publishedRun(system.pages[0]!.id), committed.runId);
});

test("a mutation invalidates visual evidence captured for the previous document", async () => {
  const { reader, system } = fixture();
  const preview = { async preview() { return { mimeType: "image/png" as const, image: Buffer.from("png"), bytes: 3,
    digest: `sha256:${"a".repeat(64)}`, diagnostics: [], viewports: V7_VISUAL_VIEWPORTS }; },
    async inspect() { throw new Error("unused"); } };
  const service = new AsaCommandService(localAuthorizationContext(), reader, new MemoryWorkbenchRevisionStore(), { preview });
  const draft = await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  await service.previewPage();
  assert.ok(service.getDocument().previewEvidence);
  service.apply({ type: "setProps", nodeId: draft.document.nodes[0]!.id, props: {} });
  assert.equal(service.getDocument().previewEvidence, undefined);
});

test("MCP drafts defer whole-page completeness but retain atomic mutation batches", async () => {
  const { reader, system } = fixture();
  const service = new AsaCommandService(localAuthorizationContext(), reader, new MemoryWorkbenchRevisionStore());
  const draft = await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  const [first, second] = draft.document.nodes;
  const batched = service.applyBatch([
    { type: "setProps", nodeId: first!.id, props: {} },
    { type: "setProps", nodeId: second!.id, props: {} },
  ]);
  assert.equal(batched.operationProvenance.length, 2);

  const incomplete = await service.commitBlueprint({ sections: ["Navbar", "Footer"] });
  assert.equal(incomplete.state, "active");
  assert.ok(incomplete.warnings.some((item) => item.code === "V7_DISTINCTIVENESS_GATE_FAILED"));
  assert.equal(service.validateDraft().valid, false, "the same deferred relationship remains a hard commit gate");
  await assert.rejects(() => service.commitDraft(), (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_DRAFT_INVALID");
});

test("discard is idempotent and never rewrites committed state", async () => {
  const { reader, system } = fixture(); const revisions = new MemoryWorkbenchRevisionStore();
  const service = new AsaCommandService(localAuthorizationContext(), reader, revisions);
  await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  assert.deepEqual(service.discardDraft(), { discarded: true });
  assert.deepEqual(service.discardDraft(), { discarded: true });
  assert.equal(await revisions.activeRun(system.pages[0]!.id), null);
});

test("asset revisions re-render edited IR before persisting an immutable sidecar", async () => {
  const { reader, system } = fixture();
  system.assets.push({ id: "asset-vector", systemId: system.id, slot: "logo", tool: "sanji", status: "ready",
    source: JSON.stringify({ palette: { accent: "#112233" }, layers: [] }), renderedPath: "/logo.svg",
    tokensConsumed: ["color.accent"], error: null, updatedAt: new Date(0) });
  const mutableReader: AsaWorkbenchReader = { async get(id) { return id === system.id ? structuredClone(system) : null; },
    async list() { return [{ id: system.id, prompt: system.prompt, archetypeId: system.archetypeId, createdAt: system.createdAt }]; } };
  const assets = new MemoryAssetRevisionStore();
  const assetArtifacts = new MemoryAssetArtifactStore();
  let renderedSource: Record<string, unknown> | undefined;
  const service = new AsaCommandService(localAuthorizationContext(), mutableReader, new MemoryWorkbenchRevisionStore(), {
    assets, assetArtifacts, async renderAssetSource({ source }) { renderedSource = source; return {
      bytes: "<svg xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M0 0\"/></svg>", mimeType: "image/svg+xml" }; },
  });
  const revision = await service.reviseAsset({ systemId: system.id, assetId: "asset-vector", baseRevision: null,
    operation: { type: "setPalette", palette: { accent: "#445566" } } });
  assert.deepEqual(renderedSource?.palette, { accent: "#445566" });
  assert.match(revision.renderedDigest, /^sha256:[a-f0-9]{64}$/);
  assert.ok(revision.renderedArtifact);
  assert.equal((await assetArtifacts.read({ tenantId: "default", systemId: system.id, assetId: "asset-vector",
    artifact: revision.renderedArtifact!, expectedDigest: revision.renderedDigest })).toString(),
  "<svg xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M0 0\"/></svg>");
  assert.equal((await assets.get("asset-vector", 1))?.parentRevision, null);
});

test("asset revision command certifies ASCII GIF and Scopper MP4 signatures by producing tool", async () => {
  const { reader, system } = fixture();
  system.assets.push(
    { id: "asset-ascii", systemId: system.id, slot: "illustration:0", tool: "ascii", status: "ready",
      source: JSON.stringify({ kind: "ascii", text: "SIGNAL", effect: "glitch" }), renderedPath: "/vibes/system/ascii.gif",
      tokensConsumed: [], error: null, updatedAt: new Date(0) },
    { id: "asset-scopper", systemId: system.id, slot: "hero", tool: "scopper", status: "ready",
      source: JSON.stringify({ kind: "scopper", spec: {} }), renderedPath: "/vibes/system/motion.mp4",
      tokensConsumed: [], error: null, updatedAt: new Date(0) },
  );
  const revisions = new MemoryAssetRevisionStore(); const artifacts = new MemoryAssetArtifactStore();
  const service = new AsaCommandService(localAuthorizationContext(), reader, new MemoryWorkbenchRevisionStore(), {
    assets: revisions, assetArtifacts: artifacts, async renderAssetSource({ asset }) {
      if (asset.tool === "ascii") return { bytes: Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(16)]), mimeType: "image/gif" };
      return { bytes: Buffer.concat([Buffer.alloc(4), Buffer.from("ftyp"), Buffer.alloc(16)]), mimeType: "video/mp4" };
    },
  });
  const ascii = await service.reviseAsset({ systemId: system.id, assetId: "asset-ascii", baseRevision: null,
    operation: { type: "bindTokens", tokens: ["color.accent"] } });
  const motion = await service.reviseAsset({ systemId: system.id, assetId: "asset-scopper", baseRevision: null,
    operation: { type: "bindTokens", tokens: ["motion.duration"] } });
  assert.equal(ascii.renderedArtifact?.mimeType, "image/gif");
  assert.equal(motion.renderedArtifact?.mimeType, "video/mp4");

  const wrongTool = new AsaCommandService(localAuthorizationContext(), reader, new MemoryWorkbenchRevisionStore(), {
    assets: new MemoryAssetRevisionStore(), assetArtifacts: new MemoryAssetArtifactStore(),
    async renderAssetSource() { return { bytes: Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(8)]), mimeType: "image/gif" }; },
  });
  await assert.rejects(() => wrongTool.reviseAsset({ systemId: system.id, assetId: "asset-scopper", baseRevision: null,
    operation: { type: "bindTokens", tokens: [] } }),
  (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_ASSET_RENDER_UNCERTIFIED");
});

test("asset bindings are authorized against the active Workbench and immutable revision", async () => {
  const { reader, system } = fixture();
  const assetId = "123e4567-e89b-42d3-a456-426614174000";
  system.assets.push({ id: assetId, systemId: system.id, slot: "hero", tool: "picasso", status: "ready",
    source: JSON.stringify({ layers: [] }), renderedPath: `/vibes/${system.id}/hero.svg`,
    tokensConsumed: [], error: null, updatedAt: new Date(0) });
  const revisions = new MemoryAssetRevisionStore();
  const artifactStore = new MemoryAssetArtifactStore();
  const artifactBytes = Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"10\" height=\"10\"/></svg>");
  const artifactDigest = `sha256:${createHash("sha256").update(artifactBytes).digest("hex")}`;
  const renderedArtifact = await artifactStore.put({ tenantId: "default", systemId: system.id, assetId,
    digest: artifactDigest, mimeType: "image/svg+xml", bytes: artifactBytes });
  await revisions.revise({ assetId, systemId: system.id, baseRevision: null,
    source: { layers: [], crop: { x: 0.25, y: 0.1, width: 0.5, height: 0.25 }, focalPoint: { x: 0.75, y: 0.25 },
      mask: { kind: "ellipse", cx: 0.5, cy: 0.5, rx: 0.45, ry: 0.4 } },
    renderedDigest: artifactDigest, renderedArtifact, provenance: { mode: "test" } });
  let renderedHtml = "";
  const preview = { async preview(html: string) { renderedHtml = html; return { mimeType: "image/png" as const,
    image: Buffer.from("png"), bytes: 3, digest: `sha256:${"c".repeat(64)}`, diagnostics: [], viewports: V7_VISUAL_VIEWPORTS }; },
    async inspect(): Promise<never> { throw new Error("unused"); } };
  const service = new AsaCommandService(localAuthorizationContext(), reader, new MemoryWorkbenchRevisionStore(), {
    assets: revisions, assetArtifacts: artifactStore, preview,
  });
  const draft = await service.beginDraft({ systemId: system.id, pageId: system.pages[0]!.id });
  const hero = draft.document.nodes.find((node) => node.component === "Hero")!;

  assert.throws(() => service.apply({ type: "bindAsset", nodeId: hero.id, slot: "media",
    binding: { assetId: "asset_from_another_system", revision: 1, alt: "Foreign artwork" } }),
  (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_ASSET_PROVENANCE");
  assert.throws(() => service.apply({ type: "bindAsset", nodeId: hero.id, slot: "media",
    binding: { assetId, revision: 2, alt: "Missing revision" } }),
  (error: unknown) => error instanceof AsaCommandError && error.code === "ASA_ASSET_REVISION_MISSING");
  assert.equal(service.getDocument().operationProvenance.length, 0, "rejected bindings do not mutate the draft");

  const accepted = service.apply({ type: "bindAsset", nodeId: hero.id, slot: "media",
    binding: { assetId, revision: 1, alt: "A governed vector field" } });
  assert.equal(accepted.document.nodes.find((node) => node.id === hero.id)?.bindings?.assets?.media?.revision, 1);
  await service.previewPage();
  assert.match(renderedHtml, /data:image\/svg\+xml;base64,/);
  assert.match(renderedHtml, /object-position:75% 25%/, "revision focal-point metadata reaches the rendered binding");
  assert.match(renderedHtml, /data-asa-media-ratio="2"/, "revision crop aspect shapes the governed media frame");
  assert.match(renderedHtml, /clip-path:ellipse\(45% 40% at 50% 50%\)/, "revision mask geometry reaches the rendered binding");
  assert.doesNotMatch(renderedHtml, /\/vibes\//, "revisioned rendering embeds the verified immutable bytes, not the mutable legacy path");
  artifactStore.objects.delete(renderedArtifact.objectKey);
  await assert.rejects(() => service.previewPage(), (error: unknown) => error instanceof AsaCommandError &&
    error.code === "ASA_CAPTURE_RETRYABLE" && (error.details as { causeCode?: string }).causeCode === "ASA_ASSET_ARTIFACT_INTEGRITY");
});
