/**
 * ASA Backend Server — Express + SSE
 *
 * Exposes:
 *   POST /generate          → triggers generation batch, returns jobId
 *   GET  /stream/:jobId     → SSE stream for real-time design events
 *   GET  /designs           → list all saved designs
 *   GET  /designs/:id       → get single design record
 *   GET  /design-file/:id   → serve HTML file content for a design
 *   POST /boards            → create a board
 *   GET  /boards            → list boards
 *   POST /style-drop/:id    → absorb a design's style into a preset (creates preset)
 *   GET  /style-presets     → list style presets
 *   POST /fork/:id          → re-generate a design with a new prompt
 *   POST /style-drop/:id    → absorb a design's style into a preset
 *   GET  /health            → health check (includes Penpot status)
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import compression from "compression";
import cors from "cors";
import express from "express";
import { v4 as uuidv4 } from "uuid";
import { createBoard, closePool, getPool, deleteDesign, getDesign, getOwnedDesign, getDesignAssets, getDesignDs, getStylePreset, listBoards, listDesigns, listStylePresets, saveDesign, saveStylePreset, updateDesignDs, } from "../db/client.js";
import { putDesignHtml, overwriteDesignHtml, loadDesignHtml as loadDesignBlob, htmlKeyFor, } from "../core/persistence/design-blob.js";
import { getObjectStore } from "../storage/index.js";
import { isQueueEnabled, enqueueBatch, enqueueAppend, createGenerationWorker, closeGenerationQueue, acquireAppendLock, releaseAppendLock, pingQueue, } from "../queue/queue.js";
import { RedisSseBus } from "../sse/redis-bus.js";
import { SseConnection } from "../sse/connection.js";
import { frontendOrigins, quotaConfig, designsOrigin, designsOriginRouting, asaRole, v7ShadowConfig } from "../config.js";
import { ensureUsageSchema, reserveQuota, releaseQuota, readUsage, periodKey, periodResetAt, } from "../db/usage.js";
import { applySandboxHeaders, applyV7SandboxHeaders, injectTargetingBridge } from "./untrusted-html.js";
import { authMiddleware } from "../auth/index.js";
import { authConfig } from "../config.js";
import { ASA_SCOPES } from "../core/commands/asa-command-service.js";
import { createAsaMcpHttpHandler } from "../mcp/http.js";
import { createDbWorkbenchRevisionStore } from "../core/workbench/revisions.js";
import { currentContext, currentTenant, runInTenant } from "../tenancy/context.js";
import { putAssetSvg as writeAssetSidecar, putAssetHtml as writeHtmlSidecar, putFanoutLogo as writeFanoutLogo, fanoutLogoUrl, loadVibeAsset, } from "../core/persistence/vibe-assets.js";
import { ensureJobSchema, saveJob, updateJobDirections, updateJobCount, updateJobStatus, getJob, appendJobEvent, getJobEventsSince, maxJobEventSeq, sweepOrphanedJobs, } from "../db/jobs.js";
import { JobLog } from "./job-log.js";
import { runGenerationBatch, appendVibes, } from "../core/generation/pipeline.js";
import { classifyProduct } from "../core/variation/classifier.js";
import { absorbStylePreset } from "../core/style-dropper/dropper.js";
import { exportToReact } from "../core/generation/react-export.js";
import { buildClarifyQuestions } from "../core/generation/clarify.js";
import { ensurePretextBundle } from "../core/primitives/pretext.js";
import { OpenPencilClient } from "../integrations/openpencil/client.js";
import { vibeToOpenPencilJsx } from "../integrations/openpencil/convert.js";
import { startManagedOpenPencil } from "../integrations/openpencil/managed-server.js";
import { getArchetype } from "../core/archetypes/index.js";
import { refineDesignHtml } from "../core/generation/refine-html.js";
import { JobCostMeter } from "../core/generation/cost-meter.js";
import { WorkbenchSessionManager } from "../core/workbench/session.js";
import { createDbWorkbenchStore, loadWorkbenchPageHtml } from "../core/workbench/store.js";
import { commitVibeToSystem, commitDesignSystemFile, CommitError } from "../core/workbench/commit.js";
import { addPageToSystem, AddPageError } from "../core/workbench/pages.js";
import { applyTokenEdit, applyTokenEditToDs, buildTokenEditFromDs, rethemePageHtml, styleDrop, RepropagateError, } from "../core/workbench/repropagate.js";
import { remixLayoutHtml, remixLayoutViaHarvest } from "../core/generation/remix-layout.js";
import { harvestTemplate } from "../core/harvest/extract.js";
import { extractComponents } from "../core/harvest/components.js";
import { emitHarvested, emitComponent } from "../core/harvest/emit.js";
import { saveHarvest, getHarvest, saveComponents, getComponent, listComponents } from "../core/harvest/store.js";
import { evaluateHarvestPromotion } from "../core/harvest/promotion.js";
import { ensureHarvestSchema } from "../db/harvest.js";
import { toDtcg, fromDtcg, toDesignMd } from "../core/design-system/index.js";
import { captureHtmlToVideo, captureHtmlToPdf } from "../core/assets/capture-html.js";
import { runV7ShadowGeneration } from "../core/v7/shadow-generation.js";
import { runStandaloneV7Generation } from "../core/v7/standalone-generation.js";
import { createDavinciBenchAssetSurface } from "../core/v7/creative-assets.js";
import { createPersistentDavinciBenchExecutor } from "../core/v7/bench-executor.js";
import { loadRegisteredV7RasterAssets, registerV7RasterAsset, } from "../core/persistence/v7-media-assets.js";
import { projectV6BenchAssets } from "../core/v7/asset-projection.js";
import { buildV7ShadowTelemetryRecord, ensureV7TelemetrySchema, readV7CalibrationSamples, listV7RunIdsForLegacyDesign, purgeV7MetadataForLegacyDesign, readV7RunForLegacyDesign, readV7TelemetrySummary, upsertV7ShadowTelemetry, } from "../db/v7-telemetry.js";
import { activateV7Publication, deactivateV7Publication, ensureV7PublicationSchema, readActiveV7Publication, readCapabilityActiveV7Publication, } from "../db/v7-publications.js";
import { canonicalV7Json, loadV7Artifact, purgeV7ArtifactRun, v7Sha256 } from "../core/v7/artifacts.js";
import { assessV7PublishEligibility } from "../core/v7/publishing.js";
import { runV7Refinement, v7NodeIdFromSelector } from "../core/v7/refinement.js";
import { V7_MARKETING_CALIBRATION_CORPUS, v7PromptDigest, } from "../core/v7/calibration-corpus.js";
import { analyzeV7Calibration } from "../core/v7/calibration.js";
import { ARCHETYPE_PROFILES, resolveV7StyleIntentOwnership } from "../core/v7/profiles.js";
import { createFallbackIntentPlan } from "../core/v7/intent.js";
import { shortlistRegisters } from "../core/v7/registers.js";
import { COLOR_BY_MOOD } from "../core/design-system/tables.js";
import { composeVibe } from "../core/generation/vibe-composer.js";
import { createInProcessBenchClient } from "../core/bench/inprocess.js";
import { createInProcessScopperClient } from "../core/bench/scopper.js";
import { buildCinemagraphHtml } from "../core/bench/cinemagraph.js";
import { generateAsciiMotion, buildAsciiMotionHtml } from "../core/bench/ascii.js";
import { applyLens, isLensPreset } from "../core/bench/lens.js";
import { toScopperBrief } from "../core/design-system/projections/toScopperBrief.js";
import { toAsciiBrief } from "../core/design-system/projections/toAsciiBrief.js";
/**
 * v4 is archetype-driven: the v3 classifier → inspiration → variation-matrix chain is NOT read by
 * runGenerationBatch (it only uses productContext + the archetype taxonomy). We stopped computing that
 * chain in /generate + /fork — it added a wasted LLM call per generation and could abort the job when a
 * narrow prompt's BM25 search returned 0 rows (buildVariationMatrix throws on empty rows). These stubs
 * satisfy the GenerationJob shape without doing that dead work.
 */
const EMPTY_INSPIRATION = {
    styleRows: [],
    colorRows: [],
    fontRows: [],
    layoutRows: [],
    uxRows: [],
    googleFontRows: [],
    iconRows: [],
    chartRows: [],
    stackGuidelines: "",
    accessibilityRules: "",
};
import { isForkRequest, isGenerateRequest, isStyleDropRequest, } from "../types.js";
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_ROOT = resolve(__dirname, "../../output");
const OUTPUT_DIR = resolve(OUTPUT_ROOT, "designs");
const PRIMITIVES_DIR = resolve(OUTPUT_ROOT, "primitives");
const V7_RUNTIME_DIR = resolve(__dirname, "../../dist-v7-runtime");
// V5 workbench sidecar — per-system bench assets (logo.svg, later hero/poster).
const VIBES_DIR = resolve(OUTPUT_ROOT, "vibes");
// Harvest + component libraries now live in object storage + a Postgres index (src/core/harvest/store.ts);
// no on-disk dirs.
// Embedded OpenPencil canvas — the vendored PWA's static build. Served same-origin
// (see the /openpencil-app mount) so the workbench iframes it with no separate app.
const OPENPENCIL_PWA_DIR = resolve(__dirname, "../../vendor/open-pencil/dist");
const app = express();
// CORS. Never combine origin-reflection with credentials (any site could then make credentialed calls):
//   • FRONTEND_URL set  → restrict to that allowlist WITH credentials (cookies/bearer allowed).
//   • FRONTEND_URL unset → reflect any origin but WITHOUT credentials (dev only). Required in production.
const CORS_ORIGINS = frontendOrigins();
if (CORS_ORIGINS.length === 0 && process.env["NODE_ENV"] === "production") {
    throw new Error("FRONTEND_URL is required in production (refusing to serve open CORS).");
}
app.use(cors(CORS_ORIGINS.length > 0 ? { origin: CORS_ORIGINS, credentials: true } : { origin: true }));
// Compress responses (design HTML is ~1MB of highly compressible text). SSE is
// exempt — zlib would buffer events until the stream closes.
app.use(compression({
    filter: (req, res) => req.path.startsWith("/stream/") ? false : compression.filter(req, res),
}));
app.use(express.json());
// Auth: attach req.auth (tenant + user) to every request. Default mode is `stub` (resolves the default
// tenant — no behaviour change) until a provider is wired via ASA_AUTH_MODE=jwt. Infra/probe/static and
// browser-loaded surfaces (iframes, EventSource — which can't send an Authorization header) are PUBLIC
// here; their per-tenant access is handled by object-key scoping + the Phase 4d origin isolation.
const PUBLIC_PATH_PREFIXES = [
    "/health", "/ready", "/primitives", "/v7/runtime", "/openpencil-app", "/openpencil", "/vibes", "/design-file",
    "/__store", "/stream", "/clarify", "/.well-known/oauth-protected-resource",
];
// Untrusted-HTML routes that live UNDER an otherwise-authed prefix but are loaded in an iframe (no auth
// header possible) and, under origin isolation, served from the designs origin (no tenant context). They
// are capability reads by their UUID path segments — matched precisely so their sibling mutation routes
// stay authed. The raw page HTML read (loadWorkbenchPageHtml) is capability, not tenant-scoped.
const PUBLIC_PATH_PATTERNS = [
    /^\/workbench\/[^/]+\/pages\/[^/]+\/file$/,
];
const isPublicPath = (path) => PUBLIC_PATH_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`)) ||
    PUBLIC_PATH_PATTERNS.some((re) => re.test(path));
app.use(authMiddleware(isPublicPath));
// RFC 9728 metadata lets hosted MCP clients discover the external OIDC authorization server and
// ASA's exact scopes. Token issuance remains with the configured provider; ASA is the resource server.
app.get("/.well-known/oauth-protected-resource/mcp", (req, res) => {
    const configured = authConfig();
    if (configured.mode !== "jwt" || !configured.jwt?.issuer) {
        res.status(503).json({ error: "Hosted MCP OAuth metadata requires ASA_AUTH_MODE=jwt and AUTH_ISSUER." });
        return;
    }
    const publicBase = process.env["ASA_PUBLIC_URL"]?.replace(/\/$/, "") ?? `${req.protocol}://${req.get("host")}`;
    res.json({ resource: `${publicBase}/mcp`, authorization_servers: [configured.jwt.issuer],
        scopes_supported: ASA_SCOPES, resource_name: "ASA MCP Design Engine" });
});
// v4 primitive assets (pretext bundle, future Remotion renders). The LLM's
// generated HTML imports `/primitives/pretext/layout.js` at runtime; this
// static mount resolves those requests from the vendored bundle.
app.use("/primitives", express.static(PRIMITIVES_DIR));
// Engine-owned Preact/dotLottie runtime. Vite emits the WASM beside the lazy player chunk, so all
// animation execution stays same-origin and can be governed by the preview CSP. Stable entry names
// retain ETag revalidation instead of long-lived immutable caching.
app.use("/v7/runtime", express.static(V7_RUNTIME_DIR, {
    etag: true,
    maxAge: "1h",
    fallthrough: false,
}));
// V5 bench assets, served from OBJECT STORAGE (R2 in prod, local-fs in dev) rather than a static file
// mount — the bytes live under tenants/{t}/vibes/<systemId>/<slot>.svg so ANY api instance can serve
// them (a committed system's logo is /vibes/<systemId>/logo.svg; fan-out marks are /vibes/_fanout/…).
// Slot URLs are cache-busted on write (?v=…); fan-out marks overwrite in place, so revalidate via ETag.
app.get("/vibes/:systemId/:file", async (req, res, next) => {
    try {
        const { systemId, file } = req.params;
        const asset = await loadVibeAsset(systemId, file);
        if (!asset) {
            res.status(404).json({ error: "asset not found" });
            return;
        }
        res.setHeader("Content-Type", asset.contentType);
        res.setHeader("Cache-Control", "no-cache"); // express adds a weak ETag → conditional 304s
        applySandboxHeaders(res); // bench-asset HTML/SVG widgets run JS too — harden + allow cross-origin embed
        res.send(asset.body);
    }
    catch (err) {
        next(err);
    }
});
// Authenticated local/provider upload boundary. The route accepts bytes (not JSON/base64), decodes and
// re-encodes them, and returns only the tenant-owned semantic asset record used by later /generate calls.
app.post("/v7/assets/images", express.raw({ type: ["image/png", "image/jpeg", "image/webp"], limit: "10mb" }), async (req, res, next) => {
    try {
        if (!Buffer.isBuffer(req.body)) {
            res.status(415).json({ error: "Content-Type must be image/png, image/jpeg, or image/webp." });
            return;
        }
        const description = typeof req.query["description"] === "string" ? req.query["description"] : "";
        const asset = await registerV7RasterAsset({
            bytes: req.body,
            ...(req.get("content-type") ? { declaredMimeType: req.get("content-type") } : {}),
            description,
            tenantId: currentTenant(),
        });
        res.status(201).json({ asset });
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/Raster|image|MIME|description/i.test(message))
            res.status(400).json({ error: message });
        else
            next(error);
    }
});
// Embedded OpenPencil canvas — the vendored PWA build. The workbench iframes
// `/openpencil-app/?embed`; the `?embed` flag opens OpenPencil's automation
// bridge (WS :7601) so ASA drives the live canvas. Served here rather than
// requiring a user-installed OpenPencil app.
app.use("/openpencil-app", express.static(OPENPENCIL_PWA_DIR));
// The workbench session manager — a write-through cache over the DB, so a
// click-in survives a server restart (rehydrates on cache miss).
const workbench = new WorkbenchSessionManager(createDbWorkbenchStore());
const workbenchRevisions = createDbWorkbenchRevisionStore();
// MCP is ASA's primary public authoring boundary. The same tenant-scoped Workbench manager and
// immutable revision store back both Streamable HTTP and the compatibility REST surfaces.
app.all("/mcp", createAsaMcpHttpHandler({ workbench, revisions: workbenchRevisions }));
// Shared bench client (spawns the svg-agent CLI). Used for logo generation and
// deterministic recolor.
const benchClient = createInProcessBenchClient();
// Shared scopper client (spawns the scopper CLI) for cinemagraph heroes.
const scopperClient = createInProcessScopperClient();
// Durable feed: assign each SSE event a monotonic per-job seq, persist it, and replay on reconnect.
// The seq counter + ordering live here; the SQL is db/jobs.ts.
const jobLog = new JobLog({
    persist: appendJobEvent,
    loadSince: getJobEventsSince,
    maxSeq: maxJobEventSeq,
});
// Job persistence is a durability layer, not a hard dependency — a DB hiccup must degrade to the
// in-memory-only behaviour (a lost feed on restart) rather than break generation. These wrappers make
// every job-row write non-fatal, mirroring makePersistVibe's swallow-and-log pattern.
function saveJobSafe(job) {
    return saveJob(job).catch((e) => console.error(`[asa] saveJob failed (${job.id}):`, e));
}
function updateJobDirectionsSafe(id, directions) {
    return updateJobDirections(id, directions).catch((e) => console.error(`[asa] updateJobDirections failed (${id}):`, e));
}
function updateJobCountSafe(id, count) {
    return updateJobCount(id, count).catch((e) => console.error(`[asa] updateJobCount failed (${id}):`, e));
}
function updateJobStatusSafe(id, status) {
    return updateJobStatus(id, status).catch((e) => console.error(`[asa] updateJobStatus failed (${id}):`, e));
}
// ─── Generation quota (Phase 4c) ──────────────────────────────────────────────
/**
 * Pre-enqueue quota gate. Atomically RESERVES `amount` vibes against the current tenant's period budget:
 * on success returns true (the reservation is committed — a caller whose work then fails to start must
 * roll it back via releaseReservedQuota); on exhaustion writes a 429 with reset info and returns false.
 * No-op (always true) unless ASA_QUOTA_GENERATIONS is set. FAIL-OPEN on a DB error — a metering outage
 * must never take generation down.
 */
