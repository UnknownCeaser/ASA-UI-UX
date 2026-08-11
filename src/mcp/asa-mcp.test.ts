import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CreateMessageRequestSchema, ResourceListChangedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import { createAsaMcpServer, expressiveClientAllowlist, expressiveClientCertificationKey, listIdentities, resolveIdentityFile, renderAsciiInIdentity } from "./asa-mcp.js";
import { AsaCommandService, localAuthorizationContext } from "../core/commands/asa-command-service.js";
import { MemoryWorkbenchRevisionStore } from "../core/workbench/revisions.js";
import { getArchetype } from "../core/archetypes/index.js";
import { resolveDesignSystem } from "../core/design-system/resolve.js";
import type { WorkbenchSystem } from "../core/workbench/types.js";
import { V7PreviewCancelledError } from "../core/v7/preview-service.js";

test("expressive client certification allowlist is explicit and never accepts a wildcard", () => {
  assert.deepEqual([...expressiveClientAllowlist(" Codex-CLI@0.144.1, claude-code, *@1, gemini-cli@*, ")], ["codex-cli@0.144.1"]);
  assert.equal(expressiveClientCertificationKey({ name: "Codex-CLI", version: "0.144.1" }), "codex-cli@0.144.1");
  assert.equal(expressiveClientCertificationKey({ name: "codex-cli" }), null);
});

test("listIdentities returns all identities with id/name/description", () => {
  const ids = listIdentities();
  assert.ok(ids.length >= 20, "the full taxonomy");
  assert.ok(ids.every((i) => i.id && i.name && i.description));
  assert.ok(ids.some((i) => i.id === "swiss-modernist"));
});

test("resolveIdentityFile returns DTCG + DESIGN.md; unknown id throws", () => {
  const r = resolveIdentityFile("fantasy-mythic", "a game site");
  const ext = (r.dtcg as { $extensions: { "com.asa.designSystem": { id: string } } }).$extensions["com.asa.designSystem"];
  assert.ok(ext.id, "dtcg carries the asa identity extension");
  assert.match(r.designMd, /## 2\. Color Palette/);
  assert.throws(() => resolveIdentityFile("nope"), /unknown identity/);
});

test("renderAsciiInIdentity drives the bench engine → an ascii fragment", async () => {
  const frag = await renderAsciiInIdentity({ archetypeId: "swiss-modernist", cols: 40 });
  assert.ok(frag.startsWith("<pre") || frag.startsWith("<img"), "an ascii-art fragment in the identity palette");
});

test("an MCP client can list + call ASA tools and read identity resources (end-to-end)", async () => {
  const server = createAsaMcpServer();
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  try {
    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name);
    assert.ok(
      names.includes("asa_resolve_identity") && names.includes("asa_list_identities") && names.includes("asa_render_ascii_art"),
      "all three ASA tools are advertised",
    );

    const res = await client.callTool({ name: "asa_resolve_identity", arguments: { archetypeId: "swiss-modernist" } });
    const text = (res.content as Array<{ type: string; text: string }>)[0]!.text;
    assert.match(text, /DESIGN\.md/, "returns the human view");
    assert.match(text, /com\.asa\.designSystem/, "returns the DTCG tokens");

    const resources = await client.listResources();
    assert.ok(resources.resources.some((r) => r.uri === "asa://identity/swiss-modernist"), "identities exposed as resources");
    const read = await client.readResource({ uri: "asa://identity/swiss-modernist" });
    assert.match((read.contents as Array<{ text: string }>)[0]!.text, /com\.asa\.designSystem/, "resource is the DTCG identity");

    // The archetype SKILL FILE view: frontmatter machine axes + the prose dossier (or the terse fallback).
    assert.ok(resources.resources.some((r) => r.uri === "asa://archetype/swiss-modernist"), "archetypes exposed as skill files");
    const skill = await client.readResource({ uri: "asa://archetype/swiss-modernist" });
    const skillText = (skill.contents as Array<{ text: string }>)[0]!.text;
    assert.match(skillText, /^---\nid: swiss-modernist\n/, "starts with frontmatter");
    assert.match(skillText, /colorMood: swiss-signal/, "carries the machine axes");
  } finally {
    await client.close();
    await server.close();
  }
});

