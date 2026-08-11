/**
 * Central configuration for the ASA service.
 *
 * Parsed + validated lazily from the environment so a misconfiguration fails LOUDLY at first use
 * (with the offending variable named) rather than surfacing as a downstream mystery. This module owns
 * the web-application infrastructure config introduced by the scale-out — the run ROLE, OBJECT STORAGE,
 * and REDIS — and existing per-feature `process.env` reads are migrated onto it incrementally. Getters
 * read `process.env` at call time (no frozen snapshot), matching the lazy posture of `src/db/client.ts`.
 */
export type AsaRole = "api" | "worker";
export type StorageBackend = "local" | "r2";
/** The repo's default output root (dev local-storage backend + scratch live here). */
export declare function defaultOutputRoot(): string;
/** Which process this is: `api` (Express HTTP surface) or `worker` (queue consumer, no HTTP). */
export declare function asaRole(): AsaRole;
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
export declare function storageConfig(): StorageConfig;
/** Redis connection URL (BullMQ queue + SSE pub/sub). Optional until the queue lands (Phase 2). */
export declare function redisUrl(): string | undefined;
export declare function requireRedisUrl(): string;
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
export declare function v7ShadowConfig(): V7ShadowConfig;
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
export declare function authConfig(): AuthConfig;
/** Allowed browser origins for the API. Comma-separated FRONTEND_URL; empty ⇒ reflect any origin (dev). */
export declare function frontendOrigins(): string[];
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
export declare function designsOrigin(): string | undefined;
export type DesignsOriginRouting = "api" | "publication-aware-edge" | "legacy-v6-edge";
/** Declares who resolves the active v6/v7 publication for `/design-file`; direct mode rejects legacy edges. */
export declare function designsOriginRouting(): DesignsOriginRouting;
/** Whether untrusted-HTML origin isolation is active (a DESIGNS_ORIGIN is configured). */
export declare function originIsolationEnabled(): boolean;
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
export declare function quotaConfig(): QuotaConfig;
//# sourceMappingURL=config.d.ts.map