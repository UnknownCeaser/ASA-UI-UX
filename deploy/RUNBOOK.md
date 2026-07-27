# ASA — Deployment Runbook

Operational guide for deploying and running ASA as a multi-tenant web app on the chosen stack:
**Railway** (api + worker services) · **managed Postgres + Redis** (Railway plugins) · **Cloudflare R2**
(object store) · **Auth0** (JWT auth) · a static-hosted **SPA**.

For the architecture/topology overview see [`deploy/README.md`](./README.md). This document is the
step-by-step: first-time setup → routine deploys → verify → rollback → scale → troubleshoot.

---

## 0. Topology at a glance

```
  SPA (app.<host>, static host)                          Auth0 (JWT / Organizations → org_id)
      │  Authorization: Bearer <auth0 token>                 ▲ verify JWKS
      ▼                                                      │
  api.<host>   ── N × asa-api (Railway)  ── enqueue ──▶ Redis (Railway plugin: BullMQ queue + SSE pub/sub)
      │  SSE ◀── subscribe                                   │  consume
  designs.<host> (SAME api service, 2nd domain)             ▼
      │  untrusted design HTML, sandboxed origin       M × asa-worker (Railway, headless)
      ▼                                                      │
  Postgres (Railway plugin) ── metadata + pointers    R2 ── artifact bytes  tenants/{t}/…
```

One Docker image, two roles (`ASA_ROLE=api|worker`). The api serves HTTP + terminates SSE and **does not
generate** (`ASA_EMBED_WORKER=false`); the worker fleet consumes the queue and publishes progress back
over Redis so it still reaches whichever api replica a client's `EventSource` landed on.

---

## 1. Prerequisites

**Accounts:** Railway · Cloudflare (R2) · Auth0 · a static host for the SPA (Cloudflare Pages, Vercel, or
Railway static) · a domain you control.