test("compatibility tools, skill selection, and identity resources require asa:read", async () => {
  const commands = new AsaCommandService({ tenantId: "tenant", userId: "user", scopes: new Set(), client: { name: "no-scope" } }, {
    async get() { return null; }, async list() { return []; },
  }, new MemoryWorkbenchRevisionStore());
  const server = createAsaMcpServer({ commands }); const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "no-scope", version: "1" }); await Promise.all([server.connect(serverT), client.connect(clientT)]);
  try {
    for (const request of [
      { name: "asa_list_identities", arguments: {} },
      { name: "asa_select_skills", arguments: { brief: "A restrained editorial archive." } },
    ]) {
      const result = await client.callTool(request);
      assert.equal(result.isError, true);
      assert.equal((result.structuredContent as { code: string }).code, "ASA_SCOPE_REQUIRED");
    }
    await assert.rejects(client.readResource({ uri: "asa://identity/swiss-modernist" }), /asa:read/);
  } finally { await client.close(); await server.close(); }
});

test("resource discovery paginates large Workbench collections without duplicates", async () => {
  const archetype = getArchetype("swiss-modernist")!;
  const ds = resolveDesignSystem(archetype, { id: "ds_pagination" });
  const systems = Array.from({ length: 51 }, (_, index): WorkbenchSystem => ({ id: `system-${index}`, vibeId: null,
    prompt: `Archive ${index}`, archetypeId: archetype.id, ds, assets: [], createdAt: new Date(index),
    pages: [{ id: `page-${index}`, systemId: `system-${index}`, idx: 0, title: "Home", html: "legacy",
      docRef: null, activeV7RunId: null, createdAt: new Date(index) }] }));
  const commands = new AsaCommandService(localAuthorizationContext(), {
    async get(id) { return structuredClone(systems.find((system) => system.id === id) ?? null); },
    async list() { return systems.map((system) => ({ id: system.id, prompt: system.prompt, archetypeId: system.archetypeId, createdAt: system.createdAt })); },
  }, new MemoryWorkbenchRevisionStore());
  const server = createAsaMcpServer({ commands }); const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "pagination-client", version: "1" }); await Promise.all([server.connect(serverT), client.connect(clientT)]);
  try {
    const uris: string[] = []; let cursor: string | undefined;
    do {
      const page = await client.listResources(cursor ? { cursor } : {});
      assert.ok(page.resources.length <= 100); uris.push(...page.resources.map((resource) => resource.uri)); cursor = page.nextCursor;
    } while (cursor);
    assert.equal(new Set(uris).size, uris.length);
    assert.ok(uris.includes("asa://pages/page-50"));
  } finally { await client.close(); await server.close(); }
});

