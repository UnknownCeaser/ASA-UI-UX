/**
 * Postgres index for the harvest libraries. The harvested-template + component BYTES live in object
 * storage (R2/local); these tables are the durable, listable, tenant-scoped INDEX over them — closing
 * the "disk-only, no DB table, lost on container restart" gap. Metadata rich enough that the library
 * LIST views are a pure SQL read (no per-item object fetch); the full IR/HTML is fetched from object
 * storage only for a single-item preview.
 */
import { getPool } from "./client.js";
// ── schema (idempotent; also in schema.sql for fresh installs) ──────────────────
export async function ensureHarvestSchema() {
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
/** Upsert a template row (re-harvesting under the same id re-points object_key). */
export async function insertHarvestedTemplate(row) {
    await getPool().query(`INSERT INTO harvested_templates
       (id, tenant_id, source_design_id, archetype_id, stance, fingerprint, promotion_state, promotion_score, promotion, object_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       object_key = EXCLUDED.object_key,
       promotion_state = EXCLUDED.promotion_state,
       promotion_score = EXCLUDED.promotion_score,
       promotion = EXCLUDED.promotion`, [
        row.id, row.tenantId, row.sourceDesignId ?? null, row.archetypeId ?? null, row.stance ?? null,
        row.fingerprint ?? null, row.promotion.state, row.promotion.score, JSON.stringify(row.promotion), row.objectKey,
    ]);
}
export async function getHarvestedTemplateKey(tenantId, id) {
    const { rows } = await getPool().query(`SELECT object_key FROM harvested_templates WHERE tenant_id = $1 AND id = $2`, [tenantId, id]);
    return rows[0]?.object_key ?? null;
}
export async function listHarvestedTemplateMetas(tenantId) {
    const { rows } = await getPool().query(`SELECT id, source_design_id, archetype_id, stance, fingerprint, promotion_state, promotion_score, created_at
       FROM harvested_templates WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]);
    return rows.map((r) => ({
        id: r.id, sourceDesignId: r.source_design_id, archetypeId: r.archetype_id,
        stance: r.stance, fingerprint: r.fingerprint, promotionState: r.promotion_state,
        promotionScore: r.promotion_score, createdAt: r.created_at,
    }));
}
/** Insert a component row IF its signature is new for the tenant. Returns true when a row was inserted
 *  (the dedup that turns "every instance" into "distinct styles" — the caller then writes the bytes). */
export async function insertHarvestedComponentIfNew(row) {
    const { rowCount } = await getPool().query(`INSERT INTO harvested_components (tenant_id, signature, id, type, tag, classes, source_design_id, object_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (tenant_id, signature) DO NOTHING`, [row.tenantId, row.signature, row.id, row.type, row.tag, row.classes ? JSON.stringify(row.classes) : null, row.sourceDesignId ?? null, row.objectKey]);
    return (rowCount ?? 0) > 0;
}
export async function getHarvestedComponentKey(tenantId, signature) {
    const { rows } = await getPool().query(`SELECT object_key FROM harvested_components WHERE tenant_id = $1 AND signature = $2`, [tenantId, signature]);
    return rows[0]?.object_key ?? null;
}
export async function listHarvestedComponentMetas(tenantId) {
    const { rows } = await getPool().query(`SELECT id, type, signature, tag, classes, source_design_id
       FROM harvested_components WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]);
    return rows.map((r) => ({
        id: r.id, type: r.type, signature: r.signature, tag: r.tag,
        classes: r.classes ?? [], sourceDesignId: r.source_design_id,
    }));
}
//# sourceMappingURL=harvest.js.map