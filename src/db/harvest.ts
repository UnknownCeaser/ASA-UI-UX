/**
 * Postgres index for the harvest libraries. The harvested-template + component BYTES live in object
 * storage (R2/local); these tables are the durable, listable, tenant-scoped INDEX over them — closing
 * the "disk-only, no DB table, lost on container restart" gap. Metadata rich enough that the library
 * LIST views are a pure SQL read (no per-item object fetch); the full IR/HTML is fetched from object
 * storage only for a single-item preview.
 */

import { getPool } from "./client.js";
import type { HarvestPromotionRecord, HarvestPromotionState } from "../core/harvest/types.js";

// ── schema (idempotent; also in schema.sql for fresh installs) ──────────────────
export async function ensureHarvestSchema(): Promise<void> {
  const pool = getPool();
  await pool.query(`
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
    CREATE INDEX IF NOT EXISTS harvested_templates_tenant_idx
      ON harvested_templates (tenant_id, created_at DESC);
    ALTER TABLE harvested_templates ADD COLUMN IF NOT EXISTS promotion_state TEXT NOT NULL DEFAULT 'quarantined';
    ALTER TABLE harvested_templates ADD COLUMN IF NOT EXISTS promotion_score INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE harvested_templates ADD COLUMN IF NOT EXISTS promotion JSONB;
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
  `);
}

// ── harvested templates ─────────────────────────────────────────────────────────
export interface HarvestTemplateIndexRow {
  id: string;
  tenantId: string;
  sourceDesignId?: string;
  archetypeId?: string;
  stance?: string;
  fingerprint?: string;
  promotion: HarvestPromotionRecord;
  objectKey: string;
}

/** Upsert a template row (re-harvesting under the same id re-points object_key). */
export async function insertHarvestedTemplate(row: HarvestTemplateIndexRow): Promise<void> {
  await getPool().query(
    `INSERT INTO harvested_templates
       (id, tenant_id, source_design_id, archetype_id, stance, fingerprint, promotion_state, promotion_score, promotion, object_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       object_key = EXCLUDED.object_key,
       promotion_state = EXCLUDED.promotion_state,
       promotion_score = EXCLUDED.promotion_score,
       promotion = EXCLUDED.promotion`,
    [
      row.id, row.tenantId, row.sourceDesignId ?? null, row.archetypeId ?? null, row.stance ?? null,
      row.fingerprint ?? null, row.promotion.state, row.promotion.score, JSON.stringify(row.promotion), row.objectKey,
    ],
  );
}

export async function getHarvestedTemplateKey(tenantId: string, id: string): Promise<string | null> {
  const { rows } = await getPool().query<{ object_key: string }>(
    `SELECT object_key FROM harvested_templates WHERE tenant_id = $1 AND id = $2`,
    [tenantId, id],
  );
  return rows[0]?.object_key ?? null;
}

export interface HarvestTemplateMeta {
  id: string;
  sourceDesignId: string | null;
  archetypeId: string | null;
  stance: string | null;
  fingerprint: string | null;
  promotionState: HarvestPromotionState;
  promotionScore: number;
  createdAt: Date;
}
export async function listHarvestedTemplateMetas(tenantId: string): Promise<HarvestTemplateMeta[]> {
  const { rows } = await getPool().query<{
    id: string; source_design_id: string | null; archetype_id: string | null;
    stance: string | null; fingerprint: string | null; promotion_state: HarvestPromotionState;
    promotion_score: number; created_at: Date;
  }>(
    `SELECT id, source_design_id, archetype_id, stance, fingerprint, promotion_state, promotion_score, created_at
       FROM harvested_templates WHERE tenant_id = $1 ORDER BY created_at DESC`,
    [tenantId],
  );
  return rows.map((r) => ({
    id: r.id, sourceDesignId: r.source_design_id, archetypeId: r.archetype_id,
    stance: r.stance, fingerprint: r.fingerprint, promotionState: r.promotion_state,
    promotionScore: r.promotion_score, createdAt: r.created_at,
  }));
}

// ── harvested components (dedup by (tenant, signature)) ──────────────────────────
export interface HarvestComponentIndexRow {
  tenantId: string;
  signature: string;
  id: string;
  type: string;
  tag: string;
  classes?: string[];
  sourceDesignId?: string;
  objectKey: string;
}

/** Insert a component row IF its signature is new for the tenant. Returns true when a row was inserted
 *  (the dedup that turns "every instance" into "distinct styles" — the caller then writes the bytes). */
export async function insertHarvestedComponentIfNew(row: HarvestComponentIndexRow): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `INSERT INTO harvested_components (tenant_id, signature, id, type, tag, classes, source_design_id, object_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (tenant_id, signature) DO NOTHING`,
    [row.tenantId, row.signature, row.id, row.type, row.tag, row.classes ? JSON.stringify(row.classes) : null, row.sourceDesignId ?? null, row.objectKey],
  );
  return (rowCount ?? 0) > 0;
}

export async function getHarvestedComponentKey(tenantId: string, signature: string): Promise<string | null> {
  const { rows } = await getPool().query<{ object_key: string }>(
    `SELECT object_key FROM harvested_components WHERE tenant_id = $1 AND signature = $2`,
    [tenantId, signature],
  );
  return rows[0]?.object_key ?? null;
}

export interface HarvestComponentMeta {
  id: string;
  type: string;
  signature: string;
  tag: string;
  classes: string[];
  sourceDesignId: string | null;
}
export async function listHarvestedComponentMetas(tenantId: string): Promise<HarvestComponentMeta[]> {
  const { rows } = await getPool().query<{
    id: string; type: string; signature: string; tag: string; classes: string[] | null; source_design_id: string | null;
  }>(
    `SELECT id, type, signature, tag, classes, source_design_id
       FROM harvested_components WHERE tenant_id = $1 ORDER BY created_at DESC`,
    [tenantId],
  );
  return rows.map((r) => ({
    id: r.id, type: r.type, signature: r.signature, tag: r.tag,
    classes: r.classes ?? [], sourceDesignId: r.source_design_id,
  }));
}
