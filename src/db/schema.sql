-- ASA Local PostgreSQL Schema
-- Run once: psql $DATABASE_URL -f src/db/schema.sql

CREATE TABLE IF NOT EXISTS boards (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS designs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt       TEXT NOT NULL,
  filepath     TEXT NOT NULL,        -- relative path from output/designs/
  variation    JSONB,                -- VariationVector used
  style_preset JSONB,                -- StylePreset if style-dropped
  board_id     UUID REFERENCES boards(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- Object-storage pointer (scale-out). The design's HTML bytes live in object storage (R2 in prod,
-- local-fs in dev) under this key (tenants/{t}/designs/{id}.html); reads resolve via it and fall back to
-- the on-disk `filepath` only (core/persistence/design-blob). This file no longer creates the former
-- `html` TEXT mirror column — an older install still carrying it is migrated then dropped by
-- deploy/backfill-object-store.ts (run ONCE, after deploying this code), never at boot (schema.sql runs
-- on every start, so a destructive DROP here would race the backfill).
ALTER TABLE designs ADD COLUMN IF NOT EXISTS object_key TEXT;

-- Durable IDENTITY storage. The vibe's resolved DesignSystem (divergence seed, palette variant,
-- authored take) is the record click-in commits from; the `.ds.json` sidecar next to `filepath`
-- is as ephemeral as the HTML file, so persist it here too and read DB-first (sidecar fallback).
ALTER TABLE designs ADD COLUMN IF NOT EXISTS ds JSONB;

CREATE TABLE IF NOT EXISTS style_presets (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,          -- unique PER TENANT (style_presets_tenant_name_idx below), not globally
  preset     JSONB NOT NULL,         -- StylePreset JSON
  source_id  UUID REFERENCES designs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS designs_board_id_idx ON designs (board_id);
CREATE INDEX IF NOT EXISTS designs_created_at_idx ON designs (created_at DESC);
CREATE INDEX IF NOT EXISTS style_presets_name_idx ON style_presets (name);

-- ─────────────────────────────────────────────────────────────────────────────
-- ASA V5 — Workbench
--
-- A vibe (a `designs` row) is a cheap, throwaway DIRECTION. Clicking into one
-- COMMITS an identity: it resolves the archetype into a concrete DesignSystem and
-- opens a persistent workbench scoped to it. These tables are that workbench's
-- durable state, so a click-in survives a server restart (the session manager is
-- a cache over them — see core/workbench/).
-- ─────────────────────────────────────────────────────────────────────────────

-- The archetype a vibe was generated from. Recorded so the click-in step can
-- re-resolve the IDENTICAL DesignSystem (resolveDesignSystem is deterministic on
-- {archetype, vibeId, prompt}). v4 rows predate this and stay NULL (not committable).
ALTER TABLE designs ADD COLUMN IF NOT EXISTS archetype_id TEXT;

-- v5: the vibe's fan-out-generated bench asset SPECS (PersistedVibeAsset[]: slot + tool + editable
-- source IR + tokensConsumed + renderedPath). Click-in re-resolves the DS from scratch (dropping any
-- runtime assets), so these are persisted here to carry the generated, re-themeable specs across that
-- boundary — commitVibeToSystem re-attaches them to the new system's asset_manifest. NULL for vibes
-- with no bench assets. Read only at commit (kept out of DESIGN_COLUMNS so list/record reads stay lean).
ALTER TABLE designs ADD COLUMN IF NOT EXISTS assets JSONB;

-- A committed identity. `ds` is the full resolved DesignSystem (meta+brief+tokens
-- +assets) — the single source of truth every page and bench asset reads from.
CREATE TABLE IF NOT EXISTS design_systems (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vibe_id      UUID REFERENCES designs(id) ON DELETE SET NULL,  -- the vibe committed from
  prompt       TEXT NOT NULL,
  archetype_id TEXT NOT NULL,
  ds           JSONB NOT NULL,        -- DesignSystem (assets fill in as bench gen completes)
  created_at   TIMESTAMPTZ DEFAULT now(),
  updated_at   TIMESTAMPTZ DEFAULT now()
);

