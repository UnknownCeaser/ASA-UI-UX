# ASA deploy — fleet topology (Phase 5)

ASA runs as **one image, two roles**, off shared managed backends. This retires the old single-container
model (`deploy/entrypoint.sh`, embedded Postgres, `max_instances=1`) in favor of a horizontally-scaled
fleet.

```
            ┌─────────────── Cloudflare Pages (SPA, built with VITE_ASA_SERVER_URL + VITE_DESIGNS_ORIGIN)
            │
  browser ──┼── api.<host>        → N × api    (ASA_ROLE=api, stateless, ASA_EMBED_WORKER=false)
            │        │  enqueue        │ subscribe (SSE)
            │        ▼                 ▲
            │   Redis (Upstash)  ── BullMQ queue + pub/sub + append lock
            │        │  consume
            │        ▼
            │      M × worker    (ASA_ROLE=worker, headless, autoscaled to generation load)
            │        │
            └── designs.<host>   → the SAME api image serving ONLY untrusted design HTML (Phase 4d origin
                                    isolation); a separate hostname, same service.
                     │
   Postgres (Neon) ──┴── metadata + pointers      R2 — artifact bytes (tenants/{t}/…)
```

## Roles (one image)

| Role | Env | Runs | Scale on |
|------|-----|------|----------|
| `api` | `ASA_ROLE=api` (default), `ASA_EMBED_WORKER=false` | Express HTTP: CRUD, enqueue, SSE terminate | request/SSE load |
| `worker` | `ASA_ROLE=worker` | `dist/worker/index.js` — BullMQ consumer, no HTTP | generation queue depth |

- `api` boots the HTTP surface + the cross-instance SSE bus. With `ASA_EMBED_WORKER=false` it does **not**
  consume the queue — the worker fleet does. (Leave it unset/true for a single-node dev box.)
- `worker` **requires** `REDIS_URL` and exits(1) loudly without it. It publishes progress to Redis so SSE
  reaches API instances on other processes (Phase 3 pub/sub bus).
- `GET /health` = liveness; `GET /ready` = readiness (DB + Redis + object store reachable) → gate LB
  rotation on `/ready` (200 ready / 503 not).

## Required env (both roles)

