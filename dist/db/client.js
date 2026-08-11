/**
 * PostgreSQL client — thin wrapper around the `pg` Pool.
 *
 * The Pool is created lazily on first use and shared across the process.
 * Connection string comes from DATABASE_URL environment variable.
 */
import { Pool } from "pg";
import { currentTenant } from "../tenancy/context.js";
// ─── Pool singleton ───────────────────────────────────────────────────────────
let _pool = null;
export function getPool() {
    if (!_pool) {
        const connectionString = process.env["DATABASE_URL"];
        if (!connectionString) {
            throw new Error("DATABASE_URL environment variable is not set");
        }
        _pool = new Pool({ connectionString });
    }
    return _pool;
}
export async function closePool() {
    if (_pool) {
        await _pool.end();
        _pool = null;
    }
}
// ─── Designs ──────────────────────────────────────────────────────────────────
/**
 * Every designs column EXCEPT the large JSONB/blob fields (ds, assets). Record/list reads use this
 * projection so `SELECT *` doesn't drag the resolved DesignSystem off the wire only to discard it. The
 * HTML bytes no longer live in Postgres at all — they're in object storage under `object_key` (read via
 * core/persistence/design-blob), so there's nothing HTML-shaped to exclude here.
 */
const DESIGN_COLUMNS = "id, prompt, filepath, variation, style_preset, board_id, archetype_id, created_at";
/** Cap on list-shaped design queries (both branches). Env-overridable. */
const DESIGN_LIST_LIMIT = Math.max(1, Number(process.env["ASA_DESIGN_LIST_LIMIT"] ?? 100));
export async function saveDesign(params) {
    const pool = getPool();
    const { rows } = await pool.query(`INSERT INTO designs (id, tenant_id, prompt, filepath, variation, style_preset, board_id, archetype_id, assets, ds, object_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING ${DESIGN_COLUMNS}`, [
        params.id,
        currentTenant(),
        params.prompt,
        params.filepath,
        params.variation ? JSON.stringify(params.variation) : null,
        params.stylePreset ? JSON.stringify(params.stylePreset) : null,
        params.boardId ?? null,
        params.archetypeId ?? null,
        params.assets && params.assets.length > 0 ? JSON.stringify(params.assets) : null,
        params.ds ? JSON.stringify(params.ds) : null,
        params.objectKey ?? null,
    ]);
    const row = rows[0];
    return {
        id: row.id,
        prompt: row.prompt,
        filepath: row.filepath,
        variation: row.variation,
        stylePreset: row.style_preset,
        boardId: row.board_id,
        archetypeId: row.archetype_id,
        createdAt: row.created_at,
    };
}
// ── designs: capability READS (by-UUID, NOT tenant-scoped) ──────────────────────
// The design's single-row reads (object_key, ds, assets, the row itself) stay by-UUID because the PUBLIC
// /design-file route resolves HTML through them with no tenant context — the unguessable id IS the
// capability, and the stored object_key already carries the owning tenant's key prefix, so the bytes are
// isolated regardless. Tenant isolation for `designs` is enforced on the ENUMERATION query (listDesigns)
// and the MUTATIONS (delete / object_key / ds / board reassignment), which are all authed-only.
/** The object-storage key for a design's HTML bytes (scale-out) — null only for rows the backfill
 *  hasn't reached yet (reads then fall back to the on-disk `filepath`). */
export async function getDesignObjectKey(id) {
    const pool = getPool();
    const { rows } = await pool.query(`SELECT object_key FROM designs WHERE id = $1`, [id]);
    return rows[0]?.object_key ?? null;
}
/** Record the object-storage key for a design's HTML (the overwrite paths set this after re-uploading).
 *  Tenant-scoped: a cross-tenant overwrite (guessed id) matches 0 rows and leaves the victim untouched. */
export async function setDesignObjectKey(id, objectKey) {
    const pool = getPool();
    await pool.query(`UPDATE designs SET object_key = $1 WHERE id = $2 AND tenant_id = $3`, [
        objectKey,
        id,
        currentTenant(),
    ]);
}
/** Read the stored resolved DesignSystem for a design — the authoritative identity record (the on-disk
 *  `.ds.json` sidecar is gone). Null only for legacy rows created before the `ds` column, where callers
 *  fall back to a canonical re-resolve. Typed unknown: the db layer doesn't depend on core types;
 *  callers shape-check before trusting it. Kept out of DESIGN_COLUMNS so list reads stay lean. */
export async function getDesignDs(id) {
    const pool = getPool();
    const { rows } = await pool.query(`SELECT ds FROM designs WHERE id = $1`, [id]);
    return rows[0]?.ds ?? null;
}
/** Overwrite a design's resolved DesignSystem — the mutate paths (style-drop token-merge, remix)
 *  persist the new identity here instead of the retired `.ds.json` sidecar. */
export async function updateDesignDs(id, ds) {
    const pool = getPool();
    await pool.query(`UPDATE designs SET ds = $1 WHERE id = $2 AND tenant_id = $3`, [
        JSON.stringify(ds),
        id,
        currentTenant(),
    ]);
}
/** Read the fan-out-generated asset specs stored with a vibe — null/[] when it has no bench assets.
 *  Kept out of DESIGN_COLUMNS (like html) so it's fetched only where needed: commitVibeToSystem. */