**Local tools:** `git`, Node ≥ 20, the [Railway CLI](https://docs.railway.com/develop/cli)
(`npm i -g @railway/cli`), and `docker` (only for the local-fleet rehearsal in §8).

**Secrets you will need to paste into Railway:**
- R2 bucket + S3 API access key/secret (Cloudflare dashboard → R2 → Manage API Tokens).
- Auth0 tenant domain, API identifier (audience), and JWKS URL.
- An LLM provider key — `ANTHROPIC_API_KEY` by default (see §3, *External providers*).

---

## 2. First-time setup

Do these in order. Steps 2.1–2.3 provision the backing services; 2.4–2.7 stand up the fleet.

### 2.1 Cloudflare R2 (object store)
1. Create a bucket, e.g. `asa-designs`.
2. Create an S3 API token (Access Key ID + Secret). Note the S3 endpoint
   `https://<accountid>.r2.cloudflarestorage.com`.

### 2.2 Auth0 (auth + tenancy)
1. **Applications → APIs → Create API.** The **Identifier** you set becomes `AUTH_AUDIENCE`.
2. **Enable Organizations** (Auth0 → Organizations). ASA maps the token's `org_id` claim to its
   `tenant_id`. The app's default `AUTH_TENANT_CLAIM` is already `org_id`, so no override is needed. Users
   without an org resolve to `user:<sub>` (a private per-user tenant) — fine for a solo/personal account.
3. Note your JWKS URL: `https://<tenant>.<region>.auth0.com/.well-known/jwks.json` and issuer
   `https://<tenant>.<region>.auth0.com/`.
4. In the SPA's Auth0 Application, add `https://app.<host>` to Allowed Callback/Logout/Web Origins.

**Clerk alternative:** create a Clerk application and enable Organizations. Use its Frontend API URL for
`AUTH_ISSUER`, append `/.well-known/jwks.json` for `AUTH_JWKS_URL`, and set
`AUTH_TENANT_CLAIM=o.id` (Clerk session-token v2's active organization). Build the SPA with
`VITE_CLERK_PUBLISHABLE_KEY`; it supplies Clerk sign-in, user/organization controls, and bearer tokens
for both JSON and SSE requests. Do not set `AUTH_AUDIENCE` unless a custom Clerk JWT emits that audience.

### 2.3 Railway project + plugins
1. Create a Railway **project**.
2. Add the **PostgreSQL** plugin and the **Redis** plugin. These expose
   `${{Postgres.DATABASE_URL}}` and `${{Redis.REDIS_URL}}` as reference variables.

### 2.4 asa-api service
1. **New service → Deploy from GitHub repo** (this repo). It uses `railway.json` by default (Dockerfile
   build, `/ready` health check, `preDeployCommand: node deploy/migrate.mjs`, 2 replicas).
2. **Settings → Root Directory** = `ASA_UI_UX/asa` (the app subdir).
3. Set variables (Settings → Variables) from [`railway.env.example`](./railway.env.example) — the shared
   block **plus** the api-only block (`ASA_ROLE=api`, `ASA_EMBED_WORKER=false`). Use the reference vars for
   `DATABASE_URL` / `REDIS_URL`.

### 2.5 asa-worker service
1. **New service → same repo.**
2. **Settings → Config-as-code path** = `/railway.worker.json` (start command `node dist/worker/index.js`,
   no health check).
3. **Root Directory** = `ASA_UI_UX/asa`.
4. Variables: the shared block **plus** the worker-only block (`ASA_ROLE=worker`, `ASA_GEN_CONCURRENCY=4`,
   and the LLM provider key). Same `DATABASE_URL`/`REDIS_URL` references.

### 2.6 Domains (Phase 4d origin isolation)
On **asa-api**, add **two** custom domains:
- `api.<host>` — the app API + SSE.
- `designs.<host>` — the SAME service, serving only untrusted design HTML on a separate origin.

Then set on **asa-api**: `FRONTEND_URL=https://app.<host>` and `DESIGNS_ORIGIN=https://designs.<host>`.

### 2.7 First migrate + deploy order
The api's `preDeployCommand` applies `schema.sql` on every deploy. On the **very first** setup, the
domain tables must exist before the worker writes:
1. Deploy **asa-api first** (its preDeploy runs the migrate), **or** run it once explicitly:
   ```
   railway run --service asa-api node deploy/migrate.mjs
   ```
2. Then deploy **asa-worker**.

### 2.8 SPA (frontend)
Build with the origins baked in (Vite reads them at build time), then deploy the static output:
```
cd web
VITE_ASA_SERVER_URL=https://api.<host> \
VITE_DESIGNS_ORIGIN=https://designs.<host> \
npm ci && npm run build          # → web/dist
```
Deploy `web/dist` to your static host (Cloudflare Pages / Vercel / Railway static) at `app.<host>`. Wire
Auth0 in the SPA to obtain an access token for the `AUTH_AUDIENCE` API and send it as
`Authorization: Bearer …`.

---

## 3. Environment variables (complete reference)

Set on the Railway service Variables page. **R** = required. Read at call time (no restart needed for most,
but set-and-redeploy to be safe).

### Core (both roles)
| Var | R | Default | Notes |
|-----|---|---------|-------|
| `ASA_ROLE` | | `api` | `api` or `worker`. Set per service. |
| `DATABASE_URL` | R | — | `${{Postgres.DATABASE_URL}}`. TLS is verified — don't disable it. |
| `REDIS_URL` | R | — | `${{Redis.REDIS_URL}}`. Enables the queue + SSE pub/sub + append lock. **Required for the worker** (it exits(1) without it). |
| `PORT` | | `3721` | Injected by Railway; the image also defaults `8080`. |
| `NODE_ENV` | | `production` | Set by the image. |

### Object store
| Var | R | Default | Notes |
|-----|---|---------|-------|
| `ASA_STORAGE` | | `local` | Set `r2` in prod. |
| `R2_ENDPOINT` | R* | — | `https://<accountid>.r2.cloudflarestorage.com` (*required when `ASA_STORAGE=r2`). |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` | R* | — | S3 API creds + bucket. |
| `R2_REGION` | | `auto` | |
| `R2_PUBLIC_BASE_URL` | | — | Optional CDN/custom domain to build URLs without presigning. |

### Auth + tenancy
| Var | R | Default | Notes |
|-----|---|---------|-------|
| `ASA_AUTH_MODE` | | `stub` | Set `jwt` in prod. `stub` is **refused** under `NODE_ENV=production` unless `ASA_AUTH_ALLOW_STUB=true`. |
| `AUTH_JWKS_URL` | R* | — | *Required when `ASA_AUTH_MODE=jwt`. Auth0 `…/.well-known/jwks.json`. |
| `AUTH_ISSUER` | | — | Recommended: `https://<tenant>.<region>.auth0.com/`. |
| `AUTH_AUDIENCE` | | — | Recommended: your Auth0 API identifier. |
| `AUTH_TENANT_CLAIM` | | `org_id` | Auth0: `org_id`. Clerk session-token v2: `o.id` (dotted paths supported). |
| `AUTH_USER_CLAIM` | | `sub` | |
| `ASA_AUTH_REQUIRED` | | `false` | `true` → reject even public-ish routes without a token. Leave default. |
| `FRONTEND_URL` | R | — | CORS allow-list (comma-separated) **and** CSP `frame-ancestors`. Required in prod — the api refuses to start without it. |
| `DESIGNS_ORIGIN` | | — | Phase 4d sandbox origin for untrusted HTML. Unset ⇒ same-origin (dev). |

### Quotas (optional)
| Var | Default | Notes |
|-----|---------|-------|
| `ASA_QUOTA_GENERATIONS` | unset ⇒ unmetered | Max vibes per tenant per period; a positive int enables the 429 gate. |
| `ASA_QUOTA_PERIOD` | `month` | `day` or `month`. |

### Fleet tuning
| Var | Default | Notes |
|-----|---------|-------|
| `ASA_EMBED_WORKER` | `true` | Set `false` on **asa-api** so only the worker fleet consumes. |
| `ASA_GEN_CONCURRENCY` | `4` | Per-worker parallelism. |
| `ASA_SHUTDOWN_DRAIN_MS` | `25000` | Graceful-drain budget for in-flight generation. |
| `ASA_APPEND_LOCK_TTL_S` | `600` | Append-wave lock TTL (auto-release if a worker dies mid-wave). |
| `OPENPENCIL_ENABLED` | `true` | Set `false` on the fleet unless you package the vendored canvas build. |

### External providers (generation)
Set on **asa-worker** (generation) and **asa-api** (refine/clarify LLM routes) — safest on both.
| Var | Notes |
|-----|-------|
| `ASA_PROVIDER` | `anthropic` (default) · `openrouter` · `zai` (GLM) · `nvidia`. Per-role overrides exist (`ASA_<ROLE>_PROVIDER`). |
| `ANTHROPIC_API_KEY` | Required when provider = anthropic (the default). |
| `OPENROUTER_API_KEY` / `ZAI_API_KEY` | Required when provider = openrouter / zai respectively. |
| `FAL_KEY` (or `FAL_API_KEY`) | **PAID** fal.ai image/video generation. Optional — omit to skip fal-backed assets. |
| `PEXELS_API_KEY` / `UNSPLASH_ACCESS_KEY` | Optional stock-image sourcing for heroes. |

> ⚠️ **Cost:** fal image/video generation is **paid per call**. Only set `FAL_KEY` if you intend to use it,
> and prefer setting `ASA_QUOTA_GENERATIONS` so a runaway tenant can't rack up spend.

---

## 4. Routine deploys

Railway auto-deploys on push to the connected branch:
1. Push → Railway builds the Docker image → **preDeploy** runs `node deploy/migrate.mjs` (idempotent) →
   the new api replicas must pass the `/ready` health check before receiving traffic (zero-downtime).
2. asa-worker redeploys independently (no health gate; it just reconnects to Redis).

Manual / CLI:
```
railway up --service asa-api
railway up --service asa-worker
```
**Schema-changing deploys:** because migrate is a `preDeployCommand`, deploy **asa-api first** so the
tables/columns exist before workers use them.

---

## 5. Verify a deploy (smoke test)

Liveness/readiness (no auth needed):
```
curl -s https://api.<host>/health          # {"status":"ok",...,"designsOrigin":"https://designs.<host>"}
curl -s https://api.<host>/ready            # {"ready":true,"checks":{"db":true,"redis":true,"storage":true},"role":"api"}
```
`/ready` returning 503 with a `checks` field false pinpoints the broken dependency.

Authenticated flow (grab an Auth0 access token for your API audience → `$TOKEN`):
```
H="-H Authorization:Bearer $TOKEN"
curl -s $H https://api.<host>/usage                      # quota snapshot (or {"enabled":false})
JOB=$(curl -s $H -XPOST https://api.<host>/generate -H 'content-type: application/json' \
      -d '{"prompt":"a calm tea brand","variantCount":2}' | jq -r .jobId)
curl -N $H "https://api.<host>/stream/$JOB"              # SSE: job_start → vibe events → job_complete
curl -s $H https://api.<host>/designs | jq length        # the new designs appear
```

Cross-instance SSE (the fleet's whole point): open the `/stream` from one browser tab while `/generate`
runs — with ≥2 api replicas behind the LB, the stream is delivered even though a worker (different
process) produced the events. If it hangs, Redis pub/sub or the LB's SSE buffering is the suspect (§7).

Origin isolation (Phase 4d):
```
curl -sI "https://designs.<host>/design-file/$DESIGN_ID" | grep -iE 'content-security-policy|x-content-type-options'

For V7 direct mode, set `DESIGNS_ORIGIN_ROUTING=api` when the designs hostname proxies this API. An edge
worker may use `publication-aware-edge` only after it resolves the active publication and verifies the pinned
manifest digest. `legacy-v6-edge` is a fail-closed declaration and prevents direct mode from starting.
# expect: Content-Security-Policy: frame-ancestors https://app.<host>; base-uri 'none'; form-action 'none'
#         X-Content-Type-Options: nosniff
```

Tenant isolation: two users in **different Auth0 orgs** must see disjoint `/designs`. A design's UUID is a
capability (public `/design-file`), but a tenant must never *enumerate* another's.

---

## 6. Rollback

**Code:** Railway → the service → **Deployments → ⋯ → Redeploy** a previous good deployment (do api and
worker together if they shipped together).

**Schema:** migrations are **additive and idempotent** (`CREATE TABLE/INDEX IF NOT EXISTS`, `ADD COLUMN IF
NOT EXISTS`), so rolling **code** back is safe — older code simply ignores newer columns. There are no
destructive down-migrations. The one historical destructive change (dropping the legacy `designs.html`
column) is handled by a separate, one-time backfill script and does not run on deploy. If a bad migration
ever ships, fix forward (edit `schema.sql`, redeploy) rather than hand-rolling a down-migration.

---

## 7. Scaling & tuning

| Signal | Lever |
|--------|-------|
| API latency / RPS / SSE fan-out | asa-api `numReplicas` (railway.json or dashboard). Stateless — scale freely. |
| Generation backlog (queue depth) | asa-worker `numReplicas` **and/or** `ASA_GEN_CONCURRENCY`. |
| Slow single generations | raise `ASA_GEN_CONCURRENCY` per worker before adding replicas. |
| Deploy drain too short | `ASA_SHUTDOWN_DRAIN_MS`. |

Workers scale **independently** of the api — a generation spike adds worker replicas without touching API
capacity, and vice-versa.

> **Known limit:** the boot orphan-sweep is api-role-only and can over-orphan a running job when a
> *second* api replica restarts (it flips other-instance `running` jobs to `orphaned`). BullMQ
> stalled-detection (`maxStalledCount:0`) is the durable backstop, but before scaling the **api** past ~2
> replicas, add a per-job work-claim. The worker fleet has no such limit — scale it freely.

---

## 8. Local fleet (staging rehearsal)

Rehearse the exact topology on one machine before touching prod:
```
cd ASA_UI_UX/asa
docker compose -f docker-compose.fleet.yml up --build --scale api=2 --scale worker=2
cd web && VITE_ASA_SERVER_URL=http://localhost:8080 npm run dev
```
Brings up Postgres + Redis + MinIO (S3/R2 parity) + a Caddy LB over 2 api + 2 worker. Run the §5 smoke
test against `http://localhost:8080`. Kill a worker mid-job (`docker kill …`) → BullMQ fails the stalled
job (no duplicate rows).

> **Build caveats** (also in the Dockerfile header): the `../pi-mono` `file:` deps need the monorepo in
> the build context, and a generation-capable worker image needs the **WORKER EXTRAS** block uncommented
> (`ffmpeg`, `python3`, `playwright install chromium`).

---

## 9. Troubleshooting

| Symptom | Likely cause → fix |
|---------|--------------------|
| api won't start, "Missing required environment variable" | A required var unset. The message names it. |
| api won't start, "ASA_AUTH_MODE=stub is not permitted in production" | Set `ASA_AUTH_MODE=jwt` (+ `AUTH_JWKS_URL`), or `ASA_AUTH_ALLOW_STUB=true` for an intentional internal deploy. |
| api won't start, CORS/FRONTEND_URL error | Set `FRONTEND_URL` in prod. |
| worker exits immediately, "requires REDIS_URL" | The worker has no `REDIS_URL`. Add the Redis reference var. |
| `/ready` 503, `checks.db:false` | Postgres unreachable / `DATABASE_URL` wrong / not migrated. |
| `/ready` 503, `checks.redis:false` | Redis unreachable / `REDIS_URL` wrong. |
| `/ready` 503, `checks.storage:false` | R2 creds/endpoint/bucket wrong (a `head` probe failed). |
| `/generate` returns 429 | Quota exhausted — body has `limit/used/resetAt`. Raise `ASA_QUOTA_GENERATIONS` or wait for reset. |
| `/generate` 401 (jwt mode) | Missing/invalid bearer token. |
| Enqueue succeeds but nothing generates | No worker consuming — check the worker service is up and on the same `REDIS_URL`; ensure api has `ASA_EMBED_WORKER=false` *and* a worker fleet exists (don't set false with no workers). |
| SSE stream hangs behind the LB | LB buffering SSE — the fleet Caddyfile sets `flush_interval -1`; ensure your prod proxy disables response buffering for `/stream`. |
| Design iframe blank / "refused to frame" | `FRONTEND_URL` (→ CSP `frame-ancestors`) doesn't include the SPA origin, or `DESIGNS_ORIGIN`/`VITE_DESIGNS_ORIGIN` mismatch. |
| Generation errors about a missing API key | Set the provider key for `ASA_PROVIDER` (default `ANTHROPIC_API_KEY`) on the worker (and api). |

**Logs:** Railway → service → Deployments → Logs. Boot prints `role=api|worker`, `queue: enabled/disabled`,
and the SSE-bus line — a fast sanity check that a service came up in the intended role.

---

## 10. Security checklist (what the platform guarantees — verify each deploy)

- [ ] `ASA_AUTH_MODE=jwt` — every request carries a verified Auth0 token; missing/invalid ⇒ 401 (fail-closed).
- [ ] Tenant isolation — enumeration queries scope by `tenant_id`; a tenant cannot list another's designs/boards/systems.
- [ ] `FRONTEND_URL` set — CORS is an allow-list (never `origin:*` with credentials), and CSP `frame-ancestors` limits who can embed designs.
- [ ] `DESIGNS_ORIGIN` set to a **separate** host — untrusted design JS can't reach the app origin's session (Phase 4d).
- [ ] `DATABASE_URL` uses TLS (managed PG); verification is on.
- [ ] Quotas (`ASA_QUOTA_GENERATIONS`) set if generation is user-triggered — caps spend + abuse.
- [ ] `FAL_KEY` set only if fal (paid) assets are intended.
