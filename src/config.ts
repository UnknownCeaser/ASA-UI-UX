/**
 * Central configuration for the ASA service.
 *
 * Parsed + validated lazily from the environment so a misconfiguration fails LOUDLY at first use
 * (with the offending variable named) rather than surfacing as a downstream mystery. This module owns
 * the web-application infrastructure config introduced by the scale-out — the run ROLE, OBJECT STORAGE,
 * and REDIS — and existing per-feature `process.env` reads are migrated onto it incrementally. Getters
 * read `process.env` at call time (no frozen snapshot), matching the lazy posture of `src/db/client.ts`.
 */

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

export type AsaRole = "api" | "worker";
export type StorageBackend = "local" | "r2";

// ── env helpers ───────────────────────────────────────────────────────────────
/** A present, non-empty env var, else undefined (empty strings are treated as unset). */
function env(name: string): string | undefined {
  const v = process.env[name];
  return v !== undefined && v.length > 0 ? v : undefined;
}
function required(name: string): string {
  const v = env(name);
  if (v === undefined) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}
function oneOf<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const v = env(name);
  if (v === undefined) return fallback;
  if (!(allowed as readonly string[]).includes(v)) {
    throw new Error(`${name} must be one of ${allowed.join("|")} — got "${v}"`);
  }
  return v as T;
}

/** The repo's default output root (dev local-storage backend + scratch live here). */
export function defaultOutputRoot(): string {
  return resolve(__dirname, "../output");
}

// ── run role ──────────────────────────────────────────────────────────────────
/** Which process this is: `api` (Express HTTP surface) or `worker` (queue consumer, no HTTP). */
export function asaRole(): AsaRole {
  return oneOf("ASA_ROLE", ["api", "worker"] as const, "api");
}

// ── object storage ──────────────────────────────────────────────────────────────
export interface R2Config {
  /** R2 S3-compatible endpoint, e.g. https://<accountid>.r2.cloudflarestorage.com */
  endpoint: string;
  /** "auto" for R2. */
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** Optional public base (R2 custom domain / CDN) to build URLs without presigning. */
  publicBaseUrl?: string;
}
export interface StorageConfig {
  backend: StorageBackend;
  /** local-fs backend root (dev). */
  localRoot: string;
  /** Present iff `backend === "r2"`. */
  r2?: R2Config;
}

/** Resolve the object-storage backend. Defaults to `local` (dev parity with today's `output/` tree). */
export function storageConfig(): StorageConfig {
  const backend = oneOf("ASA_STORAGE", ["local", "r2"] as const, "local");
  const localRoot = env("ASA_STORAGE_LOCAL_ROOT") ?? defaultOutputRoot();
  if (backend === "local") return { backend, localRoot };
  return {
    backend,
    localRoot,
    r2: {
      endpoint: required("R2_ENDPOINT"),
      region: env("R2_REGION") ?? "auto",
      accessKeyId: required("R2_ACCESS_KEY_ID"),
      secretAccessKey: required("R2_SECRET_ACCESS_KEY"),
      bucket: required("R2_BUCKET"),
      ...(env("R2_PUBLIC_BASE_URL") ? { publicBaseUrl: env("R2_PUBLIC_BASE_URL")! } : {}),
    },
  };
}

// ── redis (queue + pub/sub) ─────────────────────────────────────────────────────
/** Redis connection URL (BullMQ queue + SSE pub/sub). Optional until the queue lands (Phase 2). */
export function redisUrl(): string | undefined {
  return env("REDIS_URL");
}
export function requireRedisUrl(): string {
  return required("REDIS_URL");
}

// ── ASA v7 generation ─────────────────────────────────────────────────────────
export type V7GenerationMode = "off" | "shadow" | "direct";
export type V7AuthorMode = "agent" | "seed";
export type V7DistinctivenessMode = "off" | "measure" | "gate";
export type V7RegisterMode = "canonical" | "measure" | "active";
/**
 * How much of the page the ENGINE writes before the author arrives.
 *
 * `blueprint` (the default, and every run before this existed) seeds the register's whole
 * `sectionBlueprint`: the author receives a complete spine and edits it. Measured over the r13c
 * corpus, 80% of the nodes in a finished page came from that seed — and 0% of their props survived
 * verbatim. The author rewrites every word and inherits every bone, which is exactly what "the agent
 * just filled in a template" looks like from the outside, and it is a property of the seed rather
 * than of the model.
 *
 * `brief` seeds the register's CHROME only — the first and last blueprint entries, so a register
 * declaring `navModel: "none"` still gets what it asked for — and leaves the entire body to the
 * author. It is the V5 condition held inside the V7 gates: compose the page, don't edit one.
 */
export type V7SeedMode = "blueprint" | "brief";

