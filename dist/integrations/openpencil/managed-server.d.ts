/**
 * Managed OpenPencil server — starts the vendored MCP/RPC server as a child of
 * ASA's own process, so the embedded canvas "just works" with no separate app to
 * install or launch.
 *
 * OpenPencil is vendored in-tree at `asa/vendor/open-pencil` (a Vue PWA + a
 * Node-native MCP bridge). This module spawns that bridge:
 *
 *   node_modules/.bin/tsx packages/mcp/src/index.ts   (cwd = vendor/open-pencil)
 *
 * The server is deliberately launched TOKEN-LESS (OPENPENCIL_MCP_AUTH_TOKEN="").
 * The embedded PWA (iframed with `?embed`) then registers over the WebSocket
 * with a fresh token, the server stores it, and echoes it from /health — which
 * OpenPencilClient reads and replays as the /rpc Bearer. No shared secret to
 * provision.
 *
 * Lifecycle: spawn → health-gate (HTTP server responding) → restart-on-crash
 * (bounded) → SIGTERM teardown. Non-fatal: if it never comes up, ASA runs fine
 * without the canvas (the workbench falls back to the Preview tab).
 */
export interface ManagedOpenPencil {
    /** Kill the child and stop restarting it. */
    stop: () => void;
}
/**
 * Start the vendored OpenPencil MCP server as a managed child. Idempotent per
 * process — returns a `stop()` handle. Resolves once the child is spawned; the
 * HTTP readiness probe runs in the background and only logs.
 */
export declare function startManagedOpenPencil(): ManagedOpenPencil;
//# sourceMappingURL=managed-server.d.ts.map