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
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { OpenPencilClient } from "./client.js";
const __dirname = dirname(fileURLToPath(import.meta.url));
// src/integrations/openpencil → asa/  (dist mirrors the same depth)
const VENDOR_DIR = resolve(__dirname, "../../../vendor/open-pencil");
// Presence of the vendored tsx install is our "is it installed?" signal.
const TSX_BIN = resolve(VENDOR_DIR, "node_modules/.bin/tsx");
const MCP_ENTRY = "packages/mcp/src/index.ts";
// Launch under Node with tsx (TS source) + the .md load hook (core imports two
// prompt .md files). Paths are relative to VENDOR_DIR (the spawn cwd).
const NODE_ARGS = ["--import", "tsx", "--import", "./scripts/register-md.mjs", MCP_ENTRY];
const HTTP_PORT = portFromUrl(process.env["OPENPENCIL_MCP_URL"], 7600);
// OpenPencil's built PWA hardcodes AUTOMATION_WS_PORT = 7601; the bridge must
// listen there for the iframe to connect.
const WS_PORT = 7601;
const MAX_RESTARTS = 5;
const RESTART_BACKOFF_MS = 1_000;
const READY_POLL_ATTEMPTS = 20;
const READY_POLL_INTERVAL_MS = 250;
/**
 * Start the vendored OpenPencil MCP server as a managed child. Idempotent per
 * process — returns a `stop()` handle. Resolves once the child is spawned; the
 * HTTP readiness probe runs in the background and only logs.
 */
export function startManagedOpenPencil() {
    if (!existsSync(TSX_BIN)) {
        console.warn(`[openpencil] vendored tree not installed (missing ${TSX_BIN}). ` +
            `Run \`npm install\` in vendor/open-pencil. Embedded canvas disabled.`);
        return { stop: () => { } };
    }
    let child = null;
    let restarts = 0;
    let stopped = false;
    function launch() {
        if (stopped)
            return;
        child = spawn(process.execPath, NODE_ARGS, {
            cwd: VENDOR_DIR,
            env: {
                ...process.env,
                PORT: String(HTTP_PORT),
                WS_PORT: String(WS_PORT),
                HOST: "127.0.0.1",
                // Force token-less: the PWA registers with its own token, /health echoes it.
                OPENPENCIL_MCP_AUTH_TOKEN: "",
            },
            stdio: ["ignore", "pipe", "pipe"],
        });
        child.stdout?.on("data", (b) => logLines(b));
        child.stderr?.on("data", (b) => logLines(b));
        child.on("exit", (code, signal) => {
            if (stopped)
                return;
            if (restarts >= MAX_RESTARTS) {
                console.error(`[openpencil] MCP server exited (code=${code ?? "null"} signal=${signal ?? "null"}) ` +
                    `and hit the restart cap (${MAX_RESTARTS}). Embedded canvas disabled until restart.`);
                return;
            }
            restarts += 1;
            console.warn(`[openpencil] MCP server exited (code=${code ?? "null"} signal=${signal ?? "null"}); ` +
                `restarting (${restarts}/${MAX_RESTARTS})…`);
            setTimeout(launch, RESTART_BACKOFF_MS * restarts);
        });
        child.on("error", (e) => {
            console.error(`[openpencil] failed to spawn MCP server:`, e instanceof Error ? e.message : e);
        });
    }
    launch();
    void pollReady();
    const stop = () => {
        stopped = true;
        if (child && !child.killed) {
            child.kill("SIGTERM");
            // Escalate if it ignores SIGTERM.
            setTimeout(() => {
                if (child && !child.killed)
                    child.kill("SIGKILL");
            }, 2_000).unref?.();
        }
    };
    // Tear the child down with the parent so we don't leak a listener on :7600/:7601.
    for (const sig of ["SIGTERM", "SIGINT"]) {
        process.once(sig, () => {
            stop();
        });
    }
    process.once("exit", stop);
    return { stop };
}
async function pollReady() {
    const client = new OpenPencilClient();
    for (let i = 0; i < READY_POLL_ATTEMPTS; i++) {
        await delay(READY_POLL_INTERVAL_MS);
        // health() resolves non-null once the HTTP server is listening (status is
        // "no_app" until the iframe registers — that's expected and fine).
        const health = await client.health();
        if (health) {
            console.log(`[openpencil] embedded MCP server ready on http://127.0.0.1:${HTTP_PORT} ` +
                `(ws :${WS_PORT}); waiting for the canvas iframe to connect.`);
            return;
        }
    }
    console.warn(`[openpencil] embedded MCP server did not respond on :${HTTP_PORT} after ` +
        `${(READY_POLL_ATTEMPTS * READY_POLL_INTERVAL_MS) / 1000}s. Canvas may be unavailable.`);
}
function logLines(b) {
    const text = b.toString("utf8").trimEnd();
    if (text)
        console.log(`[openpencil-mcp] ${text}`);
}
function portFromUrl(url, fallback) {
    if (!url)
        return fallback;
    try {
        const p = new URL(url).port;
        return p ? parseInt(p, 10) : fallback;
    }
    catch {
        return fallback;
    }
}
function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
}
//# sourceMappingURL=managed-server.js.map