export interface V7ShadowConfig {
  /** `direct` selects accepted v7 output; v6 is still retained as the fail-safe rollback source. */
  mode: V7GenerationMode;
  /** `agent` exercises schema authoring; `seed` is a deterministic infrastructure smoke path. */
  authorMode: V7AuthorMode;
  /** `measure` records browser evidence; `gate` additionally requires a passing visual judgement. */
  distinctivenessMode: V7DistinctivenessMode;
  registerMode: V7RegisterMode;
  /** How much of the page the engine writes before the author arrives. */
  seedMode: V7SeedMode;
  maxToolCalls: number;
  maxArtistryRepairs: number;
}

let warnedUngatedDirect = false;

export function v7ShadowConfig(): V7ShadowConfig {
  const mode = oneOf("ASA_V7_MODE", ["off", "shadow", "direct"] as const, "off");
  const authorMode = oneOf("ASA_V7_AUTHOR_MODE", ["agent", "seed"] as const, "agent");
  const distinctivenessMode = oneOf("ASA_V7_DISTINCTIVENESS_MODE", ["off", "measure", "gate"] as const, "measure");
  // The complete-page repair-v2 human gate is the accepted register baseline. An unset deployment now
  // enters fail-closed measurement rather than silently falling back to canonical-only selection.
  // `measure` remains a publication blocker in publishing.ts; `active` still requires an explicit operator
  // choice and the governed rendered gate.
  const registerMode = oneOf("ASA_V7_REGISTER_MODE", ["canonical", "measure", "active"] as const, "measure");
  // Default `blueprint` on purpose: this changes what the author is handed, so it is opt-in and every
  // prior run stays reproducible.
  const seedMode = oneOf("ASA_V7_SEED_MODE", ["blueprint", "brief"] as const, "blueprint");
  if (mode === "direct" && distinctivenessMode !== "gate" && !warnedUngatedDirect) {
    // Deliberately a warning, not a refusal: `measure` keeps every mechanical pixel gate (capture
    // still fail-closes on the authored page) but skips the judge, repairs, and gate verdict —
    // the right posture for local iteration, where a page you can open beats a verdict you cannot.
    // Production serving should still run `gate`; the operator owns this dial. Warned once —
    // this function runs per request and the repetition drowned the log it was meant to inform.
    warnedUngatedDirect = true;
    console.warn(`[asa] ASA_V7_MODE=direct with ASA_V7_DISTINCTIVENESS_MODE=${distinctivenessMode}: pages serve without the distinctiveness verdict.`);
  }
  if (mode === "direct" && designsOriginRouting() === "legacy-v6-edge") {
    throw new Error("ASA_V7_MODE=direct cannot use DESIGNS_ORIGIN_ROUTING=legacy-v6-edge; route /design-file through the API or a publication-aware edge");
  }
  const rawBudget = env("ASA_V7_MAX_TOOL_CALLS");
  const parsedBudget = rawBudget === undefined ? 24 : Number(rawBudget);
  if (!Number.isInteger(parsedBudget) || parsedBudget < 1 || parsedBudget > 64) {
    throw new Error(`ASA_V7_MAX_TOOL_CALLS must be an integer from 1 to 64 — got "${rawBudget}"`);
  }
  const rawRepairs = env("ASA_V7_MAX_ARTISTRY_REPAIRS");
  const parsedRepairs = rawRepairs === undefined ? 2 : Number(rawRepairs);
  if (!Number.isInteger(parsedRepairs) || parsedRepairs < 0 || parsedRepairs > 4) {
    throw new Error(`ASA_V7_MAX_ARTISTRY_REPAIRS must be an integer from 0 to 4 — got "${rawRepairs}"`);
  }
  return { mode, authorMode, distinctivenessMode, registerMode, seedMode, maxToolCalls: parsedBudget, maxArtistryRepairs: parsedRepairs };
}

// ── auth + tenancy ──────────────────────────────────────────────────────────────
export type AuthMode = "stub" | "jwt";

/** Provider-agnostic JWT verification (any OIDC provider that exposes a JWKS — Clerk / Auth0 / Supabase
 *  Auth / Cloudflare Access). The tenant/user come from configurable claims. */
export interface JwtAuthConfig {
  jwksUrl: string;
  issuer?: string;
  audience?: string;
  /** Claim carrying the tenant id (org/workspace). Falls back to the user's `sub` when absent. */
  tenantClaim: string;
  /** Claim carrying the user id (default `sub`). */
  userClaim: string;
}
export interface AuthConfig {
  mode: AuthMode;
  /** Reject requests without a valid token (401). Ignored in `stub` mode (always resolves a context). */
  required: boolean;
  jwt?: JwtAuthConfig;
}

/** Resolve the auth config. Defaults to `stub` (dev / single-tenant — every request resolves to the
 *  default tenant), so existing behaviour is preserved until a provider is wired via ASA_AUTH_MODE=jwt. */
