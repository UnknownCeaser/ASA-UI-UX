/**
 * OpenPencilClient — thin HTTP wrapper around OpenPencil's /rpc endpoint.
 *
 * OpenPencil's architecture:
 *   - The HTTP server (default port 7600) speaks two protocols:
 *       POST /mcp  — Streamable HTTP MCP (requires @modelcontextprotocol/sdk)
 *       POST /rpc  — plain JSON `{command, args}` → `{ok, result, error}`
 *   - Tools run inside the OpenPencil app (browser PWA or Tauri desktop),
 *     reached via a WebSocket the server keeps alive on port 7601.
 *   - If no app is connected, /rpc returns 503 ("OpenPencil app is not connected").
 *
 * ASA uses /rpc for one-shot operations (create doc, render JSX, sync). Phase I's
 * refinement Agent will wire the MCP path through pi-agent-core's MCP passthrough.
 *
 * Auth:
 *   - If OPENPENCIL_AUTH_TOKEN is set, it must match the token OpenPencil was
 *     started with (`--auth-token`). Use this for shared/remote setups.
 *   - Otherwise, the OpenPencil app generates a token on register; this client
 *     fetches it via GET /health and caches it.
 */

const DEFAULT_BASE_URL = "http://localhost:7600";
const HEALTH_TIMEOUT_MS = 2_000;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface OpenPencilHealth {
  status: "ok" | "no_app";
  authRequired: boolean;
  token?: string;
}

export interface RpcEnvelope<T = unknown> {
  ok: boolean;
  result?: T;
  error?: string;
}

/** Subset of OpenPencil's `render` tool args we use from ASA. */
export interface RenderJsxArgs {
  jsx: string;
  parent_id?: string;
  insert_index?: number;
  x?: number;
  y?: number;
  replace_id?: string;
}

/** Shape returned by `render` — node id + structural children. */
export interface RenderJsxResult {
  id: string;
  name: string;
  type: string;
  children?: string[];
  siblings?: Array<{ id: string; name: string; type: string }>;
}

// ─── Client ───────────────────────────────────────────────────────────────────

export class OpenPencilClient {
  private readonly baseUrl: string;
  private readonly configuredToken: string | null;
  private cachedToken: string | null = null;

  constructor(baseUrl?: string, authToken?: string | null) {
    this.baseUrl = (baseUrl ?? process.env["OPENPENCIL_MCP_URL"] ?? DEFAULT_BASE_URL).replace(
      /\/+$/,
      "",
    );
    this.configuredToken =
      authToken ?? process.env["OPENPENCIL_AUTH_TOKEN"] ?? null;
  }

  // ─── Health check + auth ────────────────────────────────────────────────────

  async health(): Promise<OpenPencilHealth | null> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
      const res = await fetch(`${this.baseUrl}/health`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = (await res.json()) as OpenPencilHealth;
      // Cache the dynamic token so subsequent /rpc calls skip a round-trip.
      if (!this.configuredToken && data.token) {
        this.cachedToken = data.token;
      }
      return data;
    } catch {
      return null;
    }
  }

  /** Returns true only when the server is up AND an OpenPencil app is connected. */
  async isAvailable(): Promise<boolean> {
    const h = await this.health();
    return h?.status === "ok";
  }

  private async getAuthToken(): Promise<string | null> {
    if (this.configuredToken) return this.configuredToken;
    if (this.cachedToken) return this.cachedToken;
    await this.health();
    return this.cachedToken;
  }

  // ─── Core RPC ────────────────────────────────────────────────────────────────

  /**
   * Calls a tool by name. Returns the tool's result on success; throws with the
   * server-supplied error message on failure. Caller is responsible for guarding
   * with `isAvailable()` first when offline behavior matters.
   */
  async callTool<T = unknown>(name: string, args: Record<string, unknown>): Promise<T> {
    const token = await this.getAuthToken();
    if (!token) {
      throw new Error(
        "OpenPencil is not connected — open the app and a document, then retry.",
      );
    }

    const res = await fetch(`${this.baseUrl}/rpc`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ command: "tool", args: { name, args } }),
    });

    if (res.status === 503) {
      throw new Error(
        "OpenPencil app is not connected. Open OpenPencil and a document, then retry.",
      );
    }
    if (res.status === 401) {
      // Token may have rotated — clear cache so the next call refetches /health.
      this.cachedToken = null;
      throw new Error("OpenPencil rejected the auth token. Reopen the app and retry.");
    }
    if (!res.ok) {
      throw new Error(`OpenPencil RPC ${res.status}: ${res.statusText}`);
    }

    const envelope = (await res.json()) as RpcEnvelope<T>;
    if (!envelope.ok) {
      throw new Error(envelope.error ?? `OpenPencil tool "${name}" failed`);
    }
    return envelope.result as T;
  }

  // ─── Convenience wrappers ───────────────────────────────────────────────────

  /** Render a JSX string into the active document. Returns the new root node. */
  render(args: RenderJsxArgs): Promise<RenderJsxResult> {
    return this.callTool<RenderJsxResult>("render", args as unknown as Record<string, unknown>);
  }

  /** Get JSX string for any node — used to sync canvas state back into ASA. */
  getJsx(args: { id: string }): Promise<{ jsx: string }> {
    return this.callTool<{ jsx: string }>("get_jsx", args);
  }

  /** Read the current page tree — useful for picking the root frame to render into. */
  getPageTree(args: { depth?: number } = {}): Promise<unknown> {
    return this.callTool("get_page_tree", args);
  }

  /** Returns the user's current selection in the editor (id, type, etc.). */
  getSelection(): Promise<unknown> {
    return this.callTool("get_selection", {});
  }
}