| Var | Example | Notes |
|-----|---------|-------|
| `DATABASE_URL` | `postgres://…` | Neon/managed PG; TLS verified (don't disable it) |
| `REDIS_URL` | `rediss://…` | Upstash/managed; enables the queue + pub/sub |
| `ASA_STORAGE` | `r2` | else `local` (dev) |
| `R2_ENDPOINT` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` | | S3 API creds (R2 or MinIO) |
| `FRONTEND_URL` | `https://app.<host>` | CORS allow-list (required in prod) + CSP frame-ancestors |
| `DESIGNS_ORIGIN` | `https://designs.<host>` | Phase 4d sandbox origin for untrusted HTML |
| `ASA_AUTH_MODE` | `jwt` | `AUTH_JWKS_URL` (+ optional issuer/audience/claims); `stub` refused in prod unless `ASA_AUTH_ALLOW_STUB=true` |
| `ASA_QUOTA_GENERATIONS` | `500` | per-tenant vibes/period; unset ⇒ unmetered (`ASA_QUOTA_PERIOD=day\|month`) |
| `ASA_EMBED_WORKER` | `false` | on `api` when a worker fleet exists |
| `ASA_GEN_CONCURRENCY` | `4` | per-worker parallelism |

## Release step (once per deploy, before api/worker start)

```
DATABASE_URL=… node deploy/migrate.mjs      # or: npm run migrate
```

`schema.sql` is idempotent; the api/worker also ensure-create the jobs/harvest/usage tables at boot, but
the domain tables live only in `schema.sql`, so run migrate first.

## Local fleet (proves the topology on one machine)

```
docker compose -f docker-compose.fleet.yml up --build --scale api=2 --scale worker=2
cd web && npm run dev        # the SPA, pointed at http://localhost:8080
```

Postgres + Redis + MinIO (S3/R2 parity) + a Caddy LB fronting the api replicas. The acceptance check
(from the plan): `POST /generate` on one api replica → a worker consumes it → SSE streams to a client on
the **other** api replica (cross-instance pub/sub) → no double-append (shared Redis lock). Kill a worker
mid-job → BullMQ fails the stalled job (`maxStalledCount:0`), never duplicates it.

## Worker image note

Generation shells out to `ffmpeg` / Python / a headless browser (Playwright) and uses `@napi-rs/canvas`.
The base `Dockerfile` covers the Node app + canvas; uncomment the **WORKER EXTRAS** block for a
worker-capable image (`ffmpeg`, `python3`, `playwright install chromium`). Keeping those out of the api
image keeps it small.

## Host: Railway (chosen) — managed Postgres + Redis, Auth0

Config-as-code is committed; the rest is Railway dashboard wiring. See `deploy/railway.env.example` for the
full per-service variable contract.

**Project layout — two services off this one repo + two plugins:**

| Service | Config file (Settings → Config-as-code path) | Role |
|---------|----------------------------------------------|------|
| `asa-api` | `railway.json` (default) | HTTP surface, 2 replicas, `/ready` health check, migrate as preDeploy |
| `asa-worker` | `railway.worker.json` | headless BullMQ consumer, 2 replicas, no health check |
| Postgres plugin | — | `DATABASE_URL` (reference it into both services) |
| Redis plugin | — | `REDIS_URL` (managed on-platform; queue + pub/sub + append lock) |

**Steps:**
1. Add the **Postgres** and **Redis** plugins to the project.
2. Create **asa-api** from this repo (uses `railway.json`). Set its variables from `railway.env.example`
   (the api-only block: `ASA_ROLE=api`, `ASA_EMBED_WORKER=false`). Reference `${{Postgres.DATABASE_URL}}`
   and `${{Redis.REDIS_URL}}`.
3. Create **asa-worker** from the same repo; in Settings set the **config path** to `/railway.worker.json`
   and the worker-only vars (`ASA_ROLE=worker`, `ASA_GEN_CONCURRENCY`). Same DB/Redis references.
4. **Schema:** the api's `preDeployCommand` runs `node deploy/migrate.mjs` on every deploy. On FIRST setup
   (or a schema change), deploy the **api first** so the domain tables exist before the worker writes —
   or run `railway run --service asa-api node deploy/migrate.mjs` once.
5. **Auth0:** create an API (its identifier → `AUTH_AUDIENCE`) and enable **Organizations** so tokens
   carry `org_id` (→ ASA's `tenant_id`). Set `ASA_AUTH_MODE=jwt` + `AUTH_JWKS_URL`/`AUTH_ISSUER`/
   `AUTH_AUDIENCE`. The SPA obtains an Auth0 access token and sends it as `Authorization: Bearer`.
6. **Domains (Phase 4d):** on **asa-api**, add TWO custom domains — `api.<host>` (app API + SSE) and
   `designs.<host>` (untrusted design HTML, sandbox origin). Set `FRONTEND_URL=https://app.<host>` and
   `DESIGNS_ORIGIN=https://designs.<host>`. Build the SPA with `VITE_ASA_SERVER_URL=https://api.<host>`
   and `VITE_DESIGNS_ORIGIN=https://designs.<host>` and host it (CF Pages / Railway static / Vercel).
7. **Scale:** `numReplicas` in the config files (or the dashboard). Worker autoscaling on queue depth is a
   dashboard/metrics concern — scale the worker service to generation load independently of the api.

**Observability (follow-up):** queue depth, worker utilization, and job duration aren't emitted yet —
add a metrics endpoint / exporter and Railway metric alerts. The orphan sweep is API-role-only and can
over-orphan in a multi-api fleet (a known limitation; BullMQ stalled-detection is the durable backstop) —
revisit with a per-job work-claim before scaling the api past a couple of replicas.
