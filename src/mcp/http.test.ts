import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { generateKeyPair, SignJWT } from "jose";
import { JwtAuthVerifier } from "../auth/jwt-verifier.js";
import { MemoryWorkbenchRevisionStore } from "../core/workbench/revisions.js";
import { createAsaMcpHttpHandler, positiveIntegerSetting } from "./http.js";

function request(headers: Record<string, string> = {}, body: unknown = {}): Request {
  const normalized = new Map(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  return {
    method: "POST",
    body,
    auth: { tenantId: "tenant-test", userId: "user-test" },
    header(name: string) { return normalized.get(name.toLowerCase()); },
  } as unknown as Request;
}

function response(): Response & { statusCode: number; payload?: unknown; responseHeaders: Map<string, string> } {
  const result = {
    statusCode: 200,
    payload: undefined as unknown,
    responseHeaders: new Map<string, string>(),
    headersSent: false,
    status(code: number) { result.statusCode = code; return result; },
    json(payload: unknown) { result.payload = payload; result.headersSent = true; return result; },
    setHeader(name: string, value: string) { result.responseHeaders.set(name.toLowerCase(), value); return result; },
  };
  return result as unknown as Response & typeof result;
}

function handler(options: { allowedOrigins?: string[]; rateLimitPerMinute?: number; sessionIdleTtlMs?: number; now?: () => number } = {}) {
  return createAsaMcpHttpHandler({
    workbench: { async get() { return null; }, async list() { return []; } },
    revisions: new MemoryWorkbenchRevisionStore(),
    ...options,
  });
}

test("invalid numeric MCP settings fail safely to their defaults", () => {
  assert.equal(positiveIntegerSetting(Number.NaN, 120), 120);
  assert.equal(positiveIntegerSetting("not-a-number", 120), 120);
  assert.equal(positiveIntegerSetting("0", 120), 120);
  assert.equal(positiveIntegerSetting("25", 120), 25);
});

test("Streamable HTTP rejects an untrusted Origin before session creation", async () => {
  const res = response();
  await handler({ allowedOrigins: ["https://trusted.example"] })(
    request({ origin: "https://evil.example" }),
    res,
    (() => undefined) as NextFunction,
  );
  assert.equal(res.statusCode, 403);
});

test("Streamable HTTP requires initialization and rate-limits by principal", async () => {
  const route = handler({ rateLimitPerMinute: 1 });
  const first = response();
  await route(request(), first, (() => undefined) as NextFunction);
  assert.equal(first.statusCode, 400);

  const second = response();
  await route(request(), second, (() => undefined) as NextFunction);
  assert.equal(second.statusCode, 429);
  assert.equal(second.responseHeaders.get("retry-after"), "60");
});

test("Streamable HTTP rejects initialization against another MCP protocol version", async () => {
  const res = response();
  await handler()(request({}, { jsonrpc: "2.0", id: 1, method: "initialize", params: {
    protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "old-client", version: "1" },
  } }), res, (() => undefined) as NextFunction);
  assert.equal(res.statusCode, 400);
  assert.match(JSON.stringify(res.payload), /2025-11-25/);
});

test("real stdio and Streamable HTTP clients discover an identical MCP contract", async () => {
  const route = handler({ allowedOrigins: ["https://client.example"] });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.auth = { tenantId: req.header("x-test-tenant") ?? "tenant-parity", userId: "user-parity" }; next(); });
  app.all("/mcp", route);
  const httpServer = createServer(app);
  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(0, "127.0.0.1", () => resolve());
  });
  const address = httpServer.address();
  assert.ok(address && typeof address === "object");

  const stdioClient = new Client({ name: "stdio-parity-client", version: "1" });
  const stdioTransport = new StdioClientTransport({ command: process.execPath,
    args: ["--import", "tsx", fileURLToPath(new URL("./testing/stdio-fixture.ts", import.meta.url))] });
  const httpClient = new Client({ name: "http-parity-client", version: "1" });
  const httpTransport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${address.port}/mcp`), {
    requestInit: { headers: { Origin: "https://client.example", "x-test-tenant": "tenant-parity" } },
  });
  try {
    await Promise.all([stdioClient.connect(stdioTransport), httpClient.connect(httpTransport as never)]);
    const [stdioTools, httpTools, stdioResources, httpResources, stdioPrompts, httpPrompts] = await Promise.all([
      stdioClient.listTools(), httpClient.listTools(), stdioClient.listResources(), httpClient.listResources(),
      stdioClient.listPrompts(), httpClient.listPrompts(),
    ]);
    const names = (items: Array<{ name: string }>) => items.map((item) => item.name).sort();
    assert.deepEqual(names(stdioTools.tools), names(httpTools.tools));
    assert.deepEqual(stdioResources.resources.map((item) => item.uri).sort(), httpResources.resources.map((item) => item.uri).sort());
    assert.deepEqual(names(stdioPrompts.prompts), names(httpPrompts.prompts));
    assert.ok(stdioTools.tools.some((tool) => tool.name === "asa_preview_page"));
    assert.ok(stdioResources.resources.some((resource) => resource.uri.startsWith("asa://skills/")));
    const crossover = await fetch(`http://127.0.0.1:${address.port}/mcp`, { method: "POST", headers: {
      Origin: "https://client.example", "Content-Type": "application/json", "MCP-Session-Id": httpTransport.sessionId!,
      "MCP-Protocol-Version": "2025-11-25", "x-test-tenant": "tenant-other",
    }, body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "ping" }) });
    assert.equal(crossover.status, 404, "a valid session id cannot cross its authenticated principal");
    const unversionedDelete = await fetch(`http://127.0.0.1:${address.port}/mcp`, { method: "DELETE", headers: {
      Origin: "https://client.example", "MCP-Session-Id": httpTransport.sessionId!, "x-test-tenant": "tenant-parity",
    } });
    assert.equal(unversionedDelete.status, 400, "session termination must carry the negotiated protocol version");
  } finally {
    await Promise.allSettled([stdioClient.close(), httpClient.close()]);
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  }
});