-- Pages within a locked system. Page 0 is seeded from the vibe HTML on click-in;
-- later pages (Phase 3) inherit the same identity. doc_ref is the OpenPencil node
-- id (Phase 4) — NULL until the page is opened on the canvas.
CREATE TABLE IF NOT EXISTS workbench_pages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  system_id   UUID NOT NULL REFERENCES design_systems(id) ON DELETE CASCADE,
  idx         INTEGER NOT NULL,      -- ordering within the system (0 = seed page)
  title       TEXT,
  html        TEXT NOT NULL,
  doc_ref     TEXT,
  active_v7_run_id TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);
-- One page per (system, idx): idx is the page's stable position, not a duplicate-able tag.
CREATE UNIQUE INDEX IF NOT EXISTS workbench_pages_system_idx ON workbench_pages (system_id, idx);

-- Immutable PageDocument history. Drafts deliberately never enter this table.
CREATE TABLE IF NOT EXISTS workbench_page_revisions (
  run_id          TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  system_id       UUID NOT NULL REFERENCES design_systems(id) ON DELETE CASCADE,
  page_id         UUID NOT NULL REFERENCES workbench_pages(id) ON DELETE CASCADE,
  parent_run_id   TEXT REFERENCES workbench_page_revisions(run_id),
  document        JSONB NOT NULL,
  rendered_html   TEXT NOT NULL,
  document_digest TEXT NOT NULL,
  rendered_digest TEXT NOT NULL,
  provenance      JSONB NOT NULL,
  client_identity JSONB NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workbench_page_revisions_page_created_idx
  ON workbench_page_revisions (tenant_id, page_id, created_at DESC);

-- Idempotent upgrade path for databases created before MCP-native revisions.
ALTER TABLE workbench_pages ADD COLUMN IF NOT EXISTS active_v7_run_id TEXT;
ALTER TABLE workbench_pages ADD COLUMN IF NOT EXISTS published_v7_run_id TEXT;

-- Bench-generated assets for a system, one row per slot. `source` is the editable
-- bench IR (regenerable/re-themeable); `rendered_path` is the served sidecar URL of
-- the baked output. status tracks the poster-now / render-later lifecycle.
CREATE TABLE IF NOT EXISTS asset_manifest (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  system_id       UUID NOT NULL REFERENCES design_systems(id) ON DELETE CASCADE,
  slot            TEXT NOT NULL,     -- 'logo' | 'hero' | 'illustration:0' …
  tool            TEXT NOT NULL,     -- 'sanji' | 'picasso' | 'scopper' | 'ascii'
  status          TEXT NOT NULL,     -- 'poster' | 'rendering' | 'ready' | 'error'
  source          TEXT,              -- editable bench IR (null while rendering)
  rendered_path   TEXT,              -- served sidecar URL of the baked output
  tokens_consumed JSONB,             -- string[] of token dot-paths the asset consumed
  error           TEXT,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (system_id, slot)
);

-- Immutable editable source sidecars. PageDocument stores only {assetId, revision}.
CREATE TABLE IF NOT EXISTS asset_source_revisions (
  asset_id        UUID NOT NULL REFERENCES asset_manifest(id) ON DELETE CASCADE,
  revision        INTEGER NOT NULL,
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  system_id       UUID NOT NULL REFERENCES design_systems(id) ON DELETE CASCADE,
  schema_version  INTEGER NOT NULL,
  parent_revision INTEGER,
  source          JSONB NOT NULL,
  source_digest   TEXT NOT NULL,
  rendered_digest TEXT NOT NULL,
  rendered_artifact JSONB,
  tokens_consumed JSONB NOT NULL DEFAULT '[]'::jsonb,
  provenance      JSONB NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (asset_id, revision)
);
ALTER TABLE asset_source_revisions ADD COLUMN IF NOT EXISTS rendered_artifact JSONB;
CREATE INDEX IF NOT EXISTS asset_source_revisions_system_idx
  ON asset_source_revisions (tenant_id, system_id, asset_id, revision DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- Generation jobs + SSE event log (durable feed)
--
-- A generation job's replayable state. Without it a mid-job server restart loses
-- the feed silently (the webview's EventSource reconnects to a job the process no
-- longer knows about → an infinite spinner) and /append 404s past the in-memory
-- cap. jobs holds what an append needs to continue; job_events is the append-only
-- SSE log a reconnecting client replays from (Last-Event-ID). Single-replica: seq
-- is assigned in-process; a second replica would need work-claim semantics on top.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS jobs (
  id              UUID PRIMARY KEY,                 -- supplied by the server (the SSE jobId)
  prompt          TEXT NOT NULL,
  product_context JSONB,
  directions      JSONB,                            -- BatchDirections (selections + archetypes)
  count           INTEGER NOT NULL DEFAULT 0,       -- vibe slots dispatched so far (= next append startIndex)
  board_id        UUID,
  style_preset    JSONB,
  enable_critique BOOLEAN NOT NULL DEFAULT false,
  media_asset_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  status          TEXT NOT NULL DEFAULT 'running',  -- 'running' | 'complete' | 'error' | 'orphaned'
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jobs_status_idx ON jobs (status);

-- Append-only SSE event log. seq is monotonic per job (the SSE event id) so a
-- reconnect with Last-Event-ID replays only newer rows. Rows cascade with the job.
CREATE TABLE IF NOT EXISTS job_events (
  job_id     UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  event      JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (job_id, seq)
);

-- The op log. v5 is single-user so every op applies immediately; the actor +
-- status columns exist NOW so turn-locking + an oracle gate slot in later without
-- a migration (cf. PCBPnR's attributed op-log: an agent must never self-accept).
CREATE TABLE IF NOT EXISTS workbench_ops (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  system_id   UUID NOT NULL REFERENCES design_systems(id) ON DELETE CASCADE,
  seq         INTEGER NOT NULL,      -- monotonic per system
  actor       TEXT NOT NULL,         -- 'human' | 'agent'
  kind        TEXT NOT NULL,         -- 'commit' | 'add_page' | 'edit_asset' …
  payload     JSONB,
  status      TEXT NOT NULL DEFAULT 'applied',  -- 'applied' | 'proposed' | 'rejected'
  created_at  TIMESTAMPTZ DEFAULT now()
);
-- seq is monotonic per system — enforce it so a concurrent double-append can't collide.
CREATE UNIQUE INDEX IF NOT EXISTS workbench_ops_system_seq_idx ON workbench_ops (system_id, seq);

-- ─────────────────────────────────────────────────────────────────────────────
-- Harvest libraries (scale-out). The harvested-template + component BYTES live in
-- object storage (R2/local); these tables are the durable, listable, tenant-scoped
-- INDEX over them. Also created idempotently at boot (ensureHarvestSchema).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS harvested_templates (
  id               UUID PRIMARY KEY,
  tenant_id        TEXT NOT NULL DEFAULT 'default',
  source_design_id UUID,
  archetype_id     TEXT,
  stance           TEXT,
  fingerprint      TEXT,
  promotion_state  TEXT NOT NULL DEFAULT 'quarantined',
  promotion_score  INTEGER NOT NULL DEFAULT 0,
  promotion        JSONB,
  object_key       TEXT NOT NULL,
  created_at       TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS harvested_templates_tenant_idx ON harvested_templates (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS harvested_templates_promotion_idx
  ON harvested_templates (tenant_id, promotion_state, promotion_score DESC);

CREATE TABLE IF NOT EXISTS harvested_components (
  tenant_id        TEXT NOT NULL DEFAULT 'default',
  signature        TEXT NOT NULL,
  id               TEXT NOT NULL,
  type             TEXT NOT NULL,
  tag              TEXT NOT NULL,
  classes          JSONB,
  source_design_id UUID,
  object_key       TEXT NOT NULL,
  created_at       TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (tenant_id, signature)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Multi-tenancy (Phase 4b) — tenant_id on every remaining domain table.
--
-- New rows are stamped from the ambient tenant context (AsyncLocalStorage, set by
-- the auth middleware per request / the worker from the job payload). The NOT NULL
-- DEFAULT 'default' backfills every pre-4b row and keeps single-tenant + stub-mode
-- installs working unchanged. Placed at the end so the tables already exist; the
-- harvest tables above ship tenant_id natively. Isolation policy:
--   • ENUMERATION queries (list*) HARD-filter WHERE tenant_id = $t — the real boundary.
--   • single-row reads on the PUBLIC capability routes stay by-UUID (the unguessable id
--     IS the capability; a public route carries no tenant): /design-file → designs,
--     /stream → jobs. Those two tables are capability-READ + tenant-scoped WRITE + a
--     route-level ownership gate on the sensitive mutation (/append checks jobs.tenant_id).
--   • fully-authed subtrees (boards, style_presets, design_systems + workbench children)
--     scope BOTH reads and writes.
-- Idempotent: ADD COLUMN IF NOT EXISTS on every deploy.
ALTER TABLE boards          ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE designs         ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE style_presets   ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE design_systems  ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE workbench_pages ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE asset_manifest  ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE jobs            ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default';

-- Enumeration indexes match the (tenant_id, created_at DESC) list shape.
CREATE INDEX IF NOT EXISTS designs_tenant_created_idx        ON designs        (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS boards_tenant_created_idx         ON boards         (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS design_systems_tenant_created_idx ON design_systems (tenant_id, created_at DESC);

-- style_presets.name was globally UNIQUE — that collides across tenants (two tenants
-- can't both name a preset "foo"). Make uniqueness per-tenant: drop the old constraint,
-- add a (tenant_id, name) unique index (the ON CONFLICT target used by saveStylePreset).
ALTER TABLE style_presets DROP CONSTRAINT IF EXISTS style_presets_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS style_presets_tenant_name_idx ON style_presets (tenant_id, name);

-- ─────────────────────────────────────────────────────────────────────────────
-- Per-tenant generation quota (Phase 4c). One counter row per (tenant, period);
-- `generations` counts VIBES produced this period (the cost unit). The pre-enqueue
-- check does an ATOMIC conditional increment (reserveQuota) so two concurrent
-- requests can't both slip past the cap. period is a bucket string: 'YYYY-MM'
-- (monthly) or 'YYYY-MM-DD' (daily). Disabled unless ASA_QUOTA_GENERATIONS is set,
-- so this table just stays empty in single-tenant/dev deploys.
CREATE TABLE IF NOT EXISTS usage (
  tenant_id    TEXT NOT NULL,
  period       TEXT NOT NULL,
  generations  INTEGER NOT NULL DEFAULT 0,
  updated_at   TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (tenant_id, period)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- ASA v7 shadow comparison index. Full immutable evidence remains in object storage;
-- these bounded, tenant-scoped dimensions support calibration and operational queries.
CREATE TABLE IF NOT EXISTS v7_shadow_runs (
  tenant_id                    TEXT NOT NULL,
  run_id                       TEXT NOT NULL,
  legacy_design_id             TEXT NOT NULL,
  outcome                      TEXT NOT NULL CHECK (outcome IN ('complete', 'rejected', 'failed', 'skipped')),
  artistry_decision            TEXT CHECK (artistry_decision IN ('unassessed', 'accepted', 'rejected')),
  failure_reason               TEXT,
  artifact_manifest_key        TEXT,
  artifact_created_at          TIMESTAMPTZ,
  document_id                  TEXT,
  page_kind                    TEXT,
  authored_archetype_id        TEXT,
  prompt_digest                TEXT NOT NULL,
  author_mode                  TEXT NOT NULL,
  distinctiveness_mode         TEXT NOT NULL,
  latency_ms                   INTEGER NOT NULL DEFAULT 0,
  repair_count                 INTEGER NOT NULL DEFAULT 0,
  candidate_count              INTEGER NOT NULL DEFAULT 0,
  accepted_candidate_count     INTEGER NOT NULL DEFAULT 0,
  eliminated_candidate_count   INTEGER NOT NULL DEFAULT 0,
  pending_candidate_count      INTEGER NOT NULL DEFAULT 0,
  visual_algorithm             TEXT,
  static_score                 INTEGER,
  static_minimum_score         INTEGER,
  static_passed                BOOLEAN,
  signature_move_id            TEXT,
  composition_fingerprint      TEXT,
  escape_capability_id         TEXT,
  escape_capability_version    INTEGER,
  cost_usd                     NUMERIC,
  input_tokens                 INTEGER,
  output_tokens                INTEGER,
  cache_read_tokens            INTEGER,
  cache_write_tokens           INTEGER,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, run_id)
);
CREATE INDEX IF NOT EXISTS v7_shadow_runs_tenant_created_idx
  ON v7_shadow_runs (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS v7_shadow_runs_tenant_outcome_idx
  ON v7_shadow_runs (tenant_id, outcome, created_at DESC);
CREATE INDEX IF NOT EXISTS v7_shadow_runs_tenant_archetype_idx
  ON v7_shadow_runs (tenant_id, authored_archetype_id, created_at DESC);
CREATE INDEX IF NOT EXISTS v7_shadow_runs_tenant_fingerprint_idx
  ON v7_shadow_runs (tenant_id, composition_fingerprint);

CREATE TABLE IF NOT EXISTS v7_candidate_metrics (
  tenant_id                    TEXT NOT NULL,
  run_id                       TEXT NOT NULL,
  candidate_id                 TEXT NOT NULL,
  archetype_id                 TEXT NOT NULL,
  status                       TEXT NOT NULL CHECK (status IN ('pending_judgement', 'accepted', 'eliminated')),
  static_score                 INTEGER NOT NULL,
  static_minimum_score         INTEGER NOT NULL,
  static_passed                BOOLEAN NOT NULL,
  signature_move_id            TEXT NOT NULL,
  composition_fingerprint      TEXT NOT NULL,
  escape_capability_id         TEXT,
  escape_capability_version    INTEGER,
  verifier_score               NUMERIC,
  signature_legibility_score   NUMERIC,
  genericity_score             NUMERIC,
  minimum_pairwise_distance    NUMERIC,
  capture_count                INTEGER NOT NULL DEFAULT 0,
  pairwise_distances           JSONB NOT NULL DEFAULT '{}'::jsonb,
  finding_count                INTEGER NOT NULL DEFAULT 0,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, run_id, candidate_id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES v7_shadow_runs (tenant_id, run_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS v7_candidate_metrics_calibration_idx
  ON v7_candidate_metrics (tenant_id, archetype_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS v7_candidate_metrics_fingerprint_idx
  ON v7_candidate_metrics (tenant_id, composition_fingerprint);

CREATE TABLE IF NOT EXISTS v7_component_usage (
  tenant_id          TEXT NOT NULL,
  run_id             TEXT NOT NULL,
  component          TEXT NOT NULL,
  component_version  INTEGER NOT NULL,
  variant            TEXT NOT NULL,
  uses               INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, run_id, component, component_version, variant),
  FOREIGN KEY (tenant_id, run_id) REFERENCES v7_shadow_runs (tenant_id, run_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS v7_component_usage_component_idx
  ON v7_component_usage (tenant_id, component, component_version);

-- Governed v7 publication history. Artifacts remain immutable in object storage; publication only
-- selects which verified run /design-file serves. Deactivation restores the untouched v6 source.
CREATE TABLE IF NOT EXISTS v7_design_publications (
  publication_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                TEXT NOT NULL,
  legacy_design_id         TEXT NOT NULL,
  run_id                   TEXT NOT NULL,
  artifact_manifest_key    TEXT NOT NULL,
  artifact_manifest_digest TEXT NOT NULL,
  document_id              TEXT NOT NULL,
  candidate_id             TEXT NOT NULL,
  published_by             TEXT NOT NULL,
  published_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  deactivated_by           TEXT,
  deactivated_at           TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS v7_design_publications_active_idx
  ON v7_design_publications (tenant_id, legacy_design_id)
  WHERE deactivated_at IS NULL;
CREATE INDEX IF NOT EXISTS v7_design_publications_history_idx
  ON v7_design_publications (tenant_id, legacy_design_id, published_at DESC);