export async function getDesignAssets(id) {
    const pool = getPool();
    const { rows } = await pool.query(`SELECT assets FROM designs WHERE id = $1`, [id]);
    return rows[0]?.assets ?? null;
}
export async function getDesign(id) {
    const pool = getPool();
    const { rows } = await pool.query(`SELECT ${DESIGN_COLUMNS} FROM designs WHERE id = $1`, [id]);
    const row = rows[0];
    if (!row)
        return null;
    return {
        id: row.id,
        prompt: row.prompt,
        filepath: row.filepath,
        variation: row.variation,
        stylePreset: row.style_preset,
        boardId: row.board_id,
        archetypeId: row.archetype_id ?? null,
        createdAt: row.created_at,
    };
}
/** Authenticated single-row read. Unlike the public capability reader above, this proves ownership. */
export async function getOwnedDesign(id) {
    const pool = getPool();
    const { rows } = await pool.query(`SELECT ${DESIGN_COLUMNS} FROM designs WHERE id = $1 AND tenant_id = $2`, [id, currentTenant()]);
    const row = rows[0];
    if (!row)
        return null;
    return {
        id: row.id,
        prompt: row.prompt,
        filepath: row.filepath,
        variation: row.variation,
        stylePreset: row.style_preset,
        boardId: row.board_id,
        archetypeId: row.archetype_id ?? null,
        createdAt: row.created_at,
    };
}
/** Enumeration — HARD tenant-scoped (the real isolation boundary: a tenant must never see another's
 *  designs in the feed). Optionally further filtered to one board. */
export async function listDesigns(boardId) {
    const pool = getPool();
    const tenant = currentTenant();
    const query = boardId
        ? `SELECT ${DESIGN_COLUMNS} FROM designs WHERE tenant_id = $1 AND board_id = $2 ORDER BY created_at DESC LIMIT $3`
        : `SELECT ${DESIGN_COLUMNS} FROM designs WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2`;
    const args = boardId ? [tenant, boardId, DESIGN_LIST_LIMIT] : [tenant, DESIGN_LIST_LIMIT];
    const { rows } = await pool.query(query, args);
    return rows.map((row) => ({
        id: row.id,
        prompt: row.prompt,
        filepath: row.filepath,
        variation: row.variation,
        stylePreset: row.style_preset,
        boardId: row.board_id,
        archetypeId: row.archetype_id ?? null,
        createdAt: row.created_at,
    }));
}
// ─── Boards ───────────────────────────────────────────────────────────────────
// Boards are a fully-authed subtree (no public route) → scope both writes and reads by tenant.
export async function createBoard(name) {
    const pool = getPool();
    const { rows } = await pool.query(`INSERT INTO boards (name, tenant_id) VALUES ($1, $2) RETURNING id, name, created_at`, [name, currentTenant()]);
    const row = rows[0];
    return { id: row.id, name: row.name, createdAt: row.created_at };
}
export async function listBoards() {
    const pool = getPool();
    const { rows } = await pool.query(`SELECT id, name, created_at FROM boards WHERE tenant_id = $1 ORDER BY created_at DESC`, [
        currentTenant(),
    ]);
    return rows.map((r) => ({
        id: r.id,
        name: r.name,
        createdAt: r.created_at,
    }));
}
// ─── Style Presets ────────────────────────────────────────────────────────────
export async function saveStylePreset(params) {
    const pool = getPool();
    const { rows } = await pool.query(
    // Uniqueness is now PER TENANT (style_presets_tenant_name_idx) — the conflict target moves with it,
    // so two tenants can each own a preset named the same without clobbering each other.
    `INSERT INTO style_presets (tenant_id, name, preset, source_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (tenant_id, name) DO UPDATE SET preset = EXCLUDED.preset
     RETURNING id, name, preset, source_id, created_at`, [currentTenant(), params.name, JSON.stringify(params.preset), params.sourceId ?? null]);
    const row = rows[0];
    return {
        id: row.id,
        name: row.name,
        preset: row.preset,
        sourceId: row.source_id,
        createdAt: row.created_at,
    };
}
export async function getStylePreset(id) {
    const pool = getPool();
    const { rows } = await pool.query(`SELECT * FROM style_presets WHERE id = $1 AND tenant_id = $2`, [id, currentTenant()]);
    const row = rows[0];
    if (!row)
        return null;
    return {
        id: row.id,
        name: row.name,
        preset: row.preset,
        sourceId: row.source_id,
        createdAt: row.created_at,
    };
}
export async function listStylePresets() {
    const pool = getPool();
    const { rows } = await pool.query(`SELECT * FROM style_presets WHERE tenant_id = $1 ORDER BY created_at DESC`, [
        currentTenant(),
    ]);
    return rows.map((r) => ({
        id: r.id,
        name: r.name,
        preset: r.preset,
        sourceId: r.source_id,
        createdAt: r.created_at,
    }));
}
/** Delete a design row (FKs referencing it are ON DELETE SET NULL). Returns its filepath for
 *  best-effort file cleanup, or null when no such design exists FOR THIS TENANT (tenant-scoped so a
 *  guessed id can't delete another tenant's design — the route then 404s exactly as for a missing row). */
export async function deleteDesign(id) {
    const pool = getPool();
    const { rows } = await pool.query(`DELETE FROM designs WHERE id = $1 AND tenant_id = $2 RETURNING filepath`, [id, currentTenant()]);
    return rows[0]?.filepath ?? null;
}
//# sourceMappingURL=client.js.map