async function enforceQuota(res, amount) {
    const q = quotaConfig();
    if (!q.enabled)
        return true;
    try {
        const r = await reserveQuota(currentTenant(), periodKey(q.period), amount, q.limit);
        if (r.ok)
            return true;
        res.status(429).json({
            error: "generation quota exceeded",
            limit: q.limit,
            used: r.used,
            remaining: Math.max(0, q.limit - r.used),
            period: periodKey(q.period),
            resetAt: periodResetAt(q.period).toISOString(),
        });
        return false;
    }
    catch (e) {
        console.error("[asa] quota reserve failed — allowing generation (fail-open):", e);
        return true;
    }
}
/** Return a reservation to the budget when the reserved work fails to start (e.g. a failed enqueue).
 *  Best-effort + fail-open, mirroring the append cursor rollback. */
function releaseReservedQuota(amount) {
    const q = quotaConfig();
    if (!q.enabled)
        return;
    void releaseQuota(currentTenant(), periodKey(q.period), amount).catch((e) => console.error("[asa] quota rollback failed:", e));
}
// Bench-asset persistence (writeAssetSidecar / writeHtmlSidecar / writeFanoutLogo / fanoutLogoUrl) now
// lives in core/persistence/vibe-assets.ts — bytes go to object storage (R2/local) under
// tenants/{t}/vibes/…, served by the GET /vibes route below. Imported above under their historical names
// so the ~8 call sites are unchanged.
// Vendor pretext on startup so the bundle is ready before any vibe is served.
// Non-fatal on failure — css-only archetypes still work, and the error log
// tells the operator to run `npm install @chenglou/pretext`.
void ensurePretextBundle(OUTPUT_ROOT).catch((err) => {
    console.error(`[asa] pretext vendoring failed: ${String(err)}`);
});
// ─── SSE subscriber registry (this instance's live sockets) ───────────────────
//
// jobId → this instance's SSE response objects (multiple webview tabs per job). With Redis enabled the
// job may RUN on another process/instance; events reach here via the cross-instance bus (redis-bus),
// which fans a published event out to these local sockets. Without Redis, broadcastSse writes them
// directly (single-process). Either way `sseClients` only ever holds THIS instance's connections.
const sseClients = new Map();
/** Per-connection delivery state machine (buffers live events during the connect-time replay window so a
 *  higher-seq live event can't shadow still-unsent lower replay seqs; dedups; see sse/connection.ts). */
const sseConns = new WeakMap();
/** The cross-instance SSE bus (Redis pub/sub), or undefined when the queue is disabled (single-process
 *  in-memory delivery). Created at boot. */
let sseBus;
/** Per-job promise for the active channel subscription, so every connection (not just the first) can
 *  await the SUBSCRIBE being live BEFORE its replay — closing the "published after replay-snapshot but
 *  before subscribe" lost-event window. Cleared when the last connection for the job leaves. */
const sseSubscribed = new Map();
/** Format one event as an SSE frame (the `id:` drives the client's Last-Event-ID). */
function sseFrame(seq, event) {
    return `id: ${seq}\ndata: ${JSON.stringify(event)}\n\n`;
}
/** Fan a (live or bus-delivered) event out to every local socket subscribed to the job. */
function deliverLocal(jobId, seq, event) {
    const clients = sseClients.get(jobId);
    if (!clients)
        return;
    const frame = sseFrame(seq, event);
    for (const client of clients)
        sseConns.get(client)?.liveEvent(seq, frame);
}
// ─── In-memory refinement session store ──────────────────────────────────────
// v4.0 holds session memory in-process — enough to carry "it"/"the hero" across
// turns within a server lifetime. A follow-up migration will promote this to a
// `refinement_turns` table once we care about persistence and filtering.
//
// Keyed by (tenant, designId). This process-global Map sits in front of a design that is reachable
// cross-tenant by its (shareable) UUID — /refine loads the HTML via the same by-UUID capability read as
// /design-file. Keying by designId ALONE would pool two tenants' private refinement turns (their
// natural-language design instructions) into one buffer: tenant A's turns would ground tenant B's LLM run,
// and B's turn would poison A's next refinement. Prefix the ambient tenant so each tenant's conversation
// stays its own (same fix as WorkbenchSessionManager.cacheKey). The design BYTES are separately contained
// — overwriteDesignHtml's setDesignObjectKey is tenant-scoped, so a cross-tenant refine no-ops on the row.
const refinementSessions = new Map();
function getSession(designId) {
    const key = `${currentTenant()}::${designId}`;
    let s = refinementSessions.get(key);
    if (!s) {
        s = [];
        refinementSessions.set(key, s);
    }
    return s;
}
function broadcastSse(jobId, event) {
    // Assign the event a monotonic per-job seq (the SSE `id:`) + persist it (fire-and-forget) for durable
    // replay. Then deliver live: via the Redis bus (so a job running on ANY process reaches a client on
    // ANY API instance — this instance included, via its own subscription), or directly to local sockets
    // when the queue is disabled (single-process). On reconnect the client replays from Last-Event-ID.
    const seq = jobLog.nextSeq(jobId);
    jobLog.record(jobId, seq, event);
    if (sseBus)
        sseBus.publish(jobId, seq, event);
    else
        deliverLocal(jobId, seq, event);
    // Terminal status → persist it so the boot sweep can tell interrupted jobs apart. Do NOT tear the
    // socket down: EventSource would just reconnect and replay the terminal event (a loop). The client
    // closes its own stream on job_error (see useRunStream); job_complete keeps the feed OPEN for /append.
    if (event.type === "job_error") {
        void updateJobStatusSafe(jobId, "error");
    }
    else if (event.type === "job_complete") {
        void updateJobStatusSafe(jobId, "complete");
    }
}
const activeJobs = new Map();
const MAX_ACTIVE_JOBS = 200;
function rememberJob(jobId, job) {
    activeJobs.set(jobId, job);
    // Bound memory: evict oldest insertions past the cap (Map preserves insertion order). Drop the
    // evicted job's seq counter too so the JobLog map stays bounded — a later reconnect/append re-primes
    // it from the persisted max.
    while (activeJobs.size > MAX_ACTIVE_JOBS) {
        const oldest = activeJobs.keys().next().value;
        if (oldest === undefined)
            break;
        activeJobs.delete(oldest);
        jobLog.forget(oldest);
    }
}
/**
 * Fetch a job for /append — from the in-memory cache, else rehydrated from the jobs table (a restart,
 * or an eviction past MAX_ACTIVE_JOBS). Returns null only when the job never existed / has no persisted
 * directions to continue from. This is what makes /append survive a server restart. Also primes the
 * event-log seq counter so the append's new events don't collide with the persisted ones.
 */
async function getActiveJob(jobId) {
    const cached = activeJobs.get(jobId);
    if (cached)
        return cached;
    let row;
    try {
        row = await getJob(jobId);
    }
    catch (e) {
        console.error(`[asa] getJob failed (${jobId}):`, e);
        return null;
    }
    if (!row || row.directions == null)
        return null;
    await jobLog.prime(jobId); // continue the seq from the persisted max, not from 1
    const rehydrated = {
        tenantId: row.tenantId,
        prompt: row.prompt,
        productContext: (row.productContext ?? {}),
        directions: row.directions,
        count: row.count,
        ...(row.boardId ? { boardId: row.boardId } : {}),
        ...(row.stylePreset ? { stylePreset: row.stylePreset } : {}),
        ...(row.enableCritique ? { enableCritique: true } : {}),
        ...(row.mediaAssetIds.length > 0 ? { mediaAssetIds: row.mediaAssetIds } : {}),
        appending: false,
    };
    activeJobs.set(jobId, rehydrated);
    return rehydrated;
}
/** Shared per-vibe persistence (HTML → object storage, then saveDesign). Used by both the initial batch
 *  and appends so they store identically. Never throws. */
