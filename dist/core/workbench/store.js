/**
 * WorkbenchStore — the persistence seam for the workbench.
 *
 * The session manager (session.ts) is a cache OVER this interface; it never
 * touches SQL. That keeps the "survives restart" rehydration logic unit-testable
 * against an in-memory fake (session.test.ts) while production runs the pg impl
 * below. A future store could front a different DB or a remote service with no
 * change to the manager.
 */
import { getPool } from "../../db/client.js";
import { currentTenant } from "../../tenancy/context.js";
const toPage = (r) => ({
    id: r.id,
    systemId: r.system_id,
    idx: r.idx,
    title: r.title,
    html: r.html,
    docRef: r.doc_ref,
    activeV7RunId: r.active_v7_run_id ?? null,
    createdAt: r.created_at,
});
const toAsset = (r) => ({
    id: r.id,
    systemId: r.system_id,
    slot: r.slot,
    tool: r.tool,
    status: r.status,
    source: r.source,
    renderedPath: r.rendered_path,
    tokensConsumed: r.tokens_consumed,
    error: r.error,
    updatedAt: r.updated_at,
});
/**
 * Capability read of a page's raw HTML by its (systemId, pageId) UUID pair — NOT tenant-scoped, mirroring
 * the design-HTML capability reads. Used only by the untrusted-HTML serving route (GET …/pages/:id/file),
 * which is public + iframe-loaded + served from the designs origin, so it has no tenant context. The
 * unguessable id pair is the capability; the bytes are sandboxed on the designs origin regardless.
 */
export async function loadWorkbenchPageHtml(systemId, pageId) {
    const { rows } = await getPool().query(`SELECT html FROM workbench_pages WHERE system_id = $1 AND id = $2`, [systemId, pageId]);
    return rows[0]?.html ?? null;
}
export function createDbWorkbenchStore() {
    // The workbench is a fully-authed subtree (no public route reaches these tables), so every query is
    // tenant-scoped — writes stamp currentTenant(), reads/updates filter by it. A system, its pages, and
    // its assets all carry the same owning tenant (stamped at create).
    return {
        async createSystem(s) {
            const pool = getPool();
            const { rows } = await pool.query(`INSERT INTO design_systems (id, tenant_id, vibe_id, prompt, archetype_id, ds)
         VALUES (COALESCE($1, gen_random_uuid()), $2, $3, $4, $5, $6)
         RETURNING id, vibe_id, prompt, archetype_id, ds, created_at`, [s.id ?? null, currentTenant(), s.vibeId, s.prompt, s.archetypeId, JSON.stringify(s.ds)]);
            const row = rows[0];
            return {
                id: row.id,
                vibeId: row.vibe_id,
                prompt: row.prompt,
                archetypeId: row.archetype_id,
                ds: row.ds,
                pages: [],
                assets: [],
                createdAt: row.created_at,
            };
        },
        async loadSystem(id) {
            const pool = getPool();
            // Scope the PARENT by tenant; a wrong-tenant id returns null → the route 404s and never reads the
            // children (which are keyed by the now-verified system_id).
            const sys = await pool.query(`SELECT id, vibe_id, prompt, archetype_id, ds, created_at FROM design_systems WHERE id = $1 AND tenant_id = $2`, [id, currentTenant()]);
            const row = sys.rows[0];
            if (!row)
                return null;
            // Children are filtered by tenant too (not just system_id): defense-in-depth against a row that
            // was inserted with a foreign system_id — it can never surface in another tenant's system view.
            const tenant = currentTenant();
            const [pages, assets] = await Promise.all([
                pool.query(`SELECT * FROM workbench_pages WHERE system_id = $1 AND tenant_id = $2 ORDER BY idx ASC`, [id, tenant]),
                pool.query(`SELECT * FROM asset_manifest WHERE system_id = $1 AND tenant_id = $2 ORDER BY slot ASC`, [id, tenant]),
            ]);
            return {
                id: row.id,
                vibeId: row.vibe_id,
                prompt: row.prompt,
                archetypeId: row.archetype_id,
                ds: row.ds,
                pages: pages.rows.map(toPage),
                assets: assets.rows.map(toAsset),
                createdAt: row.created_at,
            };
        },
        async listSystems(limit = 100) {
            const pool = getPool();
            const { rows } = await pool.query(`SELECT id, prompt, archetype_id, created_at FROM design_systems WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2`, [currentTenant(), limit]);
            return rows.map((r) => ({ id: r.id, prompt: r.prompt, archetypeId: r.archetype_id, createdAt: r.created_at }));
        },
        async saveDs(systemId, ds) {
            const pool = getPool();
            await pool.query(`UPDATE design_systems SET ds = $1, updated_at = now() WHERE id = $2 AND tenant_id = $3`, [JSON.stringify(ds), systemId, currentTenant()]);
        },
        async addPage(systemId, page) {
            const pool = getPool();
            const { rows } = await pool.query(`INSERT INTO workbench_pages (system_id, tenant_id, idx, title, html, doc_ref)
         SELECT id, $2, $3, $4, $5, $6 FROM design_systems
         WHERE id = $1 AND tenant_id = $2
         RETURNING *`, [systemId, currentTenant(), page.idx, page.title ?? null, page.html, page.docRef ?? null]);
            if (!rows[0])
                throw new Error(`system ${systemId} not found`);
            return toPage(rows[0]);
        },
        async updatePageHtml(systemId, pageId, html) {
            const pool = getPool();
            await pool.query(`UPDATE workbench_pages SET html = $1 WHERE id = $2 AND system_id = $3 AND tenant_id = $4`, [
                html,
                pageId,
                systemId,
                currentTenant(),
            ]);
        },
        async setPageDocRef(systemId, pageId, docRef) {
            const pool = getPool();
            await pool.query(`UPDATE workbench_pages SET doc_ref = $1 WHERE id = $2 AND system_id = $3 AND tenant_id = $4`, [
                docRef,
                pageId,
                systemId,
                currentTenant(),
            ]);
        },
        async upsertAsset(systemId, asset) {
            const pool = getPool();
            const { rows } = await pool.query(`INSERT INTO asset_manifest (system_id, tenant_id, slot, tool, status, source, rendered_path, tokens_consumed, error)
         SELECT id, $2, $3, $4, $5, $6, $7, $8, $9 FROM design_systems
         WHERE id = $1 AND tenant_id = $2
         ON CONFLICT (system_id, slot) DO UPDATE SET
           tool = EXCLUDED.tool,
           status = EXCLUDED.status,
           source = EXCLUDED.source,
           rendered_path = EXCLUDED.rendered_path,
           tokens_consumed = EXCLUDED.tokens_consumed,
           error = EXCLUDED.error,
           updated_at = now()
         RETURNING *`, [
                systemId,
                currentTenant(),
                asset.slot,
                asset.tool,
                asset.status,
                asset.source ?? null,
                asset.renderedPath ?? null,
                asset.tokensConsumed ? JSON.stringify(asset.tokensConsumed) : null,
                asset.error ?? null,
            ]);
            if (!rows[0])
                throw new Error(`system ${systemId} not found`);
            return toAsset(rows[0]);
        },
    };
}
//# sourceMappingURL=store.js.map