test("MCP exposes the command-backed V7 draft lifecycle, structured results, resources, and prompts", async () => {
  const archetype = getArchetype("swiss-modernist")!;
  const system: WorkbenchSystem = {
    id: "11111111-1111-4111-8111-111111111111", vibeId: null,
    prompt: "Create a marketing site for Northstar, a research archive for careful teams.",
    archetypeId: archetype.id, ds: resolveDesignSystem(archetype, { id: "ds_mcp" }), assets: [], createdAt: new Date(0),
    pages: [{ id: "22222222-2222-4222-8222-222222222222", systemId: "11111111-1111-4111-8111-111111111111",
      idx: 0, title: "Home", html: "legacy", docRef: null, activeV7RunId: null, createdAt: new Date(0) }],
  };
  const commands = new AsaCommandService(localAuthorizationContext({ name: "codex-test" }), {
    async get(id) { return id === system.id ? structuredClone(system) : null; },
    async list() { return [{ id: system.id, prompt: system.prompt, archetypeId: system.archetypeId, createdAt: system.createdAt }]; },
  }, new MemoryWorkbenchRevisionStore());
  const server = createAsaMcpServer({ commands });
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  let resourceListChanged!: () => void;
  const changed = new Promise<void>((resolve) => { resourceListChanged = resolve; });
  client.setNotificationHandler(ResourceListChangedNotificationSchema, () => resourceListChanged());
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  try {
    const tools = await client.listTools();
    assert.ok(tools.tools.some((tool) => tool.name === "asa_begin_draft"));
    assert.ok(tools.tools.some((tool) => tool.name === "asa_sample_candidate_set"));
    assert.ok(tools.tools.some((tool) => tool.name === "asa_activate_run"));
    assert.equal(tools.tools.find((tool) => tool.name === "asa_get_document")?.annotations?.readOnlyHint, true);
    assert.deepEqual((tools.tools.find((tool) => tool.name === "asa_begin_draft")?.inputSchema.properties?.qualityTier as { enum?: string[] }).enum,
      ["governed", "expressive"]);
    const assetOperation = tools.tools.find((tool) => tool.name === "asa_revise_asset")?.inputSchema.properties?.operation as { oneOf?: Array<{ properties?: { type?: { const?: string } } }> };
    assert.deepEqual(assetOperation.oneOf?.map((schema) => schema.properties?.type?.const),
      ["setPalette", "setCrop", "setFocalPoint", "setMask", "setGeometry", "bindTokens", "regenerateRegions", "replaceRegions", "replaceLayers"]);
    const marks = tools.tools.find((tool) => tool.name === "asa_set_marks")?.inputSchema.properties?.marks as { additionalProperties?: boolean; properties?: Record<string, unknown> };
    assert.equal(marks.additionalProperties, false, "marks advertise their closed vocabulary");
    assert.deepEqual(Object.keys(marks.properties ?? {}), ["edge", "surface", "seam", "emphasis", "scroll"]);
    const composition = tools.tools.find((tool) => tool.name === "asa_set_composition")?.inputSchema.properties?.composition as { anyOf?: Array<{ additionalProperties?: boolean }> };
    assert.equal(composition.anyOf?.[0]?.additionalProperties, false, "composition is a bounded record rather than an arbitrary object");
    const artistry = tools.tools.find((tool) => tool.name === "asa_set_artistry_intent")?.inputSchema.properties?.artistry as { properties?: { escapeHatch?: { properties?: Record<string, unknown> } } };
    assert.equal(Object.prototype.hasOwnProperty.call(artistry.properties?.escapeHatch?.properties ?? {}, "authored"), false,
      "public artistry schema cannot carry raw HTML/CSS fragments");
    const begun = await client.callTool({ name: "asa_begin_draft", arguments: { systemId: system.id, pageId: system.pages[0]!.id } });
    assert.equal(begun.isError, undefined);
    assert.equal(typeof begun.structuredContent, "object");
    assert.equal((begun.structuredContent as { qualityTier: string }).qualityTier, "governed");
    assert.equal((begun.structuredContent as { accepted: boolean }).accepted, true);
    assert.equal((begun.structuredContent as { revisionIdentifiers: { draftId: string } }).revisionIdentifiers.draftId,
      (begun.structuredContent as { draftId: string }).draftId);
    const rawEscape = await client.callTool({ name: "asa_set_artistry_intent", arguments: { artistry: {
      thesis: "A deliberately long authored thesis that satisfies the document contract.",
      tensionPair: ["order", "energy"], signatureMoveId: "offset-rule", evidenceNodeIds: ["hero", "footer"],
      escapeHatch: { targetNodeId: "hero", fallbackNodeId: "footer", justification: "A deliberately long justification for the escape.",
        authored: { html: "<div>unsafe boundary</div>", css: ".x{}" } },
    } } });
    assert.equal(rawEscape.isError, true);
    assert.equal((rawEscape.structuredContent as { code: string }).code, "ASA_MCP_RAW_CONTENT_FORBIDDEN");
    const malformedMarks = await client.callTool({ name: "asa_set_marks", arguments: {
      nodeId: "hero", marks: { edge: "invented", css: "position:fixed" }, surprise: true,
    } });
    assert.equal(malformedMarks.isError, true);
    assert.equal((malformedMarks.structuredContent as { code: string }).code, "ASA_MCP_INPUT_INVALID");
    assert.equal((malformedMarks.structuredContent as { accepted: boolean }).accepted, false);
    assert.deepEqual(((malformedMarks.structuredContent as { details: { issues: Array<{ path: string }> } }).details.issues)
      .map((issue) => issue.path), ["$/marks/edge", "$/marks/css", "$/surprise"]);
    const validated = await client.callTool({ name: "asa_validate_draft", arguments: {} });
    assert.equal((validated.structuredContent as { valid: boolean }).valid, true);
    const committed = await client.callTool({ name: "asa_commit_draft", arguments: {} });
    assert.match((committed.structuredContent as { runId: string }).runId, /^mcp_/);
    assert.equal((committed.structuredContent as { accepted: boolean }).accepted, true);
    assert.equal((committed.structuredContent as { revisionIdentifiers: { runId: string } }).revisionIdentifiers.runId,
      (committed.structuredContent as { runId: string }).runId);
    assert.ok(Array.isArray((committed.structuredContent as { diagnostics: unknown[] }).diagnostics));
    assert.ok(Array.isArray((committed.structuredContent as { operationProvenance: unknown[] }).operationProvenance));
    assert.equal((await commands.getRun((committed.structuredContent as { runId: string }).runId)).clientIdentity.name, "test");
    await changed;
    const sampling = await client.callTool({ name: "asa_sample_candidate_set", arguments: { count: 3 } });
    assert.equal(sampling.isError, true);
    assert.equal((sampling.structuredContent as { code: string }).code, "ASA_SAMPLING_UNAVAILABLE");
    const resources = await client.listResources();
    assert.ok(resources.resources.some((resource) => resource.uri === `asa://systems/${system.id}/design-system`));
    assert.ok(resources.resources.some((resource) => resource.uri === `asa://pages/${system.pages[0]!.id}/runs/${(committed.structuredContent as { runId: string }).runId}`));
    const promptList = await client.listPrompts();
    assert.ok(promptList.prompts.some((prompt) => prompt.name === "start-expressive-design"));
  } finally {
    await client.close();
    await server.close();
  }
});

