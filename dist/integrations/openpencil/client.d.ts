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
    siblings?: Array<{
        id: string;
        name: string;
        type: string;
    }>;
}
export declare class OpenPencilClient {
    private readonly baseUrl;
    private readonly configuredToken;
    private cachedToken;
    constructor(baseUrl?: string, authToken?: string | null);
    health(): Promise<OpenPencilHealth | null>;
    /** Returns true only when the server is up AND an OpenPencil app is connected. */
    isAvailable(): Promise<boolean>;
    private getAuthToken;
    /**
     * Calls a tool by name. Returns the tool's result on success; throws with the
     * server-supplied error message on failure. Caller is responsible for guarding
     * with `isAvailable()` first when offline behavior matters.
     */
    callTool<T = unknown>(name: string, args: Record<string, unknown>): Promise<T>;
    /** Render a JSX string into the active document. Returns the new root node. */
    render(args: RenderJsxArgs): Promise<RenderJsxResult>;
    /** Get JSX string for any node — used to sync canvas state back into ASA. */
    getJsx(args: {
        id: string;
    }): Promise<{
        jsx: string;
    }>;
    /** Read the current page tree — useful for picking the root frame to render into. */
    getPageTree(args?: {
        depth?: number;
    }): Promise<unknown>;
    /** Returns the user's current selection in the editor (id, type, etc.). */
    getSelection(): Promise<unknown>;
}
//# sourceMappingURL=client.d.ts.map