function makePersistVibe(prompt, boardId, stylePreset, styleIntent, mediaAssets = []) {
    const registerSelections = {};
    return async (result) => {
        // Reserve the deterministic fallback before the first await so concurrent batch completions see
        // a stable diversity history. The author may choose either shortlisted sibling, but fallback and
        // seed paths now apply the documented 0.15 reuse penalty across the batch.
        const priorRegisterSelections = { ...registerSelections };
        const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.archetypeId === result.archetype.id);
        const pageKind = createFallbackIntentPlan(prompt).pageKind;
        if (profile && (pageKind === "marketing" || pageKind === "editorial")) {
            const reserved = shortlistRegisters(profile.registers, prompt, pageKind, styleIntent, priorRegisterSelections)[0]?.register.id;
            if (reserved)
                registerSelections[reserved] = (registerSelections[reserved] ?? 0) + 1;
        }
        // Scale-out: the HTML's durable home is object storage (R2 in prod, local-fs in dev). composeVibe
        // already returns the HTML in memory, so put it straight from `result.html` (no disk read-back) and
        // carry the key onto the row. The disk file composeVibe wrote stays as the loadDesignBlob fallback.
        let objectKey;
        try {
            objectKey = await putDesignHtml(result.designId, result.html);
        }
        catch (storeErr) {
            console.error("[asa] object-store put for durable storage failed:", storeErr);
        }
        try {
            await saveDesign({
                id: result.designId,
                prompt,
                filepath: result.filepath,
                archetypeId: result.archetype.id,
                ...(objectKey !== undefined ? { objectKey } : {}),
                ...(boardId !== undefined ? { boardId } : {}),
                ...(stylePreset !== undefined ? { stylePreset } : {}),
                // Phase 1/2 — carry the vibe's reprojectable bench-asset specs (Picasso illustrations) into
                // designs.assets so click-in re-attaches them to the committed manifest (getDesignAssets).
                ...(result.assets && result.assets.length > 0 ? { assets: result.assets } : {}),
                // The resolved identity, restart-durable in designs.ds — click-in commits and the feed
                // Style-Dropper read it back DB-first (the retired `.ds.json` sidecar captured the same thing).
                ...(result.designSystem ? { ds: result.designSystem } : {}),
            });
        }
        catch (dbErr) {
            console.error("[asa] DB save failed:", dbErr);
        }
        // ASA v7 migration seam. `shadow` remains detached; `direct` waits for the governed v7 result so
        // vibe_complete points at the selected source. V6 remains persisted in either mode for rollback.
        const v7Task = scheduleV7Generation({
            legacyDesignId: result.designId,
            prompt,
            ...(result.designSystem ? { designSystem: result.designSystem } : {}),
            ...(styleIntent ? { styleIntent } : {}),
            ...(mediaAssets.length > 0 ? { assets: mediaAssets } : {}),
            priorRegisterSelections,
        }, result.assets ?? []);
        if (v7ShadowConfig().mode === "direct") {
            await v7Task;
            const publication = await readActiveV7Publication(currentTenant(), result.designId).catch(() => null);
            if (publication) {
                const loaded = await loadV7Artifact(publication.runId).catch(() => null);
                if (loaded?.ok)
                    result.resolvedV7Style = loaded.artifact.document.style;
            }
        }
    };
}
const activeV7ShadowRuns = new Set();
/** Start v7 after v6 persistence without delaying the existing vibe_complete event. */
function scheduleV7Generation(input, legacyAssets = []) {
    const tenantId = currentTenant();
    const startedAt = Date.now();
    const task = (async () => {
        let shadow;
        let config;
        try {
            config = v7ShadowConfig();
            let runInput = input;
            if (config.mode !== "off" && legacyAssets.length > 0) {
                const projection = await projectV6BenchAssets(input.legacyDesignId, legacyAssets, {
                    renderVectorSource: (source) => benchClient.recolorFromIr(source),
                    loadRenderedAsset: async (renderedPath) => {
                        const url = new URL(renderedPath, "https://asa.invalid");
                        const match = /^\/vibes\/([^/]+)\/([^/]+)$/.exec(url.pathname);
                        return match ? loadVibeAsset(match[1], match[2]) : null;
                    },
                    ingestRasterAsset: ({ body, mimeType, description }) => registerV7RasterAsset({
                        bytes: body,
                        declaredMimeType: mimeType,
                        description,
                        tenantId,
                    }),
                });
                if (projection.issues.length > 0)
                    console.warn(`[asa:v7] projected ${projection.assets.length}/${legacyAssets.length} v6 assets for ${input.legacyDesignId}`, JSON.stringify(projection.issues));
                if (projection.assets.length > 0) {
                    const merged = [...(runInput.assets ?? []), ...projection.assets];
                    const unique = merged.filter((asset, index) => merged.findIndex((candidate) => candidate.id === asset.id) === index);
                    runInput = { ...runInput, assets: unique.slice(0, 32) };
                }
            }
            shadow = await runV7ShadowGeneration(runInput, {
                mode: config.mode,
                authorMode: config.authorMode,
                distinctivenessMode: config.distinctivenessMode,
                maxToolCalls: config.maxToolCalls,
                maxArtistryRepairs: config.maxArtistryRepairs,
                createCreativeAssetSurface: (designSystem) => createDavinciBenchAssetSurface(createPersistentDavinciBenchExecutor({
                    designSystem,
                    workspaceId: input.legacyDesignId,
                }), input.legacyDesignId),
            });
        }
        catch (error) {
            shadow = { status: "failed", error: error instanceof Error ? error.message : String(error) };
        }
        try {
            if (shadow.status === "failed") {
                console.error(`[asa:v7] shadow generation failed for ${input.legacyDesignId}:`, shadow.error);
            }
            else if (shadow.status === "complete" || shadow.status === "rejected") {
                console.log(`[asa:v7] shadow artifact committed: ${shadow.artifact.manifestKey}`);
                if (shadow.status === "rejected") {
                    console.warn(`[asa:v7] Phase 3 rejected ${input.legacyDesignId}: ${shadow.reason}`);
                }
                if (shadow.visualDistinctiveness) {
                    const distances = shadow.visualDistinctiveness.candidates.flatMap((candidate) => candidate.pairwise.map((measurement) => measurement.distance));
                    console.log("[asa:v7] distinctiveness telemetry", JSON.stringify({
                        legacyDesignId: input.legacyDesignId,
                        algorithm: shadow.visualDistinctiveness.algorithm,
                        candidateCount: shadow.visualDistinctiveness.candidates.length,
                        accepted: shadow.visualDistinctiveness.acceptedCandidateIds.length,
                        eliminated: shadow.visualDistinctiveness.eliminatedCandidateIds.length,
                        pendingJudgement: shadow.visualDistinctiveness.pendingCandidateIds.length,
                        artistryRepairs: shadow.artistryRepairs.length,
                        minimumPairwiseDistance: distances.length > 0 ? Math.min(...distances) : null,
                        captureCount: shadow.visualDistinctiveness.candidates.reduce((sum, candidate) => sum + candidate.captures.length, 0),
                    }));
                }
            }
            if (shadow.status !== "disabled" && config) {
                await upsertV7ShadowTelemetry(buildV7ShadowTelemetryRecord(input, shadow, {
                    tenantId,
                    authorMode: config.authorMode,
                    distinctivenessMode: config.distinctivenessMode,
                    latencyMs: Date.now() - startedAt,
                }));
            }
        }
        catch (error) {
            // The index is operational metadata, never the commit boundary. The object-store artifact remains
            // authoritative and a telemetry outage must not affect the already-completed v6 generation.
            console.error(`[asa:v7] telemetry index failed for ${input.legacyDesignId}:`, error);
        }
        if (config?.mode === "direct" && shadow.status === "complete") {
            try {
                const loaded = await loadV7Artifact(shadow.artifact.manifest.runId, { tenantId });
                if (!loaded.ok)
                    throw new Error(loaded.diagnostics.map((item) => item.message).join("; "));
                const artifact = loaded.artifact;
                const eligibility = assessV7PublishEligibility({
                    archetypeId: artifact.document.identity.archetypeId,
                    artistry: artifact.artistry,
                    registerMode: config.registerMode,
                });
                if (!eligibility.eligible) {
                    throw new Error(`publication gate blocked: ${eligibility.blockers.join(", ")}`);
                }
                await activateV7Publication({
                    tenantId,
                    legacyDesignId: input.legacyDesignId,
                    runId: artifact.manifest.runId,
                    artifactManifestKey: shadow.artifact.manifestKey,
                    artifactManifestDigest: v7Sha256(canonicalV7Json(artifact.manifest)),
                    documentId: artifact.document.id,
                    candidateId: eligibility.candidateId,
                    publishedBy: currentContext().userId,
                });
                console.log(`[asa:v7] direct output activated for ${input.legacyDesignId}`);
            }
            catch (error) {
                // Direct mode remains fail-safe: if immutable re-read or publication fails, v6 stays canonical.
                console.error(`[asa:v7] direct activation failed for ${input.legacyDesignId}; retaining v6:`, error);
            }
        }
    })();
    activeV7ShadowRuns.add(task);
    void task.finally(() => activeV7ShadowRuns.delete(task));
    return task;
}
/** Give background shadow writes a bounded chance to commit before storage dependencies are closed. */
async function drainV7ShadowRuns() {
    if (activeV7ShadowRuns.size === 0)
        return;
    const configured = Number(process.env["ASA_V7_SHADOW_DRAIN_MS"] ?? 25_000);
    const timeoutMs = Number.isFinite(configured) ? Math.max(1_000, configured) : 25_000;
    await Promise.race([
        Promise.allSettled([...activeV7ShadowRuns]),
        new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
}
// ─── GET /health ──────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
    // Embedded OpenPencil is on by default now that the canvas is vendored in-tree
    // and ASA manages its server; set OPENPENCIL_ENABLED=false to opt out. The PWA
    // is served same-origin at /openpencil-app; `?embed` opens the automation bridge.
    const openpencilEnabled = process.env["OPENPENCIL_ENABLED"] !== "false";
    const openpencilPwaUrl = process.env["OPENPENCIL_PWA_URL"] ??
        `http://localhost:${process.env["PORT"] ?? "3721"}/openpencil-app/?embed`;
    // The sandbox origin untrusted design HTML is served from (Phase 4d). null ⇒ same-origin (dev). The SPA
    // builds iframe srcs from its own VITE_DESIGNS_ORIGIN (build-time); this is exposed for parity/observability.
    const v7 = v7ShadowConfig();
    res.json({
        status: "ok",
        openpencilEnabled,
        openpencilPwaUrl,
        designsOrigin: designsOrigin() ?? null,
        v7: {
            mode: v7.mode,
            authorMode: v7.authorMode,
            distinctivenessMode: v7.distinctivenessMode,
            registerMode: v7.registerMode,
            designsOriginRouting: designsOriginRouting(),
        },
    });
});
// ─── GET /ready — readiness probe for LB gating (Phase 5) ─────────────────────
// /health is liveness (the process is up); /ready is readiness (its dependencies are reachable). A load
// balancer / orchestrator routes traffic only to READY instances, so a replica whose DB, Redis, or object
// store is unreachable is pulled from rotation instead of serving 500s. 503 when any dependency is down.
app.get("/ready", async (_req, res) => {
    const [db, redis, storage] = await Promise.all([
        getPool().query("SELECT 1").then(() => true).catch(() => false),
        pingQueue(),
        // head() a sentinel key: reachable ⇒ resolves (value or null); unreachable ⇒ throws. Local-fs never
        // throws, so it always reports ready (correct — there's no remote to be unreachable).
        getObjectStore().head("__ready_probe__").then(() => true).catch(() => false),
    ]);
    const ready = db && redis && storage;
    res.status(ready ? 200 : 503).json({ ready, checks: { db, redis, storage }, role: asaRole() });
});
// ─── GET /usage — this tenant's generation budget for the current period (Phase 4c) ──
// Lets a client show remaining budget / a soft warning. `enabled:false` means generation is unmetered.
app.get("/usage", async (_req, res, next) => {
    try {
        const q = quotaConfig();
        if (!q.enabled) {
            res.json({ enabled: false });
            return;
        }
        const period = periodKey(q.period);
        const used = await readUsage(currentTenant(), period);
        res.json({
            enabled: true,
            limit: q.limit,
            used,
            remaining: Math.max(0, q.limit - used),
            period,
            resetAt: periodResetAt(q.period).toISOString(),
        });
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /v7/telemetry — tenant-scoped shadow comparison and calibration view ──
app.get("/v7/telemetry", async (req, res, next) => {
    try {
        const rawDays = typeof req.query["days"] === "string" ? Number(req.query["days"]) : 30;
        const rawLimit = typeof req.query["limit"] === "string" ? Number(req.query["limit"]) : 25;
        if (!Number.isFinite(rawDays) || !Number.isInteger(rawDays) || rawDays < 1 || rawDays > 365 ||
            !Number.isFinite(rawLimit) || !Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 100) {
            res.status(400).json({ error: "days must be 1..365 and limit must be 1..100" });
            return;
        }
        res.json(await readV7TelemetrySummary(currentTenant(), { windowDays: rawDays, recentLimit: rawLimit }));
    }
    catch (error) {
        next(error);
    }
});
// ─── GET /v7/calibration — fixed-corpus coverage and descriptive distributions ──
app.get("/v7/calibration", async (req, res, next) => {
    try {
        const rawDays = typeof req.query["days"] === "string" ? Number(req.query["days"]) : 90;
        if (!Number.isFinite(rawDays) || !Number.isInteger(rawDays) || rawDays < 1 || rawDays > 365) {
            res.status(400).json({ error: "days must be an integer from 1 to 365" });
            return;
        }
        const samples = await readV7CalibrationSamples(currentTenant(), V7_MARKETING_CALIBRATION_CORPUS.cases.map((item) => v7PromptDigest(item.prompt)), { windowDays: rawDays });
        res.json(analyzeV7Calibration(V7_MARKETING_CALIBRATION_CORPUS, samples));
    }
    catch (error) {
        next(error);
    }
});
function countV7Components(nodes) {
    let count = 0;
    const visit = (node) => {
        count += 1;
        Object.values(node.slots).forEach((children) => children.forEach(visit));
    };
    nodes.forEach(visit);
    return count;
}
function summarizeV7Artifact(artifact, registerMode) {
    const archetypeId = artifact.document.identity.archetypeId;
    const candidate = artifact.artistry.rendered?.candidates.find((item) => item.archetypeId === archetypeId) ?? null;
    const scores = candidate?.judgement ?? candidate?.evidence ?? null;
    const eligibility = assessV7PublishEligibility({ archetypeId, artistry: artifact.artistry, registerMode });
    return {
        document: {
            id: artifact.document.id,
            title: artifact.document.title ?? artifact.compiled.title,
            kind: artifact.document.kind,
            archetypeId,
            componentCount: countV7Components(artifact.compiled.nodes),
            catalogDigest: artifact.catalog.digest,
        },
        artistry: {
            decision: artifact.artistry.decision ?? "unassessed",
            publishable: eligibility.eligible,
            blockers: eligibility.eligible ? [] : eligibility.blockers,
            static: artifact.artistry.static,
            rendered: candidate ? {
                candidateId: candidate.candidateId,
                status: candidate.status,
                verifierScore: scores?.verifierScore ?? null,
                signatureLegibilityScore: scores?.signatureLegibilityScore ?? null,
                genericityScore: scores?.genericityScore ?? null,
                minimumPairwiseDistance: candidate.assessment?.minimumPairwiseDistance ??
                    (candidate.pairwise.length ? Math.min(...candidate.pairwise.map((item) => item.distance)) : null),
                findings: candidate.judgement?.findings ?? candidate.assessment?.findings ?? [],
            } : null,
            repairs: (artifact.artistry.repairs ?? []).map((repair) => ({
                iteration: repair.iteration,
                summary: repair.summary,
                targetNodeIds: repair.targetNodeIds,
                findings: repair.findings,
                operationCount: repair.operations.length,
            })),
        },
    };
}
async function ownedV7Run(designId) {
    const design = await getOwnedDesign(designId);
    if (!design)
        return { design: null, run: null };
    return { design, run: await readV7RunForLegacyDesign(currentTenant(), designId) };
}
// ─── v7 design comparison + governed activation ──────────────────────────────
app.get("/v7/designs/:id", async (req, res, next) => {
    try {
        const id = req.params.id;
        const { design, run } = await ownedV7Run(id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        const publication = await readActiveV7Publication(currentTenant(), id);
        if (!run) {
            res.json({ state: "pending", designId: id, activeSource: publication ? "v7" : "v6", publication });
            return;
        }
        if (!run.artifactManifestKey) {
            res.json({ state: "failed", designId: id, activeSource: publication ? "v7" : "v6", run, publication });
            return;
        }
        const loaded = await loadV7Artifact(run.runId);
        if (!loaded.ok) {
            res.status(409).json({
                error: "The v7 artifact did not pass integrity verification",
                diagnostics: loaded.diagnostics,
            });
            return;
        }
        res.json({
            state: "ready",
            designId: id,
            activeSource: publication ? "v7" : "v6",
            run,
            publication,
            artifact: summarizeV7Artifact(loaded.artifact, v7ShadowConfig().registerMode),
        });
    }
    catch (error) {
        next(error);
    }
});
app.get("/v7/designs/:id/preview", async (req, res, next) => {
    try {
        const id = req.params.id;
        const { design, run } = await ownedV7Run(id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        if (!run?.artifactManifestKey) {
            res.status(404).json({ error: "No committed v7 preview exists for this design" });
            return;
        }
        const loaded = await loadV7Artifact(run.runId);
        if (!loaded.ok) {
            res.status(409).json({ error: "The v7 artifact did not pass integrity verification", diagnostics: loaded.diagnostics });
            return;
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "private, no-store");
        applyV7SandboxHeaders(res);
        res.send(injectTargetingBridge(loaded.artifact.html));
    }
    catch (error) {
        next(error);
    }
});
app.get("/v7/designs/:id/v6-preview", async (req, res, next) => {
    try {
        const id = req.params.id;
        const design = await getOwnedDesign(id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        const html = await loadDesignBlob(id, design.filepath);
        if (html === null) {
            res.status(404).json({ error: "Design HTML not found" });
            return;
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "private, no-store");
        applySandboxHeaders(res);
        res.send(injectTargetingBridge(html));
    }
    catch (error) {
        next(error);
    }
});
app.post("/v7/designs/:id/publish", async (req, res, next) => {
    try {
        const id = req.params.id;
        const { design, run } = await ownedV7Run(id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        if (!run?.artifactManifestKey) {
            res.status(409).json({ error: "No committed v7 artifact exists for this design" });
            return;
        }
        const loaded = await loadV7Artifact(run.runId);
        if (!loaded.ok) {
            res.status(409).json({ error: "The v7 artifact did not pass integrity verification", diagnostics: loaded.diagnostics });
            return;
        }
        const artifact = loaded.artifact;
        const eligibility = assessV7PublishEligibility({
            archetypeId: artifact.document.identity.archetypeId,
            artistry: artifact.artistry,
            registerMode: v7ShadowConfig().registerMode,
        });
        if (!eligibility.eligible) {
            res.status(409).json({ error: "V7 publication is blocked by rollout or distinctiveness policy", blockers: eligibility.blockers });
            return;
        }
        const publication = await activateV7Publication({
            tenantId: currentTenant(),
            legacyDesignId: id,
            runId: run.runId,
            artifactManifestKey: run.artifactManifestKey,
            artifactManifestDigest: v7Sha256(canonicalV7Json(artifact.manifest)),
            documentId: artifact.document.id,
            candidateId: eligibility.candidateId,
            publishedBy: currentContext().userId,
        });
        res.status(201).json({ activeSource: "v7", publication });
    }
    catch (error) {
        next(error);
    }
});
app.delete("/v7/designs/:id/publish", async (req, res, next) => {
    try {
        const id = req.params.id;
        if (!await getOwnedDesign(id)) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        await deactivateV7Publication(currentTenant(), id, currentContext().userId);
        res.json({ activeSource: "v6" });
    }
    catch (error) {
        next(error);
    }
});
// ─── GET /stream/:jobId — SSE endpoint ───────────────────────────────────────
app.get("/stream/:jobId", async (req, res) => {
    const { jobId } = req.params;
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();
    // Replay everything after the client's Last-Event-ID (EventSource sets this from our `id:` fields).
    const lastId = Number(req.headers["last-event-id"]);
    const since = Number.isFinite(lastId) && lastId > 0 ? lastId : 0;
    // Register this socket. The connection buffers any live event that arrives before the durable replay
    // finishes, so a higher-seq live event can't shadow still-unsent lower replay seqs.
    sseConns.set(res, new SseConnection(since, (_seq, frame) => res.write(frame)));
    let clients = sseClients.get(jobId);
    if (!clients) {
        clients = [];
        sseClients.set(jobId, clients);
    }
    clients.push(res);
    let closed = false;
    req.on("close", () => {
        closed = true;
        sseConns.delete(res);
        const list = sseClients.get(jobId);
        if (list) {
            const idx = list.indexOf(res);
            if (idx !== -1)
                list.splice(idx, 1);
            if (list.length === 0) {
                sseClients.delete(jobId);
                if (sseBus) {
                    sseSubscribed.delete(jobId);
                    void sseBus.unsubscribe(jobId);
                }
            }
        }
    });
    // Ensure the Redis channel subscription is LIVE before we snapshot the durable log — otherwise an
    // event published after the replay query but before SUBSCRIBE registers would be delivered by neither
    // path. The subscription is per-job (ref-counted); every connection awaits the same promise.
    if (sseBus) {
        let sub = sseSubscribed.get(jobId);
        if (!sub) {
            sub = sseBus.subscribe(jobId, deliverLocal);
            sseSubscribed.set(jobId, sub);
        }
        try {
            await sub;
        }
        catch (err) {
            console.error(`[asa] sse subscribe failed (${jobId}):`, err);
            sseSubscribed.delete(jobId); // let the next connection retry the subscribe
        }
    }
    if (closed)
        return; // client hung up during the await
    // Replay the backlog after Last-Event-ID (a restart delivers the boot sweep's terminal job_error so the
    // webview stops spinning; a live blip fills the gap), then flush the events that buffered during it.
    const conn = sseConns.get(res);
    try {
        const events = await jobLog.replay(jobId, since);
        for (const { seq, event } of events)
            conn?.replayEvent(seq, sseFrame(seq, event));
    }
    catch (err) {
        console.error(`[asa] stream replay failed (${jobId}):`, err);
    }
    conn?.finishReplay();
});
// ─── POST /generate ───────────────────────────────────────────────────────────
/** Cap on the INITIAL batch (fast first paint). The feed grows past it via /append. */
const INITIAL_BATCH_MAX = Math.max(1, Number(process.env["ASA_INITIAL_BATCH_MAX"] ?? 12));
/** Opt-in: generate one bespoke Sanji mark per job (an extra LLM call) and recolor it per variant. */
const FANOUT_LOGO = process.env["ASA_FANOUT_LOGO"] === "true";
/** Logo deps wired to the bench client + the fan-out sidecar host (only used when FANOUT_LOGO). */
const logoFanoutDeps = {
    generateLogo: (ds) => benchClient.generateLogo(ds),
    recolorFromIr: (ir) => benchClient.recolorFromIr(ir),
    hostLogo: writeFanoutLogo,
    logoUrl: fanoutLogoUrl,
};
// ─── Generation job runners (dispatched by the queue worker, or called directly when no Redis) ──────
// The batch + append orchestration bodies, extracted from the route handlers so the SAME code runs
// whether it's dequeued by a BullMQ worker or invoked in-process. They never touch `res` (the handler
// has already replied with the jobId) and never throw — a failure surfaces as a job_error SSE event, so
// the BullMQ job completes (generation isn't idempotent; see queue.ts on why we don't auto-retry).
/** Run a fresh batch: persist the job row, classify, fan out, then remember directions for /append. */
async function runBatchJob(data) {
    const { jobId, prompt, count, boardId, stylePresetId, enableCritique, seedPalette, styleIntent, mediaAssetIds } = data;
    try {
        const mediaAssets = await loadRegisteredV7RasterAssets(currentTenant(), mediaAssetIds ?? []);
        // Persist the job row before the (LLM) classification so even a restart DURING classification is
        // recoverable — the boot sweep flips it to 'orphaned' and the reconnecting webview sees the failure
        // instead of spinning. Directions/productContext fill in below as they're computed.
        await saveJobSafe({
            id: jobId, prompt, productContext: null, directions: null, count,
            boardId: boardId ?? null, stylePreset: null, enableCritique: enableCritique === true, status: "running",
            mediaAssetIds: mediaAssetIds ?? [],
        });
        // Style preset (if requested) before classification, so it can influence variation seeding later.
        const stylePreset = stylePresetId ? (await getStylePreset(stylePresetId))?.preset : undefined;
        const productContext = await classifyProduct(prompt);
        // Upgrade the row now that productContext + the resolved preset exist — everything an /append needs
        // to rehydrate this job after a restart (directions still arrive via onDirections below).
        await saveJobSafe({
            id: jobId, prompt, productContext, directions: null, count,
            boardId: boardId ?? null, stylePreset: stylePreset ?? null, enableCritique: enableCritique === true, status: "running",
            mediaAssetIds: mediaAssetIds ?? [],
        });
        const { directions } = await runGenerationBatch({
            jobId, prompt, variantCount: count, productContext,
            inspirationContext: EMPTY_INSPIRATION, variationVectors: [],
            ...(boardId !== undefined ? { boardId } : {}),
            ...(stylePreset !== undefined ? { stylePreset } : {}),
            ...(enableCritique === true ? { enableCritique: true } : {}),
            ...(seedPalette ? { seedPalette } : {}),
            ...(styleIntent ? { styleIntent } : {}),
        }, (event) => broadcastSse(jobId, event), makePersistVibe(prompt, boardId, stylePreset, styleIntent, mediaAssets), {
            onDirections: (dirs) => void updateJobDirectionsSafe(jobId, dirs),
            ...(FANOUT_LOGO ? { logo: logoFanoutDeps } : {}),
        });
        // Remember the selected directions so the user can append more variants to this feed. The tenant is
        // the job's owner (runBatchJob runs inside runInTenant(job tenant) on the worker, or the request
        // tenant on the direct path) — /append gates on it.
        rememberJob(jobId, {
            tenantId: currentTenant(),
            prompt, productContext, directions, count,
            ...(boardId !== undefined ? { boardId } : {}),
            ...(stylePreset !== undefined ? { stylePreset } : {}),
            ...(enableCritique === true ? { enableCritique: true } : {}),
            ...(styleIntent ? { styleIntent } : {}),
            ...(mediaAssetIds?.length ? { mediaAssetIds } : {}),
            appending: false,
        });
    }
    catch (err) {
        console.error("[asa] Generation error:", err);
        broadcastSse(jobId, { type: "job_error", jobId, error: err instanceof Error ? err.message : String(err) });
    }
}
/** Run one append wave: rehydrate the job's directions/context and continue the divergence sequence. */
async function runAppendJob(data) {
    const { jobId, startIndex, count } = data;
    // Single try/finally around EVERYTHING (including getActiveJob) so the cross-process append lock is
    // released on every exit — the early "job vanished" return must not leak it (a leak wedges /append with
    // 409 until the TTL, ~10 min).
    let job = null;
    try {
        job = await getActiveJob(jobId);
        if (!job) {
            broadcastSse(jobId, { type: "job_error", jobId, error: "append job vanished (unknown or expired)" });
            return;
        }
        const mediaAssets = await loadRegisteredV7RasterAssets(currentTenant(), job.mediaAssetIds ?? []);
        // Mark running so a restart DURING this wave is swept to 'orphaned' (terminal), not left spinning.
        await updateJobStatusSafe(jobId, "running");
        await appendVibes({
            jobId, prompt: job.prompt, variantCount: count, productContext: job.productContext,
            inspirationContext: EMPTY_INSPIRATION, variationVectors: [],
            ...(job.boardId !== undefined ? { boardId: job.boardId } : {}),
            ...(job.stylePreset !== undefined ? { stylePreset: job.stylePreset } : {}),
            ...(job.enableCritique ? { enableCritique: true } : {}),
            ...(job.styleIntent ? { styleIntent: job.styleIntent } : {}),
        }, job.directions, startIndex, count, (event) => broadcastSse(jobId, event), makePersistVibe(job.prompt, job.boardId, job.stylePreset, job.styleIntent, mediaAssets));
        // Re-emit job_complete with the cumulative count so the UI re-arms the load-more trigger.
        broadcastSse(jobId, { type: "job_complete", jobId, completedCount: job.count });
    }
    catch (err) {
        broadcastSse(jobId, { type: "job_error", jobId, error: err instanceof Error ? err.message : String(err) });
    }
    finally {
        // Release the append guard on EVERY exit (incl. the early "job vanished" return). The worker that runs
        // the wave may be a DIFFERENT process than the API that claimed it, so the shared (Redis) lock is
        // authoritative; the in-memory flag is the no-queue path.
        if (job)
            job.appending = false;
        if (isQueueEnabled())
            await releaseAppendLock(jobId);
    }
}
/** BullMQ processor — dispatches a dequeued job to the right runner by its kind. Re-establishes the
 *  job's tenant context (the worker runs outside the request that enqueued it) so generated artifacts +
 *  their object keys land under the right tenant. */
async function processGenerationJob(job) {
    await runInTenant({ tenantId: job.data.tenantId, userId: "worker" }, async () => {
        if (job.data.kind === "batch")
            await runBatchJob(job.data);
        else
            await runAppendJob(job.data);
    });
}
// The generation worker. In the `worker` role it's the whole job of the process; in the `api` role it's
// EMBEDDED (dev + single-node default) so its SSE events reach in-process clients. Held for graceful
// shutdown. Cross-instance SSE (the Redis bus) is what lets a DEDICATED worker's events still reach API
// clients on other processes — so once a worker fleet runs, the API sets ASA_EMBED_WORKER=false.
let generationWorker;
/** Create + wire the BullMQ generation worker (shared by both roles). */
function startGenerationWorker(context) {
    generationWorker = createGenerationWorker(processGenerationJob);
    generationWorker.on("failed", (job, err) => console.error(`[asa] generation job ${job?.id} failed:`, err));
    console.log(`[asa] ${context} generation worker started (concurrency ASA_GEN_CONCURRENCY)`);
}
/** API role only: run the worker IN-PROCESS unless a dedicated fleet is handling it (ASA_EMBED_WORKER=false)
 *  or there's no queue. Now that the `worker` role exists, opting out is valid (not ignored). */
function startEmbeddedWorkerIfEnabled() {
    if (!isQueueEnabled())
        return; // no Redis → /generate dispatches in-process directly
    if (process.env["ASA_EMBED_WORKER"] === "false") {
        console.log("[asa] embedded worker disabled (ASA_EMBED_WORKER=false) — a dedicated ASA_ROLE=worker fleet must consume the queue");
        return;
    }
    startGenerationWorker("embedded");
}
/**
 * V7-only generation. Unlike POST /generate, no V6 vibe is composed: the design system is resolved
 * from the archetype (a pure function), V7 authors and renders the page, and the same rendered gate
 * and publication boundary decide whether it becomes the served design. One engine, one pass.
 */
app.post("/v7/generate", async (req, res, next) => {
    const body = (req.body ?? {});
    if (typeof body.prompt !== "string" || body.prompt.trim() === "") {
        res.status(400).json({ error: "prompt is required" });
        return;
    }
    for (const field of ["archetypeId", "registerId", "boardId"]) {
        if (body[field] !== undefined && typeof body[field] !== "string") {
            res.status(400).json({ error: `${field} must be a string` });
            return;
        }
    }
    if (body.variantSeed !== undefined && !Number.isInteger(body.variantSeed)) {
        res.status(400).json({ error: "variantSeed must be an integer" });
        return;
    }
    if (body.authorMode !== undefined && body.authorMode !== "agent" && body.authorMode !== "seed") {
        res.status(400).json({ error: 'authorMode must be "agent" or "seed"' });
        return;
    }
    try {
        const result = await runStandaloneV7Generation({
            prompt: body.prompt.trim(),
            ...(typeof body.archetypeId === "string" ? { archetypeId: body.archetypeId } : {}),
            ...(typeof body.registerId === "string" ? { registerId: body.registerId } : {}),
            ...(typeof body.boardId === "string" ? { boardId: body.boardId } : {}),
            ...(typeof body.variantSeed === "number" ? { variantSeed: body.variantSeed } : {}),
            ...(body.authorMode === "seed" || body.authorMode === "agent" ? { authorMode: body.authorMode } : {}),
        }, {
            createCreativeAssetSurface: (designSystem) => createDavinciBenchAssetSurface(createPersistentDavinciBenchExecutor({ designSystem, workspaceId: "v7-standalone" }), "v7-standalone"),
        });
        // A refusal is a result, not a server error: the caller needs to know which gate said no.
        // A failed run's reason must outlive the HTTP response — the browser toast is the only other
        // place it exists, and an audit that depends on a dismissed toast is not an audit.
        if (result.status === "failed")
            console.error(`[asa:v7] standalone run ${result.designId} failed: ${result.error}`);
        else if (result.status !== "complete")
            console.warn(`[asa:v7] standalone run ${"designId" in result ? result.designId : "?"} ${result.status}${"reason" in result && result.reason ? `: ${result.reason}` : ""}`);
        const status = result.status === "complete" ? 201
            : result.status === "failed" ? 502
                : result.status === "disabled" ? 409
                    : 200;
        res.status(status).json(result);
    }
    catch (error) {
        next(error);
    }
});
app.post("/generate", async (req, res, next) => {
    if (!isGenerateRequest(req.body)) {
        res.status(400).json({ error: "prompt is required" });
        return;
    }
    const body = req.body;
    const { prompt, variantCount = 3, boardId, stylePresetId, enableCritique } = body;
    const resolvedStyleIntent = resolveV7StyleIntentOwnership(body.styleIntent);
    if (!resolvedStyleIntent.ok) {
        res.status(400).json({ error: resolvedStyleIntent.error });
        return;
    }
    const styleIntent = resolvedStyleIntent.value;
    const mediaAssetIds = body.mediaAssetIds ?? [];
    try {
        await loadRegisteredV7RasterAssets(currentTenant(), mediaAssetIds);
    }
    catch (error) {
        res.status(400).json({ error: error instanceof Error ? error.message : String(error) });
        return;
    }
    // Initial paint stays modest for a fast first screen; the feed grows past this via
    // POST /generate/:jobId/append (intra-archetype divergence deepens each direction).
    const count = Math.min(Math.max(1, variantCount), INITIAL_BATCH_MAX);
    const jobId = uuidv4();
    // Phase 6 — style seed: pin the batch's base palette to a reference aesthetic, either an explicit
    // palette or a named colorMood from the curated tables. The whole batch diverges around it.
    const styleSeed = body.styleSeed;
    let seedPalette;
    if (styleSeed?.palette && typeof styleSeed.palette === "object") {
        seedPalette = styleSeed.palette;
    }
    else if (styleSeed?.colorMood && Object.prototype.hasOwnProperty.call(COLOR_BY_MOOD, styleSeed.colorMood)) {
        // A named mood seeds the batch to that mood's canonical (index-0) palette.
        seedPalette = COLOR_BY_MOOD[styleSeed.colorMood][0];
    }
    // Quota gate (Phase 4c): reserve `count` vibes for this tenant's period before doing any work. 429 on
    // exhaustion. Disabled unless ASA_QUOTA_GENERATIONS is set, so dev/single-tenant is unmetered.
    if (!(await enforceQuota(res, count)))
        return;
    const jobData = {
        kind: "batch",
        jobId,
        tenantId: currentTenant(),
        prompt,
        count,
        ...(boardId !== undefined ? { boardId } : {}),
        ...(stylePresetId ? { stylePresetId } : {}),
        ...(enableCritique === true ? { enableCritique: true } : {}),
        ...(seedPalette ? { seedPalette } : {}),
        ...(styleIntent ? { styleIntent } : {}),
        ...(mediaAssetIds.length > 0 ? { mediaAssetIds } : {}),
    };
    // Enqueue when Redis is configured (a worker — embedded or dedicated — runs it); otherwise dispatch
    // in-process (zero-infra dev). Either way the client subscribes to /stream/:jobId for progress.
    if (isQueueEnabled()) {
        try {
            await enqueueBatch(jobData);
        }
        catch (err) {
            console.error("[asa] enqueue batch failed:", err);
            releaseReservedQuota(count); // the reserved vibes never ran — give the budget back
            res.status(503).json({ error: "generation queue unavailable" });
            return;
        }
        res.json({ jobId });
    }
    else {
        res.json({ jobId });
        // Direct dispatch (no queue): re-establish the tenant explicitly rather than leaning on ALS
        // propagating through this fire-and-forget — symmetric with the worker's processGenerationJob, so the
        // batch's saveDesign/rememberJob stamp jobData.tenantId regardless of how the task is scheduled.
        void runInTenant({ tenantId: jobData.tenantId, userId: "worker" }, () => runBatchJob(jobData));
    }
});
// ─── POST /generate/:jobId/append — grow the feed (intra-archetype divergence) ──
/** Vibes per append wave (the feed grows one wave per request). */
const APPEND_BATCH = Math.max(1, Number(process.env["ASA_APPEND_BATCH"] ?? 4));
app.post("/generate/:jobId/append", async (req, res) => {
    const { jobId } = req.params;
    // Rehydrates from the jobs table on a cache miss (restart / eviction) — this is what makes /append
    // survive a server restart instead of 404-ing the whole feed.
    const job = await getActiveJob(jobId);
    if (!job) {
        res.status(404).json({ error: "unknown or expired job" });
        return;
    }
    // Ownership gate: getActiveJob is a by-id capability read (shared with the public /stream route), so a
    // tenant must not be able to continue another tenant's job by guessing its id. 404 (not 403) so the
    // existence of a foreign job isn't confirmed.
    if (job.tenantId !== currentTenant()) {
        res.status(404).json({ error: "unknown or expired job" });
        return;
    }
    if (job.directions.archetypes.length === 0) {
        res.status(400).json({ error: "no directions to append" });
        return;
    }
    const requested = Number(req.body?.count);
    const count = Math.min(Math.max(1, Number.isFinite(requested) && requested > 0 ? requested : APPEND_BATCH), APPEND_BATCH);
    // Quota gate (Phase 4c) BEFORE claiming the wave lock — an exhausted tenant gets a clean 429 with no
    // lock churn. The reservation is rolled back below if the enqueue then fails.
    if (!(await enforceQuota(res, count)))
        return;
    // Claim the "one wave in flight per job" guard BEFORE reserving the cursor. Cross-process (Redis) when
    // the queue is on — the API and the worker that runs the wave may be different processes; in-memory
    // otherwise. runAppendJob's finally releases it.
    if (isQueueEnabled()) {
        let locked;
        try {
            locked = await acquireAppendLock(jobId); // a Redis error here must not become an unhandled rejection
        }
        catch (err) {
            console.error("[asa] acquireAppendLock failed:", err);
            releaseReservedQuota(count); // the wave never ran — return the reserved vibes
            res.status(503).json({ error: "generation queue unavailable" });
            return;
        }
        if (!locked) {
            releaseReservedQuota(count);
            res.status(409).json({ error: "append already in progress" });
            return;
        }
    }
    else {
        if (job.appending) {
            releaseReservedQuota(count);
            res.status(409).json({ error: "append already in progress" });
            return;
        }
        job.appending = true;
    }
    const startIndex = job.count;
    // Advance the cursor up front so the worker (which reads job.count for the job_complete total) and the
    // NEXT append both see the reserved range; the persisted count survives a restart.
    job.count += count;
    void updateJobCountSafe(jobId, job.count);
    const appendData = { kind: "append", jobId, tenantId: currentTenant(), startIndex, count };
    if (isQueueEnabled()) {
        try {
            await enqueueAppend(appendData);
        }
        catch (err) {
            // Roll the cursor back so a failed enqueue doesn't leave a permanent gap in the feed's index
            // sequence, release the guard so the feed isn't wedged, and return the reserved quota.
            console.error("[asa] enqueue append failed:", err);
            job.count -= count;
            void updateJobCountSafe(jobId, job.count);
            await releaseAppendLock(jobId);
            releaseReservedQuota(count);
            res.status(503).json({ error: "failed to enqueue append" });
            return;
        }
        res.json({ jobId, startIndex, count });
    }
    else {
        // Direct dispatch can't fail at an enqueue step; reply, then run. runAppendJob resets `appending`.
        // Re-establish the tenant explicitly (symmetric with the worker path) instead of relying on ALS
        // propagating through the fire-and-forget.
        res.json({ jobId, startIndex, count });
        void runInTenant({ tenantId: appendData.tenantId, userId: "worker" }, () => runAppendJob(appendData));
    }
});
// ─── POST /style-drop-vibe/:targetId — re-skin a FEED vibe with another vibe's identity ─
// Style-Dropper (pre-commit feed surface): copy a source vibe's visual tokens onto a target vibe and
// re-theme its page (Tier 1 only — inlined feed assets aren't recolored; the workbench surface is the
// full-fidelity one). Body: { sourceVibeId, groups? }. Reads each vibe's resolved DesignSystem from
// designs.ds (the identity persisted at gen).
app.post("/style-drop-vibe/:targetId", async (req, res, next) => {
    const { targetId } = req.params;
    const body = (req.body ?? {});
    if (!body.sourceVibeId || typeof body.sourceVibeId !== "string") {
        res.status(400).json({ error: "sourceVibeId is required" });
        return;
    }
    if (body.sourceVibeId === targetId) {
        res.status(400).json({ error: "source and target are the same vibe" });
        return;
    }
    try {
        const [target, source] = await Promise.all([getDesign(targetId), getDesign(body.sourceVibeId)]);
        if (!target?.filepath) {
            res.status(404).json({ error: "target vibe not found" });
            return;
        }
        if (!source?.filepath) {
            res.status(404).json({ error: "source vibe not found" });
            return;
        }
        const [targetDs, sourceDs] = await Promise.all([
            getDesignDs(targetId).catch(() => null),
            getDesignDs(body.sourceVibeId).catch(() => null),
        ]);
        if (!targetDs || !sourceDs) {
            res.status(409).json({ error: "a vibe has no resolved identity — re-generate the vibes" });
            return;
        }
        const html = await loadDesignBlob(targetId, target.filepath);
        if (!html) {
            // A transient read-miss must NOT retheme an empty string and persist it as the design's HTML.
            res.status(503).json({ error: "target vibe HTML is temporarily unavailable — retry" });
            return;
        }
        const groups = Array.isArray(body.groups) && body.groups.length > 0 ? body.groups : undefined;
        const merged = applyTokenEditToDs(targetDs, buildTokenEditFromDs(sourceDs, groups));
        const next = rethemePageHtml(html, merged);
        try {
            // Object storage is authoritative — write the HTML FIRST; only once it lands do we record the new
            // identity (designs.ds) + disk mirror, so a put failure can't leave ds ahead of the served HTML.
            await overwriteDesignHtml(targetId, next);
            await updateDesignDs(targetId, merged);
            await writeFile(target.filepath, next, "utf8").catch((e) => console.error("[asa] style-drop disk mirror failed (object storage is authoritative):", e));
        }
        catch (err) {
            console.error("[asa] persisting style-drop result failed:", err);
            res.status(502).json({ error: "failed to persist the re-skin — retry" });
            return;
        }
        res.json({ ok: true, rethemed: next !== html });
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /designs ─────────────────────────────────────────────────────────────
app.get("/designs", async (req, res, next) => {
    try {
        const boardId = typeof req.query["boardId"] === "string" ? req.query["boardId"] : undefined;
        const designs = await listDesigns(boardId);
        res.json(designs);
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /designs/:id ─────────────────────────────────────────────────────────
app.get("/designs/:id", async (req, res, next) => {
    try {
        const design = await getDesign(req.params.id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        res.json(design);
    }
    catch (err) {
        next(err);
    }
});
// ─── DELETE /designs/:id — remove a design (row + best-effort files) ─────────
app.delete("/designs/:id", async (req, res, next) => {
    try {
        const id = req.params.id;
        const tenantId = currentTenant();
        const v7RunIds = await listV7RunIdsForLegacyDesign(tenantId, id).catch((error) => {
            console.error("[asa:v7] could not inventory artifacts before design deletion:", error);
            return [];
        });
        const filepath = await deleteDesign(id);
        if (filepath === null) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        await deactivateV7Publication(tenantId, id, currentContext().userId).catch(() => false);
        // The DB row is the source of truth — best-effort cleanup of the object-store HTML + disk mirror.
        await getObjectStore().delete(htmlKeyFor(id)).catch(() => { });
        await rm(filepath, { force: true }).catch(() => { });
        if (v7RunIds.length > 0) {
            try {
                for (const runId of v7RunIds)
                    await purgeV7ArtifactRun(runId, { tenantId });
                await purgeV7MetadataForLegacyDesign(tenantId, id);
            }
            catch (error) {
                // Keep the metadata inventory when object erasure fails so an operator can safely retry it.
                console.error(`[asa:v7] design ${id} deleted but v7 retention cleanup needs retry:`, error);
            }
        }
        res.status(204).end();
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /design-file/:id — serves the raw HTML ──────────────────────────────
// (The old POST /__internal/seed-html backfill route is retired — deploy/backfill-object-store.ts
//  migrates legacy rows' HTML into object storage directly.)
app.get("/design-file/:id", async (req, res, next) => {
    try {
        const id = req.params.id;
        const design = await getDesign(id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        const publication = await readCapabilityActiveV7Publication(id);
        if (publication) {
            const loaded = await loadV7Artifact(publication.runId, { tenantId: publication.tenantId });
            if (!loaded.ok || v7Sha256(canonicalV7Json(loaded.artifact.manifest)) !== publication.artifactManifestDigest) {
                res.status(409).json({ error: "The active v7 artifact failed publication integrity verification" });
                return;
            }
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "private, no-store");
            res.setHeader("X-ASA-Design-Engine", "v7");
            applyV7SandboxHeaders(res);
            res.send(injectTargetingBridge(loaded.artifact.html));
            return;
        }
        // Designs mutate on refine/style-drop, so cache conditionally (express's
        // auto-ETag turns revalidations into 304s) — never immutable.
        const CACHE_CONTROL = "private, max-age=300";
        // Object storage (R2/local) → `html` column → disk, via the shared blob policy. The prod edge
        // Worker still R2-serves this route ahead of the container; this is the origin + fallback.
        const html = await loadDesignBlob(id, design.filepath);
        if (html === null) {
            res.status(404).json({ error: "Design HTML not found" });
            return;
        }
        // Phase 4d: served from the sandbox designs origin — harden + inject the canvas targeting bridge (the
        // parent can't read this frame's DOM cross-origin, so element-picking runs in the frame over postMessage).
        res.setHeader("Content-Type", "text/html");
        res.setHeader("Cache-Control", CACHE_CONTROL);
        res.setHeader("X-ASA-Design-Engine", "v6");
        applySandboxHeaders(res);
        res.send(injectTargetingBridge(html));
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /boards ─────────────────────────────────────────────────────────────
app.post("/boards", async (req, res, next) => {
    const name = req.body.name;
    if (typeof name !== "string" || name.trim() === "") {
        res.status(400).json({ error: "name is required" });
        return;
    }
    try {
        const board = await createBoard(name.trim());
        res.status(201).json(board);
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /boards ──────────────────────────────────────────────────────────────
app.get("/boards", async (_req, res, next) => {
    try {
        res.json(await listBoards());
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /style-presets ───────────────────────────────────────────────────────
app.get("/style-presets", async (_req, res, next) => {
    try {
        res.json(await listStylePresets());
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /fork/:id ───────────────────────────────────────────────────────────
app.post("/fork/:id", async (req, res, next) => {
    if (!isForkRequest(req.body)) {
        res.status(400).json({ error: "designId required in body" });
        return;
    }
    try {
        const body = req.body;
        const originalDesign = await getDesign(req.params.id);
        if (!originalDesign) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        // Re-use original variation vector if no new prompt variation was requested
        const prompt = body.newPrompt ?? originalDesign.prompt;
        const jobId = uuidv4();
        res.json({ jobId });
        void (async () => {
            try {
                const productContext = await classifyProduct(prompt);
                const variantCount = Math.max(1, body.variantCount ?? 1);
                const forkBoardId = originalDesign.boardId ?? undefined;
                await runGenerationBatch({
                    jobId,
                    prompt,
                    variantCount,
                    productContext,
                    inspirationContext: EMPTY_INSPIRATION,
                    variationVectors: [],
                    ...(forkBoardId !== undefined ? { boardId: forkBoardId } : {}),
                }, (event) => broadcastSse(jobId, event), 
                // The shared persistence path — it also stores the resolved DesignSystem (designs.ds), which
                // the Style-Dropper and click-in commit read; an inline duplicate here used to drop it, so
                // every FORKED vibe committed a canonical (wrong) identity and style-drop 409'd on it.
                makePersistVibe(prompt, forkBoardId, undefined));
            }
            catch (err) {
                broadcastSse(jobId, { type: "job_error", jobId, error: err instanceof Error ? err.message : String(err) });
            }
        })();
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /remix-layout/:id — DETERMINISTIC layout remix ($0, no LLM) ───────────
//
// Two paths, auto-selected. For a design with rich harvestable structure (agent pages), REORDER its
// OWN sections — a structure-preserving re-layout that keeps the page's real content. Otherwise (coarse
// / template designs with nothing to rearrange), fall back to rendering the identity at its next curated
// layout skeleton. Unlike /fork (LLM re-classify + re-generate), both are pure + instant. A legacy
// design with no `ds` returns 422.
app.post("/remix-layout/:id", async (req, res, next) => {
    try {
        const id = req.params.id;
        const original = await getDesign(id);
        if (!original) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        // The resolved identity (designs.ds — restart-durable, authoritative).
        const dsRaw = await getDesignDs(id);
        if (!dsRaw) {
            res.status(422).json({ error: "This design has no resolved identity to remix. Use the LLM remix instead." });
            return;
        }
        const ds = dsRaw;
        const html = await loadDesignBlob(id, original.filepath);
        // Prefer a structure-PRESERVING remix of the design's own content; fall back to the grammar-variant
        // template render when there's nothing to rearrange.
        const harvestRemix = html ? remixLayoutViaHarvest(html, ds, { sourceDesignId: id }) : null;
        let remixHtml;
        let remixDs;
        let summary;
        if (harvestRemix) {
            remixHtml = harvestRemix.html;
            remixDs = harvestRemix.ds;
            summary = { mode: "reorder", surface: "reorder", distinct: true, sectionCount: harvestRemix.sectionCount };
        }
        else {
            const g = remixLayoutHtml(ds, original.prompt);
            remixHtml = g.html;
            remixDs = g.ds;
            summary = { mode: "grammar", surface: g.surface, distinct: g.distinct, variantId: g.variantId, fromVariantId: g.fromVariantId ?? null };
        }
        const newId = uuidv4();
        const filename = `${ds.meta.archetypeId ?? "design"}-remix-${newId.slice(0, 8)}.html`;
        const filepath = resolve(OUTPUT_DIR, filename);
        await mkdir(OUTPUT_DIR, { recursive: true });
        await writeFile(filepath, remixHtml, "utf8"); // disk mirror (loadDesignBlob fallback); identity → designs.ds below
        const remixObjectKey = await putDesignHtml(newId, remixHtml).catch((e) => {
            console.error("[asa] remix object-store put failed:", e);
            return undefined;
        });
        await saveDesign({
            id: newId,
            prompt: original.prompt,
            filepath,
            ...(remixObjectKey !== undefined ? { objectKey: remixObjectKey } : {}),
            ...(original.archetypeId ?? ds.meta.archetypeId ? { archetypeId: original.archetypeId ?? ds.meta.archetypeId } : {}),
            ...(original.boardId ? { boardId: original.boardId } : {}),
            ds: remixDs,
        });
        res.status(201).json({ design: { id: newId, filepath }, ...summary });
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /harvest/:id — harvest a design into a reusable structural template ────
//
// Extract the design's STRUCTURE (role-tagged, token-bound sections + recognized components) into the
// reusable IR (see core/harvest). Deterministic + $0. Every save runs the promotion policy; only
// evidence-qualified, attributable approvals may become agent-visible artistry capabilities.
app.post("/harvest/:id", async (req, res, next) => {
    try {
        const id = req.params.id;
        const design = await getDesign(id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        const dsRaw = await getDesignDs(id);
        if (!dsRaw) {
            res.status(422).json({ error: "This design has no resolved identity — cannot token-bind a clean harvest." });
            return;
        }
        const html = await loadDesignBlob(id, design.filepath);
        if (!html) {
            res.status(422).json({ error: "No HTML to harvest for this design." });
            return;
        }
        const ds = dsRaw;
        const harvestId = uuidv4();
        const template = harvestTemplate(html, ds, { id: harvestId, sourceDesignId: id });
        const evaluatedAt = new Date();
        const promotionOptions = {
            evidence: {
                license: "asa-generated",
                sourceAccepted: true,
                independentSourceDesignIds: [id],
                accessibility: "not-run",
                responsive: "not-run",
            },
            now: () => evaluatedAt,
        };
        const promotion = evaluateHarvestPromotion(template, promotionOptions);
        await saveHarvest(template, currentTenant(), promotionOptions);
        // One harvest also populates the COMPONENT library (micro layout), deduped by style signature.
        const components = extractComponents(html, template.css, ds, {
            idOf: (sig) => sig,
            sourceTemplateId: harvestId,
            sourceDesignId: id,
        });
        const componentsAdded = await saveComponents(components);
        res.status(201).json({
            id: harvestId,
            sourceDesignId: id,
            stance: template.stance ?? null,
            fingerprint: template.fingerprint,
            sectionCount: template.sections.length,
            roleOrder: template.roleOrder,
            components: [...new Set(template.sections.flatMap((s) => s.components))],
            componentInstances: components.length,
            componentsAddedToLibrary: componentsAdded,
            promotion,
        });
    }
    catch (err) {
        next(err);
    }
});
// ─── Component library — GET /components, GET /components/:id/preview?theme= ──────
app.get("/components", async (_req, res, next) => {
    try {
        const comps = await listComponents();
        res.json(comps.map((c) => ({
            id: c.id,
            type: c.type,
            signature: c.signature,
            tag: c.tag,
            classes: c.classes,
            sourceDesignId: c.sourceDesignId ?? null,
        })));
    }
    catch (err) {
        next(err);
    }
});
app.get("/components/:id/preview", async (req, res, next) => {
    try {
        const cid = req.params.id;
        // Signatures are `${type}-${base36hash}` — reject anything else before touching the filesystem.
        if (!/^[a-z]+-[a-z0-9]+$/.test(cid)) {
            res.status(400).json({ error: "Invalid component id" });
            return;
        }
        const component = await getComponent(cid);
        if (!component) {
            res.status(404).json({ error: "Component not found" });
            return;
        }
        const themeId = typeof req.query["theme"] === "string" ? req.query["theme"] : component.sourceDesignId;
        let ds = null;
        if (themeId) {
            ds = (await getDesignDs(themeId).catch(() => null)) ?? null;
        }
        if (!ds) {
            res.status(422).json({ error: "No identity to render the component under (pass ?theme=<designId>)." });
            return;
        }
        applySandboxHeaders(res); // untrusted re-emitted HTML — harden (kept authed + same-origin for now)
        res.type("html").send(emitComponent(component, ds));
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /harvested/:id/preview?theme=<designId> — re-emit a harvested template ──
// Re-render the harvested structure (optionally re-themed onto another design's identity, and/or
// re-laid-out by ?order=role,role,…). Proves the IR is re-themeable + re-layoutable, $0, no LLM.
app.get("/harvested/:id/preview", async (req, res, next) => {
    try {
        const id = req.params.id;
        // Harvest ids are UUIDs — reject anything else before touching the filesystem.
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
            res.status(400).json({ error: "Invalid harvested id" });
            return;
        }
        const template = await getHarvest(id);
        if (!template) {
            res.status(404).json({ error: "Harvested template not found" });
            return;
        }
        // Theme: default to the template's OWN identity; or re-theme onto another design's ds via ?theme=.
        const themeId = typeof req.query["theme"] === "string" ? req.query["theme"] : template.sourceDesignId;
        let ds = null;
        if (themeId) {
            ds = (await getDesignDs(themeId).catch(() => null)) ?? null;
        }
        if (!ds) {
            res.status(422).json({ error: "No identity to render the harvested template under (pass ?theme=<designId>)." });
            return;
        }
        const order = typeof req.query["order"] === "string" ? req.query["order"] : undefined;
        const roleOrder = order ? order.split(",").map((s) => s.trim()) : undefined;
        const html = emitHarvested(template, ds, roleOrder ? { roleOrder } : {});
        applySandboxHeaders(res); // untrusted re-emitted HTML — harden (kept authed + same-origin for now)
        res.type("html").send(html);
    }
    catch (err) {
        next(err);
    }
});
// ─── PATCH /designs/:id — assign to board ────────────────────────────────────
app.patch("/designs/:id", async (req, res, next) => {
    const { boardId } = req.body;
    if (typeof boardId !== "string") {
        res.status(400).json({ error: "boardId is required" });
        return;
    }
    try {
        const pool = (await import("../db/client.js")).getPool();
        // Tenant-scoped mutation: a cross-tenant reassignment (guessed id) matches 0 rows and no-ops.
        await pool.query(`UPDATE designs SET board_id = $1 WHERE id = $2 AND tenant_id = $3`, [
            boardId,
            req.params.id,
            currentTenant(),
        ]);
        res.json({ ok: true });
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /style-drop/:id — absorb style into a preset ───────────────────────
app.post("/style-drop/:id", async (req, res, next) => {
    if (!isStyleDropRequest(req.body)) {
        res.status(400).json({ error: "designId and presetName are required" });
        return;
    }
    try {
        const design = await getDesign(req.params.id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        const htmlContent = await loadDesignBlob(design.id, design.filepath);
        if (htmlContent === null) {
            res.status(404).json({ error: "Design HTML not found" });
            return;
        }
        // absorbStylePreset's token/palette extractors read the file by PATH (they shell out). On an
        // ephemeral FS the disk mirror may be gone while the bytes live in object storage, so re-materialize
        // it from the loaded bytes before handing over the path.
        await mkdir(dirname(design.filepath), { recursive: true }).catch(() => { });
        await writeFile(design.filepath, htmlContent, "utf8").catch(() => { });
        const preset = await absorbStylePreset({
            htmlFilePath: design.filepath,
            htmlContent,
            presetName: req.body.presetName,
        });
        const record = await saveStylePreset({
            name: preset.name,
            preset,
            sourceId: design.id,
        });
        res.json(record);
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /export-react/:id — convert HTML design to React component ──────────
app.post("/export-react/:id", async (req, res, next) => {
    try {
        const design = await getDesign(req.params.id);
        if (!design) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        const htmlContent = await loadDesignBlob(design.id, design.filepath);
        if (htmlContent === null) {
            res.status(404).json({ error: "Design HTML not found" });
            return;
        }
        const framework = req.body.framework ?? "react";
        const reactCode = await exportToReact(htmlContent, framework);
        res.json({ code: reactCode });
    }
    catch (err) {
        next(err);
    }
});
// ─── V6: POST /clarify — a no-LLM discovery pre-flight (OD GenUI "ask task-type first") ─
// Returns structured questions the webview asks BEFORE /generate; fold the answers into the prompt
// (applyClarifyAnswers) to sharpen an ambiguous brief. Skips a question the prompt already answers.
app.post("/clarify", (req, res) => {
    const { prompt } = (req.body ?? {});
    if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: "prompt required" });
        return;
    }
    res.json({ questions: buildClarifyQuestions(prompt) });
});
// ─── V6: export a design's LIVE page to real media (HyperFrames pattern) ─
// Render the actual HTML in headless Chromium and capture it — MP4/WebM (the frame-by-frame WebP/GIF paths
// can't catch live-JS motion: screen-fx canvas, Pixi rigs, GSAP) or a print PDF. Heavy (a browser launch),
// so these are on-demand exports, never the generation hot path.
async function loadDesignHtml(id) {
    // Object storage → `html` column → disk, via the shared blob policy (which knows the row's key).
    const d = await getDesign(id);
    return loadDesignBlob(id, d?.filepath);
}
app.post("/export/:id/video", async (req, res, next) => {
    const { id } = req.params;
    const body = (req.body ?? {});
    try {
        const html = await loadDesignHtml(id);
        if (html === null) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        const format = body.format === "webm" ? "webm" : "mp4";
        const vid = await captureHtmlToVideo(html, {
            format,
            ...(body.fps ? { fps: body.fps } : {}),
            ...(body.durationMs ? { durationMs: body.durationMs } : {}),
            ...(body.width ? { width: body.width } : {}),
            ...(body.height ? { height: body.height } : {}),
        });
        res.setHeader("Content-Type", format === "mp4" ? "video/mp4" : "video/webm");
        res.setHeader("Content-Disposition", `attachment; filename="${id}.${format}"`);
        res.send(vid.buffer);
    }
    catch (err) {
        next(err);
    }
});
app.post("/export/:id/pdf", async (req, res, next) => {
    const { id } = req.params;
    const body = (req.body ?? {});
    try {
        const html = await loadDesignHtml(id);
        if (html === null) {
            res.status(404).json({ error: "Design not found" });
            return;
        }
        const pdf = await captureHtmlToPdf(html, { landscape: !!body.landscape, ...(body.width ? { width: body.width } : {}) });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${id}.pdf"`);
        res.send(pdf);
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /openpencil/health — proxy of OpenPencil's connection state ─────────
app.get("/openpencil/health", async (_req, res, next) => {
    try {
        const client = new OpenPencilClient();
        const health = await client.health();
        if (!health) {
            res.status(503).json({ status: "unreachable" });
            return;
        }
        res.json(health);
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /openpencil/create-doc/:vibeId — push a vibe into OpenPencil ───────
// Converts the vibe to OpenPencil's JSX shorthand and renders it into the
// active document. Requires the OpenPencil app to be open with a doc loaded.
// (Phase I will replace the placeholder with full HTML→JSX conversion.)
app.post("/openpencil/create-doc/:vibeId", async (req, res, next) => {
    try {
        const design = await getDesign(req.params.vibeId);
        if (!design) {
            res.status(404).json({ error: "Vibe not found" });
            return;
        }
        const client = new OpenPencilClient();
        if (!(await client.isAvailable())) {
            res.status(503).json({
                error: "OpenPencil app is not connected. Open OpenPencil and a document, then retry.",
            });
            return;
        }
        // archetypeId is persisted on v4 designs once the schema migration lands.
        // Until then, look up by name fallback or accept that v3 designs render a generic placeholder.
        const archetypeId = design.archetypeId;
        const archetype = archetypeId ? getArchetype(archetypeId) : undefined;
        const fallbackArchetype = {
            id: "unknown",
            name: "ASA Vibe",
            description: design.prompt,
            permissions: [],
            primitives: [],
            references: [],
            techniques: [],
            colorMood: "monochrome-accent",
            typographyStance: "serif-or-display-heavy",
            layoutStance: "centered-with-interactive-zones",
            primitiveRequired: false,
        };
        const jsx = vibeToOpenPencilJsx({
            archetype: (archetype ?? fallbackArchetype),
            prompt: design.prompt,
        });
        const node = await client.render({ jsx });
        res.json({ docRef: node.id, canvasUrl: process.env["OPENPENCIL_PWA_URL"] ?? null, node });
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /openpencil/sync/:docRef — pull current canvas state back ──────────
// Reads the JSX of a node from OpenPencil and persists it as a new design row.
// docRef is the node id returned by /create-doc.
app.post("/openpencil/sync/:docRef", async (req, res, next) => {
    const { docRef } = req.params;
    const { designId } = (req.body ?? {});
    try {
        const client = new OpenPencilClient();
        if (!(await client.isAvailable())) {
            res.status(503).json({ error: "OpenPencil app is not connected." });
            return;
        }
        const { jsx } = await client.getJsx({ id: docRef });
        const newId = uuidv4();
        const newPath = resolve(OUTPUT_DIR, `openpencil-sync-${newId.slice(0, 8)}.html`);
        // Wrap the JSX in a <pre> for v4.0 — Phase I will round-trip this back to HTML.
        const html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>OpenPencil sync</title></head>
<body style="margin:0;padding:24px;background:#0f0f10;color:#e2e8f0;font-family:ui-monospace,monospace;">
<pre style="white-space:pre-wrap;">${jsx
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")}</pre>
</body></html>`;
        await writeFile(newPath, html, "utf8");
        const syncObjectKey = await putDesignHtml(newId, html).catch((e) => {
            console.error("[asa] openpencil-sync object-store put failed:", e);
            return undefined;
        });
        let boardId;
        if (designId) {
            const original = await getDesign(designId);
            boardId = original?.boardId ?? undefined;
        }
        const record = await saveDesign({
            id: newId,
            prompt: "OpenPencil sync",
            filepath: newPath,
            ...(syncObjectKey !== undefined ? { objectKey: syncObjectKey } : {}),
            ...(boardId !== undefined ? { boardId } : {}),
        });
        res.json(record);
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /refine/:designId — placeholder for Phase I's AI refinement bridge ─
// Phase I wires this to a pi-agent-core Agent that translates the user's natural-
// language turn into a sequence of OpenPencil MCP tool calls. v4.0 ships a 501
// stub so Phase H's chat UI can render a real "coming soon" assistant turn.
// ─── POST /refine/:designId — AI refinement bridge ──────────────────────────
// Accepts a natural-language turn + optional archetypeId/docRef, spawns a
// pi-agent-core Agent with OpenPencil MCP tools, streams tool lifecycle as SSE
// events on a fresh jobId. Returns the jobId immediately; caller subscribes to
// /stream/:jobId to render live progress in the chat sidebar.
/** One refinement at a time per design — concurrent agents editing the same HTML is last-write-wins chaos. */
const refineInFlight = new Set();
app.post("/refine/:designId", async (req, res) => {
    const { designId } = req.params;
    // Old clients may still send archetypeId/docRef — tolerated and ignored (the HTML loop needs neither).
    const { turn, target, styleChange } = (req.body ?? {});
    if (!turn || typeof turn !== "string" || turn.trim().length === 0) {
        res.status(400).json({ error: "turn is required" });
        return;
    }
    if (refineInFlight.has(designId)) {
        res.status(409).json({ error: "a refinement is already running for this design — wait for it to finish" });
        return;
    }
    const design = await getDesign(designId);
    if (!design) {
        res.status(404).json({ error: `Design ${designId} not found` });
        return;
    }
    const activePublication = await readActiveV7Publication(currentTenant(), designId);
    let activeV7 = null;
    if (activePublication) {
        const loaded = await loadV7Artifact(activePublication.runId);
        if (!loaded.ok || v7Sha256(canonicalV7Json(loaded.artifact.manifest)) !== activePublication.artifactManifestDigest) {
            res.status(409).json({ error: "the active v7 artifact failed integrity verification" });
            return;
        }
        activeV7 = loaded.artifact;
        if (styleChange) {
            const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.archetypeId === activeV7.document.identity.archetypeId);
            const register = profile?.registers.find((candidate) => candidate.id === (styleChange.registerId ?? activeV7.document.style.registerId));
            if (!register) {
                res.status(400).json({ error: "the requested register is not governed by this design's archetype" });
                return;
            }
            for (const [key, value] of Object.entries(styleChange.axes ?? {})) {
                if (!register.allowedAxes[key].includes(value)) {
                    res.status(400).json({ error: `${key}=${String(value)} is not allowed by ${register.id}` });
                    return;
                }
            }
        }
    }
    const currentHtml = activeV7 ? null : await loadDesignHtml(designId);
    if (!activeV7 && currentHtml === null) {
        res.status(409).json({ error: "design has no stored HTML to refine" });
        return;
    }
    const refineTarget = target && typeof target === "object" && typeof target.selector === "string" && typeof target.tag === "string"
        ? {
            device: typeof target.device === "string" ? target.device : "desktop",
            section: typeof target.section === "number" ? target.section : null,
            tag: target.tag,
            selector: target.selector,
            text: typeof target.text === "string" ? target.text : null,
        }
        : null;
    const jobId = uuidv4();
    refineInFlight.add(designId);
    // Respond immediately so the panel can subscribe to SSE before events start.
    res.json({ jobId });
    void (async () => {
        const session = getSession(designId);
        broadcastSse(jobId, { type: "refinement_start", jobId, designId, docRef: null, turn });
        try {
            // The design's resolved system grounds the agent (designs.ds — authoritative; null for legacy rows).
            const ds = (await getDesignDs(designId).catch(() => null));
            const meter = new JobCostMeter();
            if (activeV7) {
                if (!ds)
                    throw new Error("The active v7 design has no resolved design system for rendering its revision.");
                const startedTools = [];
                const targetNodeId = v7NodeIdFromSelector(refineTarget?.selector);
                const refinementStartedAt = Date.now();
                const result = await runV7Refinement({
                    legacyDesignId: designId,
                    runId: `v7_refine_${designId}_${jobId}`,
                    turn,
                    parent: activeV7,
                    designSystem: ds,
                    ...(targetNodeId ? { targetNodeId } : {}),
                    ...(styleChange ? { styleChange } : {}),
                }, {
                    maxToolCalls: v7ShadowConfig().maxToolCalls,
                    maxArtistryRepairs: v7ShadowConfig().maxArtistryRepairs,
                    meter,
                    onToolStart: (event) => {
                        startedTools.push({ toolCallId: event.toolCallId, toolName: event.toolName });
                        broadcastSse(jobId, {
                            type: "refinement_tool",
                            jobId,
                            toolCallId: event.toolCallId,
                            toolName: event.toolName,
                            args: event.args,
                            label: `Updating typed component via ${event.toolName}`,
                        });
                    },
                });
                for (const event of startedTools) {
                    broadcastSse(jobId, {
                        type: "refinement_tool_result",
                        jobId,
                        toolCallId: event.toolCallId,
                        toolName: event.toolName,
                        isError: result.status === "failed",
                        summary: result.status === "failed" ? "Typed operation did not complete." : "Typed operation was validated.",
                    });
                }
                if (result.status === "failed")
                    throw new Error(result.error);
                await upsertV7ShadowTelemetry(buildV7ShadowTelemetryRecord({
                    legacyDesignId: designId,
                    prompt: turn,
                    designSystem: ds,
                }, result, {
                    tenantId: currentTenant(),
                    authorMode: "agent",
                    distinctivenessMode: "gate",
                    latencyMs: Date.now() - refinementStartedAt,
                })).catch((error) => {
                    // Immutable artifact/publication state is authoritative; an operations-index outage is non-blocking.
                    console.error(`[asa:v7] refinement telemetry index failed for ${designId}:`, error);
                });
                let summary = result.authoring.summary;
                let htmlUpdated = false;
                if (result.status === "complete") {
                    const loadedRevision = await loadV7Artifact(result.artifact.manifest.runId);
                    if (!loadedRevision.ok)
                        throw new Error(loadedRevision.diagnostics.map((item) => item.message).join("; "));
                    const eligibility = assessV7PublishEligibility({
                        archetypeId: loadedRevision.artifact.document.identity.archetypeId,
                        artistry: loadedRevision.artifact.artistry,
                        registerMode: v7ShadowConfig().registerMode,
                    });
                    if (!eligibility.eligible)
                        throw new Error(`Refinement publication gate blocked: ${eligibility.blockers.join(", ")}`);
                    await activateV7Publication({
                        tenantId: currentTenant(),
                        legacyDesignId: designId,
                        runId: result.artifact.manifest.runId,
                        artifactManifestKey: result.artifact.manifestKey,
                        artifactManifestDigest: v7Sha256(canonicalV7Json(loadedRevision.artifact.manifest)),
                        documentId: loadedRevision.artifact.document.id,
                        candidateId: eligibility.candidateId,
                        publishedBy: currentContext().userId,
                    });
                    htmlUpdated = true;
                }
                else {
                    summary = `${result.authoring.summary} ${result.reason ?? "The revision did not pass Phase 3."}`;
                }
                session.push({
                    user: turn,
                    assistantSummary: summary,
                    toolCalls: result.authoring.toolCalls,
                    at: Date.now(),
                });
                meter.logJob(jobId, 1, "refine-v7");
                broadcastSse(jobId, {
                    type: "refinement_complete",
                    jobId,
                    designId,
                    summary,
                    toolCallCount: result.authoring.toolCalls.length,
                    htmlUpdated,
                });
                return;
            }
            // V6 fallback remains available for designs that have not activated a V7 publication.
            const result = await refineDesignHtml({
                designId,
                currentHtml: currentHtml,
                originalPrompt: design.prompt,
                ds,
                priorTurns: session,
                newTurn: turn,
                target: refineTarget,
                costMeter: meter,
                onToolStart: (ev) => {
                    broadcastSse(jobId, {
                        type: "refinement_tool",
                        jobId,
                        toolCallId: ev.toolCallId,
                        toolName: ev.toolName,
                        args: ev.args,
                        label: ev.label,
                    });
                },
                onToolEnd: (ev) => {
                    broadcastSse(jobId, {
                        type: "refinement_tool_result",
                        jobId,
                        toolCallId: ev.toolCallId,
                        toolName: ev.toolName,
                        isError: ev.isError,
                        summary: ev.summary,
                    });
                },
            });
            const htmlUpdated = result.html !== currentHtml;
            if (htmlUpdated) {
                await overwriteDesignHtml(designId, result.html); // object storage is authoritative
                await writeFile(design.filepath, result.html, "utf8").catch((err) => console.error("[asa] refine file mirror failed (object storage is authoritative):", err));
            }
            session.push({
                user: turn,
                assistantSummary: result.summary,
                toolCalls: result.toolCalls,
                at: Date.now(),
            });
            meter.logJob(jobId, 1, "refine");
            broadcastSse(jobId, {
                type: "refinement_complete",
                jobId,
                designId,
                summary: result.summary,
                toolCallCount: result.toolCalls.length,
                htmlUpdated,
            });
        }
        catch (err) {
            console.error("[asa] refinement error:", err);
            broadcastSse(jobId, {
                type: "refinement_error",
                jobId,
                designId,
                error: err instanceof Error ? err.message : String(err),
            });
        }
        finally {
            refineInFlight.delete(designId);
        }
    })();
});
// ─── V5 Workbench ─────────────────────────────────────────────────────────────
/**
 * Generate a bespoke illustration (Picasso) for a system in the background — same poster-now /
 * render-later shape as the logo. Marks the slot `rendering`, runs the svg-agent CLI (key-gated),
 * writes the SVG sidecar, and flips to `ready` (or `error`). Never throws.
 */
async function generateIllustrationAsset(systemId, slot, subject) {
    const sys = await workbench.get(systemId);
    if (!sys)
        return;
    await workbench.markAsset(systemId, { slot, tool: "picasso", status: "rendering" });
    let result;
    try {
        result = await benchClient.generateIllustration(sys.ds, { subject });
    }
    catch (err) {
        console.error("[asa] illustration generation failed:", err);
        await workbench
            .markAsset(systemId, {
            slot,
            tool: "picasso",
            status: "error",
            error: err instanceof Error ? err.message : String(err),
        })
            .catch((markErr) => console.error("[asa] failed to mark illustration error:", markErr));
        return;
    }
    try {
        const renderedPath = await writeAssetSidecar(systemId, slot, result.svg);
        await workbench.markAsset(systemId, {
            slot,
            tool: "picasso",
            status: "ready",
            source: result.source,
            renderedPath,
            tokensConsumed: result.tokensConsumed,
        });
    }
    catch (err) {
        console.error("[asa] illustration persistence failed (asset generated, slot left rendering):", err);
    }
}
/**
 * Generate a cinemagraph HERO for a system in the background (the engineering-lift asset). Renders a
 * scopper loop (deterministic, no key — CPU frames), bakes it into a self-contained embeddable HTML
 * widget, writes it as a sidecar, and flips the slot to `ready` (or `error`). Never throws.
 */
async function generateHeroAsset(systemId) {
    const sys = await workbench.get(systemId);
    if (!sys)
        return;
    const { demo, palette, tokensConsumed } = toScopperBrief(sys.ds, sys.prompt);
    await workbench.markAsset(systemId, { slot: "hero", tool: "scopper", status: "rendering" });
    let render;
    try {
        render = await scopperClient.renderCinemagraph({ demo });
    }
    catch (err) {
        console.error("[asa] hero generation failed:", err);
        await workbench
            .markAsset(systemId, {
            slot: "hero",
            tool: "scopper",
            status: "error",
            error: err instanceof Error ? err.message : String(err),
        })
            .catch((markErr) => console.error("[asa] failed to mark hero error:", markErr));
        return;
    }
    try {
        const size = 360;
        const html = buildCinemagraphHtml(render.frames, {
            fps: render.fps,
            width: size,
            height: size,
            background: palette.bg,
            tint: palette.accent,
            label: `${sys.prompt} — hero`,
        });
        const renderedPath = await writeHtmlSidecar(systemId, "hero", html);
        await workbench.markAsset(systemId, {
            slot: "hero",
            tool: "scopper",
            status: "ready",
            source: render.spec,
            renderedPath,
            tokensConsumed,
        });
    }
    catch (err) {
        console.error("[asa] hero persistence failed (asset generated, slot left rendering):", err);
    }
}
// ─── POST /workbench/from-vibe/:vibeId — click-in: commit an identity ─────────
// Resolves the vibe's archetype into a concrete DesignSystem, persists it as a
// system seeded with the vibe HTML (page 0), and kicks off bench asset gen in the
// background. Returns { systemId } immediately so the UI can open /w/:systemId.
app.post("/workbench/from-vibe/:vibeId", async (req, res, next) => {
    const { vibeId } = req.params;
    try {
        const system = await commitVibeToSystem(vibeId, {
            getVibe: async (id) => {
                const d = await getDesign(id);
                return d ? { prompt: d.prompt, archetypeId: d.archetypeId } : null;
            },
            getVibeHtml: async (id) => {
                const d = await getDesign(id);
                return loadDesignBlob(id, d?.filepath);
            },
            getVibeDs: async (id) => {
                // designs.ds — the authoritative identity, written at save time (restart-durable). Null for
                // legacy rows persisted before the ds column existed. commitVibeToSystem shape-checks the result.
                const stored = await getDesignDs(id).catch(() => null);
                return stored !== null ? stored : null;
            },
            getVibeAssets: async (id) => {
                const specs = await getDesignAssets(id);
                if (!specs)
                    return null;
                // PersistedVibeAsset → AssetUpsert: fan-out assets land committed as "ready".
                return specs.map((s) => ({
                    slot: s.slot,
                    tool: s.tool,
                    status: "ready",
                    source: s.source,
                    tokensConsumed: s.tokensConsumed ?? null,
                    renderedPath: s.renderedPath ?? null,
                }));
            },
            getArchetype,
            sessions: workbench,
        });
        // Bench assets are generated on demand in the workbench (Scopper hero / Picasso illustration /
        // ascii motion) — Sanji logos are intentionally left out, and nothing heavy fires on click-in,
        // so committing an identity stays instant.
        res.json({ systemId: system.id });
    }
    catch (err) {
        if (err instanceof CommitError) {
            res.status(409).json({ error: err.message });
            return;
        }
        next(err);
    }
});
// ─── GET /workbench — committed-system summaries (Style-Dropper source picker) ──
app.get("/workbench", async (_req, res, next) => {
    try {
        res.json(await workbench.list());
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /workbench/:systemId — the committed identity + pages + asset manifest ─
app.get("/workbench/:systemId", async (req, res, next) => {
    try {
        const sys = await workbench.get(req.params.systemId);
        if (!sys) {
            res.status(404).json({ error: "Workbench system not found" });
            return;
        }
        const c = sys.ds.tokens.color;
        res.json({
            id: sys.id,
            vibeId: sys.vibeId,
            prompt: sys.prompt,
            archetypeId: sys.archetypeId,
            ds: sys.ds,
            // Flat palette summary so the editor can seed its swatches without walking the token tree.
            palette: { bg: c.bg.hex, fg: c.fg.hex, accent: c.accent.hex, muted: c.muted.hex, surface: c.surface.hex },
            pages: sys.pages.map((p) => ({ id: p.id, idx: p.idx, title: p.title, docRef: p.docRef })),
            assets: sys.assets.map((a) => ({
                slot: a.slot,
                tool: a.tool,
                status: a.status,
                renderedPath: a.renderedPath,
                error: a.error,
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /workbench/:systemId/pages — add a page within the locked identity ──
// Re-runs the composer CONSTRAINED to the system's design system (brief as fixed art-direction,
// tokens locked, bespoke logo reused) so the new page reads as a sibling of the existing ones.
app.post("/workbench/:systemId/pages", async (req, res, next) => {
    const { systemId } = req.params;
    const prompt = req.body.prompt;
    if (typeof prompt !== "string" || prompt.trim() === "") {
        res.status(400).json({ error: "prompt is required" });
        return;
    }
    try {
        const page = await addPageToSystem(systemId, prompt, {
            sessions: workbench,
            getArchetype,
            classifyProduct,
            composePage: async (args) => {
                const vibe = await composeVibe(args.archetype, args.prompt, args.productCtx, {
                    lockedDesignSystem: args.lockedDesignSystem,
                    // Page HTML is stored in the DB (source of truth); also drop a sidecar copy.
                    outputDir: resolve(VIBES_DIR, systemId, "pages"),
                    ...(args.brandLogoUrl ? { brandLogoUrl: args.brandLogoUrl } : {}),
                });
                return { html: vibe.html };
            },
        });
        res.status(201).json({ id: page.id, idx: page.idx, title: page.title });
    }
    catch (err) {
        if (err instanceof AddPageError) {
            res.status(404).json({ error: err.message });
            return;
        }
        next(err);
    }
});
// ─── GET /workbench/:systemId/tokens.json — DTCG export (the design-system surplus, portable) ─
// The bespoke token tree projected to the W3C Design Tokens format (Figma / Style Dictionary /
// Tokens Studio all consume it). Downloadable — this is the coherence moat Variant has no answer to.
app.get("/workbench/:systemId/tokens.json", async (req, res, next) => {
    const { systemId } = req.params;
    try {
        const sys = await workbench.get(systemId);
        if (!sys) {
            res.status(404).json({ error: "system not found" });
            return;
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${systemId}.tokens.json"`);
        res.send(JSON.stringify(toDtcg(sys.ds), null, 2));
    }
    catch (err) {
        next(err);
    }
});
// ─── V6: GET /workbench/:systemId/design.md — the human, ownable identity view ─
// A DESIGN.md-style doc (theme / color / type / spacing / motion / voice / anti-patterns). The tokens.json
// above is the machine + IMPORT format; this is the prose a person reads or hands to another designer.
app.get("/workbench/:systemId/design.md", async (req, res, next) => {
    const { systemId } = req.params;
    try {
        const sys = await workbench.get(systemId);
        if (!sys) {
            res.status(404).json({ error: "system not found" });
            return;
        }
        res.setHeader("Content-Type", "text/markdown; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${systemId}.DESIGN.md"`);
        res.send(toDesignMd(sys.ds));
    }
    catch (err) {
        next(err);
    }
});
// ─── V6: POST /workbench/import — bring your own identity file ─
// Body = a DTCG identity doc (as exported by tokens.json, incl. the ASA $extensions block). We reshape it
// to a DesignSystem, validate the token values, and commit it as a fresh system WITHOUT an archetype — the
// file IS the identity. Returns { systemId }. 400 on a non-ASA / malformed doc, 409 on invalid tokens.
app.post("/workbench/import", async (req, res, next) => {
    try {
        let ds;
        try {
            ds = fromDtcg((req.body ?? {}));
        }
        catch (e) {
            res.status(400).json({ error: e instanceof Error ? e.message : "malformed identity file" });
            return;
        }
        const system = await commitDesignSystemFile(ds, { sessions: workbench });
        res.json({ systemId: system.id });
    }
    catch (err) {
        if (err instanceof CommitError) {
            res.status(409).json({ error: err.message });
            return;
        }
        next(err);
    }
});
// ─── POST /workbench/:systemId/tokens — edit identity tokens, propagate everywhere ─
// The editability payoff: a token edit re-themes every page for free (they read var(--asa-*)) and
// deterministically recolors palette-by-name bench assets (no LLM). Body: { color: { accent, … } }.
app.post("/workbench/:systemId/tokens", async (req, res, next) => {
    const { systemId } = req.params;
    const body = (req.body ?? {});
    try {
        const result = await applyTokenEdit(systemId, body, {
            sessions: workbench,
            recolorFromIr: (ir) => benchClient.recolorFromIr(ir),
            writeAssetSidecar,
        });
        res.json(result);
    }
    catch (err) {
        if (err instanceof RepropagateError) {
            res.status(400).json({ error: err.message });
            return;
        }
        next(err);
    }
});
// ─── POST /workbench/:systemId/style-drop — transfer another identity's tokens onto this one ─
// Style-Dropper (workbench surface): copy a SOURCE committed system's visual tokens onto this target
// and propagate (pages re-theme free; colour-only recolors vectors; type/illustration/motion flag
// regen). Body: { sourceSystemId, groups? }. The target keeps its own brief + content.
app.post("/workbench/:systemId/style-drop", async (req, res, next) => {
    const { systemId } = req.params;
    const body = (req.body ?? {});
    if (!body.sourceSystemId || typeof body.sourceSystemId !== "string") {
        res.status(400).json({ error: "sourceSystemId is required" });
        return;
    }
    if (body.sourceSystemId === systemId) {
        res.status(400).json({ error: "source and target are the same system" });
        return;
    }
    try {
        const source = await workbench.get(body.sourceSystemId);
        if (!source) {
            res.status(404).json({ error: "source system not found" });
            return;
        }
        const groups = Array.isArray(body.groups) && body.groups.length > 0 ? body.groups : undefined;
        const result = await styleDrop(systemId, source.ds, { sessions: workbench, recolorFromIr: (ir) => benchClient.recolorFromIr(ir), writeAssetSidecar }, groups);
        res.json(result);
    }
    catch (err) {
        if (err instanceof RepropagateError) {
            res.status(400).json({ error: err.message });
            return;
        }
        next(err);
    }
});
// ─── POST /workbench/:systemId/pages/:pageId/canvas — open a page on the embedded canvas ─
// Pushes the page into the connected OpenPencil app (whose PWA the workbench iframes) and records
// the resulting node id as the page's doc_ref. Requires OpenPencil to be open (503 otherwise). The
// pushed JSX is the page's structural frame today; high-fidelity HTML→JSX recreation rides the
// refine agent (the existing /refine path) once the canvas is live.
app.post("/workbench/:systemId/pages/:pageId/canvas", async (req, res, next) => {
    const { systemId, pageId } = req.params;
    try {
        const sys = await workbench.get(systemId);
        const page = sys?.pages.find((p) => p.id === pageId);
        if (!sys || !page) {
            res.status(404).json({ error: "Page not found" });
            return;
        }
        const client = new OpenPencilClient();
        if (!(await client.isAvailable())) {
            res.status(503).json({
                error: "OpenPencil is not connected. Open the embedded canvas (it loads the OpenPencil app), then retry.",
            });
            return;
        }
        const archetype = getArchetype(sys.archetypeId);
        const jsx = vibeToOpenPencilJsx({
            archetype: (archetype ?? {
                id: sys.archetypeId,
                name: sys.archetypeId,
                description: sys.prompt,
                permissions: [],
                primitives: [],
                references: [],
                techniques: [],
                colorMood: "monochrome-accent",
                typographyStance: "serif-or-display-heavy",
                layoutStance: "centered-with-interactive-zones",
                primitiveRequired: false,
            }),
            prompt: page.title ?? sys.prompt,
            fitReasoning: "ASA V5 workbench page — refine on the canvas to build it out.",
        });
        const node = await client.render({ jsx });
        await workbench.setPageDocRef(systemId, pageId, node.id);
        res.json({ docRef: node.id, canvasUrl: process.env["OPENPENCIL_PWA_URL"] ?? null, node });
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /workbench/:systemId/illustrations — generate a bespoke Picasso illustration ─
// On-demand (vs the logo, which fires on click-in). Returns the slot immediately; the workbench
// polls the manifest while it renders. Body: { subject }.
app.post("/workbench/:systemId/illustrations", async (req, res, next) => {
    const { systemId } = req.params;
    const subject = req.body.subject;
    if (typeof subject !== "string" || subject.trim() === "") {
        res.status(400).json({ error: "subject is required" });
        return;
    }
    try {
        const sys = await workbench.get(systemId);
        if (!sys) {
            res.status(404).json({ error: "Workbench system not found" });
            return;
        }
        const slug = subject.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) ||
            "untitled";
        const slot = `illustration:${slug}`;
        res.status(202).json({ slot });
        void generateIllustrationAsset(systemId, slot, subject.trim());
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /workbench/:systemId/hero — generate a self-contained cinemagraph hero ─
// Background poster-now/render-later (the scopper render is heavy). Returns the slot; the workbench
// polls the manifest, then embeds the self-contained widget (renderedPath = a standalone HTML file).
app.post("/workbench/:systemId/hero", async (req, res, next) => {
    const { systemId } = req.params;
    try {
        const sys = await workbench.get(systemId);
        if (!sys) {
            res.status(404).json({ error: "Workbench system not found" });
            return;
        }
        res.status(202).json({ slot: "hero" });
        void generateHeroAsset(systemId);
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /workbench/:systemId/ascii — generate a terminal/glitch ASCII motion hero ─
// Deterministic + no key + fast (pure text), so it renders synchronously into a self-contained widget.
app.post("/workbench/:systemId/ascii", async (req, res, next) => {
    const { systemId } = req.params;
    try {
        const sys = await workbench.get(systemId);
        if (!sys) {
            res.status(404).json({ error: "Workbench system not found" });
            return;
        }
        const { text, effect, tokensConsumed } = toAsciiBrief(sys.ds);
        const frames = generateAsciiMotion(text, { effect });
        const html = buildAsciiMotionHtml(frames, {
            fps: 12,
            fg: sys.ds.tokens.color.accent.hex,
            bg: sys.ds.tokens.color.bg.hex,
            fontFamily: sys.ds.tokens.typography.monoFamily.family.join(", "),
            label: `${text} — ascii`,
        });
        const renderedPath = await writeHtmlSidecar(systemId, "motion", html);
        const asset = await workbench.markAsset(systemId, {
            slot: "motion",
            tool: "ascii",
            status: "ready",
            source: JSON.stringify({ text, effect }),
            renderedPath,
            tokensConsumed,
        });
        res.status(201).json({ slot: "motion", renderedPath: asset.renderedPath });
    }
    catch (err) {
        next(err);
    }
});
// ─── POST /workbench/:systemId/assets/:slot/lens — apply an optical lens to a vector asset ─
// A deterministic SVG-filter post-effect (no key). Re-renders the asset from its source, wraps it in
// the lens filter, and repoints the sidecar. The source IR stays the un-lensed truth.
app.post("/workbench/:systemId/assets/:slot/lens", async (req, res, next) => {
    const { systemId, slot } = req.params;
    const preset = req.body.preset;
    if (!isLensPreset(preset)) {
        res.status(400).json({ error: "preset must be one of chroma | bloom | halo" });
        return;
    }
    try {
        const sys = await workbench.get(systemId);
        const asset = sys?.assets.find((a) => a.slot === slot);
        if (!sys || !asset) {
            res.status(404).json({ error: "asset not found" });
            return;
        }
        if (!(asset.tool === "sanji" || asset.tool === "picasso") || !asset.source) {
            res.status(409).json({ error: "lens applies to vector (sanji/picasso) assets with a source" });
            return;
        }
        const svg = await benchClient.recolorFromIr(asset.source); // current SVG from the editable source
        const lensed = applyLens(svg, preset);
        const renderedPath = await writeAssetSidecar(systemId, slot, lensed);
        const updated = await workbench.markAsset(systemId, {
            slot,
            tool: asset.tool,
            status: "ready",
            source: asset.source,
            renderedPath,
            tokensConsumed: asset.tokensConsumed,
        });
        res.json({ slot, preset, renderedPath: updated.renderedPath });
    }
    catch (err) {
        next(err);
    }
});
// ─── GET /workbench/:systemId/pages/:pageId/file — raw page HTML (for the iframe) ─
app.get("/workbench/:systemId/pages/:pageId/file", async (req, res, next) => {
    try {
        const { systemId, pageId } = req.params;
        // Capability read (by the systemId+pageId UUID pair) — this route is PUBLIC + iframe-loaded and,
        // under origin isolation, served from the designs origin with no tenant context. Same model + Phase
        // 4d hardening/bridge as /design-file.
        const html = await loadWorkbenchPageHtml(systemId, pageId);
        if (html === null) {
            res.status(404).json({ error: "Page not found" });
            return;
        }
        res.setHeader("Content-Type", "text/html");
        applySandboxHeaders(res);
        res.send(injectTargetingBridge(html));
    }
    catch (err) {
        next(err);
    }
});
// ─── /penpot/* — retired in v4. Returns 410 Gone with a pointer to the new path.
app.all("/penpot/*", (req, res) => {
    res.status(410).json({
        error: "Penpot integration retired in ASA v4. Use /openpencil/* instead.",
        replacement: req.path.startsWith("/penpot/push/")
            ? req.path.replace(/^\/penpot\/push\//, "/openpencil/create-doc/")
            : req.path === "/penpot/sync"
                ? "/openpencil/sync/:docRef"
                : "/openpencil/*",
    });
});
// ─── Error handler ────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
    console.error("[asa] Unhandled error:", err);
    res.status(500).json({
        error: err instanceof Error ? err.message : "Internal server error",
    });
});
// ─── Start ────────────────────────────────────────────────────────────────────
/**
 * Boot sweep: any job still 'running' in the DB was interrupted by THIS restart. Flip each to
 * 'orphaned' and append a terminal job_error to its event log, so a webview whose EventSource
 * reconnects replays the failure and stops spinning (instead of waiting forever on a job the new
 * process never knew about). Fully non-fatal — a DB issue just means degraded (no persistence).
 */
async function sweepAndNotifyOrphans() {
    let orphaned;
    try {
        orphaned = await sweepOrphanedJobs();
    }
    catch (e) {
        console.error("[asa] orphan sweep failed:", e);
        return;
    }
    for (const jobId of orphaned) {
        try {
            await jobLog.prime(jobId);
            const seq = jobLog.nextSeq(jobId);
            const event = {
                type: "job_error",
                jobId,
                error: "Generation was interrupted by a server restart. Please regenerate.",
            };
            await appendJobEvent(jobId, seq, event); // await: must be durable before any client replays it
        }
        catch (e) {
            console.error(`[asa] orphan notify failed (${jobId}):`, e);
        }
    }
    if (orphaned.length)
        console.log(`[asa] swept ${orphaned.length} orphaned job(s) from a prior run`);
}
const PORT = parseInt(process.env["PORT"] ?? "3721", 10);
/** Ensure the boot-time idempotent schemas (jobs/job_events, harvest index, usage counter). Both roles
 *  need the tables reachable — the worker writes designs/jobs too. Each is non-fatal on its own. */
async function ensureBootSchemas() {
    try {
        await ensureJobSchema();
    }
    catch (e) {
        console.error("[asa] ensureJobSchema failed — feed persistence disabled until the DB is reachable:", e);
    }
    try {
        await ensureHarvestSchema();
    }
    catch (e) {
        console.error("[asa] ensureHarvestSchema failed — harvest library disabled until the DB is reachable:", e);
    }
    try {
        await ensureUsageSchema();
    }
    catch (e) {
        console.error("[asa] ensureUsageSchema failed — generation quota disabled until the DB is reachable:", e);
    }
    try {
        await ensureV7TelemetrySchema();
    }
    catch (e) {
        console.error("[asa] ensureV7TelemetrySchema failed — v7 comparison telemetry disabled until the DB is reachable:", e);
    }
    try {
        await ensureV7PublicationSchema();
    }
    catch (e) {
        console.error("[asa] ensureV7PublicationSchema failed — governed v7 publishing disabled until the DB is reachable:", e);
    }
}
/** Drain the generation worker (bounded), then release the SSE bus, queue, and PG pool. Shared tail of
 *  both roles' shutdown — the API role runs the HTTP/SSE steps before calling this. */
async function drainWorkerAndDeps() {
    const WORKER_DRAIN_MS = Math.max(1000, Number(process.env["ASA_SHUTDOWN_DRAIN_MS"] ?? 25_000));
    if (generationWorker) {
        // Bounded so a long in-flight vibe can't hang the deploy; the deadline just stops us WAITING (the
        // finite deploy grace window would SIGKILL us, and maxStalledCount:0 then fails that job, not re-runs it).
        await Promise.race([
            generationWorker.close(),
            new Promise((resolve) => setTimeout(resolve, WORKER_DRAIN_MS)),
        ]);
    }
    await drainV7ShadowRuns();
    if (sseBus)
        await sseBus.close();
    await closeGenerationQueue();
    await closePool();
}
/**
 * The `worker` role: a headless BullMQ consumer (no HTTP). It REQUIRES a queue — a worker with no Redis
 * has nothing to consume — so it exits loudly rather than idle silently. It still stands up the SSE bus so
 * its progress events publish to Redis, where API instances' /stream subscriptions deliver them.
 */
async function bootWorker() {
    if (!isQueueEnabled()) {
        console.error("[asa] ASA_ROLE=worker requires REDIS_URL (nothing to consume without a queue) — exiting.");
        process.exit(1);
    }
    await ensureBootSchemas();
    sseBus = new RedisSseBus();
    startGenerationWorker("dedicated");
    console.log("[asa] role=worker — consuming asa-generation over Redis (no HTTP surface)");
    let shuttingDown = false;
    const shutdown = async (signal) => {
        if (shuttingDown)
            return;
        shuttingDown = true;
        console.log(`[asa] ${signal} — draining worker (worker → sse → queue → db)…`);
        try {
            await drainWorkerAndDeps();
        }
        catch (e) {
            console.error("[asa] shutdown error:", e);
        }
        finally {
            process.exit(0);
        }
    };
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
    process.once("SIGINT", () => void shutdown("SIGINT"));
}
/** The `api` role: the Express HTTP surface. Runs the worker IN-PROCESS by default (dev / single node);
 *  a deployed API fleet sets ASA_EMBED_WORKER=false and lets the dedicated worker fleet consume. */
async function bootApi() {
    await ensureBootSchemas();
    // Orphan sweep is an API-role concern (it notifies reconnecting clients over SSE). NB in a multi-API
    // fleet this can over-orphan a job another instance/worker is still running — acceptable for now
    // (BullMQ stalled-detection is the durable backstop); revisit with a per-job work-claim.
    await sweepAndNotifyOrphans();
    // Cross-instance SSE bus (Redis pub/sub) — created BEFORE the worker so any event it emits can publish.
    // No-op (undefined) without Redis → in-process delivery.
    if (isQueueEnabled()) {
        sseBus = new RedisSseBus();
        console.log("[asa] cross-instance SSE bus started (Redis pub/sub)");
    }
    startEmbeddedWorkerIfEnabled();
    // Embedded OpenPencil: spawn the vendored MCP server as a managed child so the canvas works with no
    // separate install. Non-fatal — the workbench falls back to the Preview tab if it never comes up.
    const openpencilEnabled = process.env["OPENPENCIL_ENABLED"] !== "false";
    if (openpencilEnabled)
        startManagedOpenPencil();
    const server = app.listen(PORT, () => {
        console.log(`[asa] role=api — http://localhost:${PORT}`);
        // POST /v7/generate is synchronous by design — the agent authors the whole page before the
        // response returns. Node's default 5-minute request timeout would sever a slow provider's run
        // mid-compose; SSE streams already hold sockets open far longer, so unlimited is the norm here.
        server.requestTimeout = 0;
        console.log(`[asa] queue: ${isQueueEnabled() ? "enabled (BullMQ/Redis)" : "disabled (in-process dispatch)"}` +
            `${generationWorker ? " + embedded worker" : ""}`);
        console.log(`[asa] OpenPencil canvas: ${openpencilEnabled ? "embedded (managed)" : "disabled"} — PWA at /openpencil-app`);
    });
    // Graceful shutdown (rolling deploys / dev hot-reload). Ordering: stop accepting new connections →
    // drain in-flight generation → force held-open SSE sockets shut (server.close's callback never fires
    // while a /stream response is open) → release Redis + PG.
    let shuttingDown = false;
    const shutdown = async (signal) => {
        if (shuttingDown)
            return;
        shuttingDown = true;
        console.log(`[asa] ${signal} — draining (http → worker → sse → queue → db)…`);
        try {
            const httpClosed = new Promise((resolve) => server.close(() => resolve())); // stop accepting new
            // Drain the worker BEFORE tearing down SSE so in-flight jobs stream their last events; but SSE
            // sockets are held open, so close them after the worker drains so httpClosed can settle.
            const WORKER_DRAIN_MS = Math.max(1000, Number(process.env["ASA_SHUTDOWN_DRAIN_MS"] ?? 25_000));
            if (generationWorker) {
                await Promise.race([
                    generationWorker.close(),
                    new Promise((resolve) => setTimeout(resolve, WORKER_DRAIN_MS)),
                ]);
            }
            await drainV7ShadowRuns();
            for (const clients of sseClients.values())
                for (const client of clients)
                    client.end();
            sseClients.clear();
            server.closeAllConnections?.();
            await httpClosed;
            if (sseBus)
                await sseBus.close();
            await closeGenerationQueue();
            await closePool();
        }
        catch (e) {
            console.error("[asa] shutdown error:", e);
        }
        finally {
            process.exit(0);
        }
    };
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
    process.once("SIGINT", () => void shutdown("SIGINT"));
}
/** Entry: dispatch to the run role (`api` HTTP surface or `worker` queue consumer). One image, two roles. */
async function boot() {
    // Validate the release mode before either API or worker begins accepting work. In particular,
    // direct mode must never boot without the rendered artistry gate.
    v7ShadowConfig();
    if (asaRole() === "worker")
        await bootWorker();
    else
        await bootApi();
}
// Defense-in-depth: a web service must not self-terminate on a single stray async rejection (a transient
// Redis/DB blip in some handler). Log it loudly — handlers should still catch their own — but stay up.
process.on("unhandledRejection", (reason) => {
    console.error("[asa] unhandledRejection (kept alive):", reason);
});
void boot();
export { app };
//# sourceMappingURL=index.js.map