test("tool-capable client sampling receives three independent fresh candidate contexts", async () => {
  const archetype = getArchetype("swiss-modernist")!;
  const system: WorkbenchSystem = { id: "33333333-3333-4333-8333-333333333333", vibeId: null,
    prompt: "Create a distinctive research archive landing page.", archetypeId: archetype.id,
    ds: resolveDesignSystem(archetype, { id: "ds_sampling" }), assets: [], createdAt: new Date(0),
    pages: [{ id: "44444444-4444-4444-8444-444444444444", systemId: "33333333-3333-4333-8333-333333333333",
      idx: 0, title: "Home", html: "legacy", docRef: null, activeV7RunId: null, createdAt: new Date(0) }] };
  const commands = new AsaCommandService(localAuthorizationContext({ name: "sampling-test" }), {
    async get(id) { return id === system.id ? structuredClone(system) : null; },
    async list() { return [{ id: system.id, prompt: system.prompt, archetypeId: system.archetypeId, createdAt: system.createdAt }]; },
  }, new MemoryWorkbenchRevisionStore());
  const server = createAsaMcpServer({ commands });
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "sampling-client", version: "1.0.0" }, { capabilities: { sampling: { tools: {} } } });
  const contextSizes: number[] = [];
  let activeRequests = 0;
  let maximumConcurrency = 0;
  let requestCount = 0;
  let release!: () => void;
  const allStarted = new Promise<void>((resolve) => { release = resolve; });
  client.setRequestHandler(CreateMessageRequestSchema, async (request) => {
    contextSizes.push(request.params.messages.length);
    requestCount += 1; activeRequests += 1; maximumConcurrency = Math.max(maximumConcurrency, activeRequests);
    if (requestCount === 3) release();
    await Promise.race([allStarted, new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error("sampling fanout was sequential")), 1000))]);
    activeRequests -= 1;
    return { model: "fake-visual-model", role: "assistant", stopReason: "endTurn", _meta: { usage: { inputTokens: 10, outputTokens: 5, costUsd: 0.01 } },
      content: { type: "text", text: "candidate complete" } };
  });
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  const previousCertifiedClients = process.env["ASA_MCP_EXPRESSIVE_CLIENTS"];
  try {
    process.env["ASA_MCP_EXPRESSIVE_CLIENTS"] = "sampling-client";
    const expressive = await client.callTool({ name: "asa_begin_draft", arguments: {
      systemId: system.id, pageId: system.pages[0]!.id, qualityTier: "expressive",
    } });
    assert.equal(expressive.isError, true, "sampling tools alone do not certify the sampled model for image review");
    assert.equal((expressive.structuredContent as { code: string }).code, "ASA_EXPRESSIVE_CLIENT_UNCERTIFIED");
    process.env["ASA_MCP_EXPRESSIVE_CLIENTS"] = "sampling-client@1.0.0";
    await client.callTool({ name: "asa_begin_draft", arguments: { systemId: system.id, pageId: system.pages[0]!.id } });
    const sampled = await client.callTool({ name: "asa_sample_candidate_set", arguments: { count: 3, maxTurns: 2 } });
    assert.equal(sampled.isError, undefined);
    assert.deepEqual(contextSizes, [1, 1, 1], "no sibling candidate transcript leaks into another sampling context");
    assert.equal(maximumConcurrency, 3, "all independent sampling contexts are in flight concurrently");
    assert.equal((sampled.structuredContent as { completed: unknown[] }).completed.length, 3);
    assert.deepEqual((sampled.structuredContent as { usage: unknown }).usage,
      { inputTokens: 30, outputTokens: 15, costUsd: 0.03, priced: true });
  } finally {
    if (previousCertifiedClients === undefined) delete process.env["ASA_MCP_EXPRESSIVE_CLIENTS"];
    else process.env["ASA_MCP_EXPRESSIVE_CLIENTS"] = previousCertifiedClients;
    await client.close();
    await server.close();
  }
});