test("Streamable HTTP expires idle sessions and disposes their draft context", async () => {
  let clock = 1_000;
  const route = handler({ allowedOrigins: ["https://client.example"], sessionIdleTtlMs: 100, now: () => clock });
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.auth = { tenantId: "tenant-expiry", userId: "user-expiry" }; next(); });
  app.all("/mcp", route);
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const address = server.address(); assert.ok(address && typeof address === "object");
  const client = new Client({ name: "expiry-client", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${address.port}/mcp`), {
    requestInit: { headers: { Origin: "https://client.example" } },
  });
  try {
    await client.connect(transport as never);
    clock += 101;
    const expired = await fetch(`http://127.0.0.1:${address.port}/mcp`, { method: "POST", headers: {
      Origin: "https://client.example", "Content-Type": "application/json", Accept: "application/json, text/event-stream",
      "MCP-Session-Id": transport.sessionId!, "MCP-Protocol-Version": "2025-11-25",
    }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) });
    assert.equal(expired.status, 404);
  } finally {
    await Promise.allSettled([client.close()]);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("the production stdio entrypoint starts with protocol-clean stdout", async () => {
  const client = new Client({ name: "entrypoint-client", version: "1" });
  const transport = new StdioClientTransport({ command: process.execPath,
    args: ["--env-file=.env", "--import", "tsx", fileURLToPath(new URL("./stdio.ts", import.meta.url))],
    cwd: fileURLToPath(new URL("../..", import.meta.url)) });
  try {
    await client.connect(transport);
    const tools = await client.listTools();
    assert.ok(tools.tools.some((tool) => tool.name === "asa_begin_draft"));
  } finally { await client.close(); }
});

test("hosted MCP honors verified OIDC scopes instead of granting author access", async () => {
  const environment = ["ASA_AUTH_MODE", "AUTH_JWKS_URL", "AUTH_ISSUER", "AUTH_AUDIENCE"] as const;
  const previous = Object.fromEntries(environment.map((key) => [key, process.env[key]]));
  process.env["ASA_AUTH_MODE"] = "jwt";
  process.env["AUTH_JWKS_URL"] = "https://issuer.example/.well-known/jwks.json";
  process.env["AUTH_ISSUER"] = "https://issuer.example";
  process.env["AUTH_AUDIENCE"] = "asa";
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const verifier = new JwtAuthVerifier({ jwksUrl: process.env["AUTH_JWKS_URL"], issuer: process.env["AUTH_ISSUER"],
    audience: process.env["AUTH_AUDIENCE"], tenantClaim: "org_id", userClaim: "sub" }, async () => publicKey);
  const token = await new SignJWT({ org_id: "tenant-oidc", scope: "asa:read" }).setProtectedHeader({ alg: "RS256" })
    .setSubject("reader-1").setIssuer(process.env["AUTH_ISSUER"]).setAudience(process.env["AUTH_AUDIENCE"]).setExpirationTime("5m").sign(privateKey);
  const app = express();
  app.use(express.json());
  app.use(async (req, res, next) => {
    const bearer = /^Bearer\s+(.+)$/i.exec(req.header("authorization") ?? "")?.[1];
    const auth = await verifier.verify({ bearer, header: (name) => req.header(name) });
    if (!auth) { res.status(401).json({ error: "authentication required" }); return; }
    req.auth = auth; next();
  });
  app.all("/mcp", handler({ allowedOrigins: ["https://client.example"] }));
  const server = createServer(app);
  try {
    await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); assert.ok(address && typeof address === "object");
    const client = new Client({ name: "oidc-client", version: "1" });
    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${address.port}/mcp`), {
      requestInit: { headers: { Origin: "https://client.example", Authorization: `Bearer ${token}` } },
    });
    try {
      await client.connect(transport as never);
      assert.deepEqual(await client.callTool({ name: "asa_list_systems", arguments: {} }).then((result) => result.isError), undefined);
      const denied = await client.callTool({ name: "asa_begin_draft", arguments: { systemId: "s", pageId: "p" } });
      assert.equal(denied.isError, true);
      assert.equal((denied.structuredContent as { code: string }).code, "ASA_SCOPE_REQUIRED");
    } finally { await client.close(); }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const key of environment) {
      const value = previous[key]; if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