export function authConfig(): AuthConfig {
  const mode = oneOf("ASA_AUTH_MODE", ["stub", "jwt"] as const, "stub");
  const requireToken = env("ASA_AUTH_REQUIRED") === "true";
  // Stub mode trusts unauthenticated x-asa-tenant/x-asa-user headers (dev convenience) — refuse to run it
  // in production, where those headers would let any client pick their tenant. Explicit opt-out for an
  // intentionally-internal/trusted deploy.
  if (mode === "stub" && process.env["NODE_ENV"] === "production" && env("ASA_AUTH_ALLOW_STUB") !== "true") {
    throw new Error("ASA_AUTH_MODE=stub is not permitted in production — configure ASA_AUTH_MODE=jwt (or set ASA_AUTH_ALLOW_STUB=true to override).");
  }
  if (mode === "stub") return { mode, required: requireToken };
  return {
    mode,
    required: requireToken,
    jwt: {
      jwksUrl: required("AUTH_JWKS_URL"),
      ...(env("AUTH_ISSUER") ? { issuer: env("AUTH_ISSUER")! } : {}),
      ...(env("AUTH_AUDIENCE") ? { audience: env("AUTH_AUDIENCE")! } : {}),
      tenantClaim: env("AUTH_TENANT_CLAIM") ?? "org_id",
      userClaim: env("AUTH_USER_CLAIM") ?? "sub",
    },
  };
}

// ── CORS ──────────────────────────────────────────────────────────────────────
/** Allowed browser origins for the API. Comma-separated FRONTEND_URL; empty ⇒ reflect any origin (dev). */
export function frontendOrigins(): string[] {
  const raw = env("FRONTEND_URL");
  return raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : [];
}

// ── untrusted-HTML origin isolation (Phase 4d) ──────────────────────────────────
/**
 * The ORIGIN that untrusted, LLM/user-authored design HTML is served from — a dedicated sandbox origin
 * (e.g. https://designs.asa.app) SEPARATE from the API/app origin. Design HTML runs arbitrary JS; served
 * same-origin as the app it could read the app origin's cookies + make credentialed requests (stored XSS,
 * cross-tenant once auth + tenancy are live). A distinct origin lets the JS still run + postMessage, but
 * the browser's same-origin policy walls it off from the app's session.
 *
 * Unset ⇒ same-origin serving (dev / single-user — no behaviour change). PRODUCTION MUST set DESIGNS_ORIGIN
 * to a real subdomain that maps to this same service; the split is DNS-only (Phase 5 topology). Returned
 * WITHOUT a trailing slash so callers can concatenate a leading-slash path.
 */
export function designsOrigin(): string | undefined {
  const raw = env("DESIGNS_ORIGIN");
  if (!raw) return undefined;
  return raw.replace(/\/+$/, "");
}

export type DesignsOriginRouting = "api" | "publication-aware-edge" | "legacy-v6-edge";

/** Declares who resolves the active v6/v7 publication for `/design-file`; direct mode rejects legacy edges. */
export function designsOriginRouting(): DesignsOriginRouting {
  return oneOf("DESIGNS_ORIGIN_ROUTING", ["api", "publication-aware-edge", "legacy-v6-edge"] as const, "api");
}

/** Whether untrusted-HTML origin isolation is active (a DESIGNS_ORIGIN is configured). */
export function originIsolationEnabled(): boolean {
  return designsOrigin() !== undefined;
}

// ── quotas ──────────────────────────────────────────────────────────────────────
export type QuotaPeriod = "day" | "month";
export interface QuotaConfig {
  /** When false, generation is unmetered (dev / single-tenant default). */
  enabled: boolean;
  /** Max vibes (variant slots) a tenant may generate per period. */
  limit: number;
  period: QuotaPeriod;
}

/** Per-tenant generation quota. DISABLED by default (dev + existing single-tenant behaviour unchanged):
 *  set ASA_QUOTA_GENERATIONS to a positive integer to enforce a cap of that many vibes per tenant per
 *  period (ASA_QUOTA_PERIOD = day | month, default month). The unit is VIBES, not requests — a batch of 3
 *  costs 3, an append of 2 costs 2 — because that's what maps to real generation cost. */
export function quotaConfig(): QuotaConfig {
  const raw = env("ASA_QUOTA_GENERATIONS");
  const limit = raw === undefined ? 0 : Number(raw);
  if (!Number.isFinite(limit) || limit < 0) {
    throw new Error(`ASA_QUOTA_GENERATIONS must be a non-negative integer — got "${raw}"`);
  }
  const period = oneOf("ASA_QUOTA_PERIOD", ["day", "month"] as const, "month");
  return { enabled: limit > 0, limit, period };
}