test("MCP cancellation reaches an in-flight visual capture without invalidating the draft", async () => {
  const archetype = getArchetype("swiss-modernist")!;
  const system: WorkbenchSystem = { id: "55555555-5555-4555-8555-555555555555", vibeId: null,
    prompt: "Create a marketing site for a research archive.", archetypeId: archetype.id,
    ds: resolveDesignSystem(archetype, { id: "ds_cancel" }), assets: [], createdAt: new Date(0),
    pages: [{ id: "66666666-6666-4666-8666-666666666666", systemId: "55555555-5555-4555-8555-555555555555",
      idx: 0, title: "Home", html: "legacy", docRef: null, activeV7RunId: null, createdAt: new Date(0) }] };
  let started!: () => void; const captureStarted = new Promise<void>((resolve) => { started = resolve; });
  const preview = { async preview(_html: string, signal?: AbortSignal): Promise<never> {
    started(); if (!signal?.aborted) await new Promise<void>((resolve) => signal?.addEventListener("abort", () => resolve(), { once: true }));
    throw new V7PreviewCancelledError();
  }, async inspect(): Promise<never> { throw new Error("unused"); } };
  const commands = new AsaCommandService(localAuthorizationContext(), { async get(id) { return id === system.id ? structuredClone(system) : null; },
    async list() { return [{ id: system.id, prompt: system.prompt, archetypeId: system.archetypeId, createdAt: system.createdAt }]; } },
  new MemoryWorkbenchRevisionStore(), { preview });
  const server = createAsaMcpServer({ commands }); const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "cancel-client", version: "1" }); await Promise.all([server.connect(serverT), client.connect(clientT)]);
  try {
    await client.callTool({ name: "asa_begin_draft", arguments: { systemId: system.id, pageId: system.pages[0]!.id } });
    const controller = new AbortController();
    const pending = client.callTool({ name: "asa_preview_page", arguments: {} }, undefined, { signal: controller.signal });
    await captureStarted; controller.abort();
    await assert.rejects(pending);
    assert.equal(commands.getDocument().consecutiveCaptureFailures, 0);
    assert.equal(commands.getDocument().state, "active");
  } finally { await client.close(); await server.close(); }
});
