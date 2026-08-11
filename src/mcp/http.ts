import { randomUUID } from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { authConfig } from "../config.js";
import { tenantOf } from "../auth/index.js";
import {
  ASA_SCOPES,
  AsaCommandService,
  authorizationContext,
  type AsaAuthorizationContext,
  type AsaWorkbenchReader,
} from "../core/commands/asa-command-service.js";
import type { WorkbenchRevisionStore } from "../core/workbench/revisions.js";
import { createAsaMcpServer } from "./asa-mcp.js";
import { V7PreviewService } from "../core/v7/preview-service.js";
import { createDbAssetRevisionStore } from "../core/workbench/asset-revisions.js";
import { createWorkbenchAssetSourceRenderer } from "../core/workbench/asset-renderer.js";
import { ObjectAssetArtifactStore } from "../core/workbench/asset-artifacts.js";

const PROTOCOL_VERSION = "2025-11-25";
interface HttpSession {
  transport: StreamableHTTPServerTransport;
  commands: AsaCommandService;
  principal: string;
  lastSeenAt: number;
}

const DEFAULT_RATE_LIMIT_PER_MINUTE = 120;
const DEFAULT_SESSION_IDLE_TTL_MS = 30 * 60_000;

export function positiveIntegerSetting(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function sameOriginOrAllowed(req: Request, configured: ReadonlySet<string>): boolean {
  const origin = req.header("origin");
  if (!origin) return true; // native MCP clients do not send Origin
  if (configured.size > 0) return configured.has(origin);
  try { return new URL(origin).host === req.header("host"); } catch { return false; }
}

function jsonRpcError(res: Response, status: number, message: string): void {
  res.status(status).json({ jsonrpc: "2.0", error: { code: -32000, message }, id: null });
}

/** Stateful Streamable HTTP boundary. Authentication runs in the host app before this handler. */
export function createAsaMcpHttpHandler(deps: {
  workbench: AsaWorkbenchReader;
  revisions: WorkbenchRevisionStore;
  allowedOrigins?: readonly string[];
  rateLimitPerMinute?: number;
  sessionIdleTtlMs?: number;
  now?: () => number;
  onInternalError?: (error: unknown) => void;
}): RequestHandler {
  const sessions = new Map<string, HttpSession>();
  const windows = new Map<string, { minute: number; count: number }>();
  const allowedOrigins = new Set(deps.allowedOrigins ?? (process.env["ASA_MCP_ALLOWED_ORIGINS"] ?? "").split(",").map((v) => v.trim()).filter(Boolean));
  const ceiling = positiveIntegerSetting(deps.rateLimitPerMinute ?? process.env["ASA_MCP_RATE_LIMIT_PER_MINUTE"], DEFAULT_RATE_LIMIT_PER_MINUTE);
  const sessionIdleTtlMs = positiveIntegerSetting(deps.sessionIdleTtlMs ?? process.env["ASA_MCP_SESSION_IDLE_TTL_MS"], DEFAULT_SESSION_IDLE_TTL_MS);
  const now = deps.now ?? Date.now;
  let lastWindowSweep = -1;
  const preview = new V7PreviewService();
  const assets = createDbAssetRevisionStore();
  const renderAssetSource = createWorkbenchAssetSourceRenderer();
  const assetArtifacts = new ObjectAssetArtifactStore();

  return async (req: Request, res: Response, _next: NextFunction) => {
    try {
      if (!sameOriginOrAllowed(req, allowedOrigins)) { jsonRpcError(res, 403, "Origin is not allowed."); return; }
      const auth = tenantOf(req);
      const principal = `${auth.tenantId}::${auth.userId}`;
      const timestamp = now();
      const minute = Math.floor(timestamp / 60_000);
      if (minute !== lastWindowSweep) {
        for (const [key, value] of windows) if (value.minute < minute) windows.delete(key);
        lastWindowSweep = minute;
      }
      for (const [id, value] of sessions) if (timestamp - value.lastSeenAt >= sessionIdleTtlMs) {
        value.commands.close(); sessions.delete(id); void value.transport.close().catch(() => undefined);
      }
      const window = windows.get(principal);
      if (!window || window.minute !== minute) windows.set(principal, { minute, count: 1 });
      else if (++window.count > ceiling) { res.setHeader("Retry-After", "60"); jsonRpcError(res, 429, "MCP rate limit exceeded."); return; }

      const sessionId = req.header("mcp-session-id");
      let session = sessionId ? sessions.get(sessionId) : undefined;
      if (session && session.principal !== principal) { jsonRpcError(res, 404, "MCP session not found."); return; }
      if (sessionId && !session) { jsonRpcError(res, 404, "MCP session not found."); return; }
      if (!session) {
        if (req.method !== "POST" || !isInitializeRequest(req.body)) { jsonRpcError(res, 400, "Initialize an MCP session first."); return; }
        const initialize = req.body as { params?: { protocolVersion?: string; clientInfo?: { name?: string; version?: string } } };
        if (initialize.params?.protocolVersion !== PROTOCOL_VERSION) { jsonRpcError(res, 400, `MCP protocol ${PROTOCOL_VERSION} is required.`); return; }
        const rawClient = initialize.params.clientInfo;
        const client = { name: typeof rawClient?.name === "string" && rawClient.name.length <= 128 ? rawClient.name : "streamable-http",
          ...(typeof rawClient?.version === "string" && rawClient.version.length <= 64 ? { version: rawClient.version } : {}) };
        let context: AsaAuthorizationContext = authorizationContext(auth, client);
        // Stub mode is an explicitly trusted local-development boundary. JWT/OIDC mode always requires
        // verified OAuth scopes from token claims.
        if (authConfig().mode === "stub") context = { ...context, scopes: new Set(ASA_SCOPES) };
        const commands = new AsaCommandService(context, deps.workbench, deps.revisions, { preview, assets, assetArtifacts, renderAssetSource });
        let transport!: StreamableHTTPServerTransport;
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: randomUUID,
          allowedOrigins: [...allowedOrigins],
          enableDnsRebindingProtection: allowedOrigins.size > 0,
          onsessioninitialized: (id) => { sessions.set(id, { transport, commands, principal, lastSeenAt: now() }); },
          onsessionclosed: (id) => { sessions.get(id)?.commands.close(); sessions.delete(id); },
        });
        transport.onclose = () => {
          const id = transport.sessionId;
          if (id) { sessions.get(id)?.commands.close(); sessions.delete(id); }
        };
        await createAsaMcpServer({ commands }).connect(transport as never);
        session = { transport, commands, principal, lastSeenAt: timestamp };
      } else if (req.header("mcp-protocol-version") !== PROTOCOL_VERSION) {
        jsonRpcError(res, 400, `MCP-Protocol-Version must be ${PROTOCOL_VERSION}.`); return;
      }
      session.lastSeenAt = timestamp;
      await session.transport.handleRequest(req as never, res, req.body);
    } catch (error) {
      deps.onInternalError?.(error);
      if (!res.headersSent) jsonRpcError(res, 500, "Internal MCP error.");
    }
  };
}
