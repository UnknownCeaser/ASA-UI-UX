/**
 * Harvest store — durable persistence for harvested templates + the component library.
 *
 * Scale-out: the JSON BYTES live in object storage (R2 in prod, local-fs in dev) under tenant-prefixed
 * keys; a Postgres index (`src/db/harvest.ts`) makes the libraries listable, dedup-able, and
 * tenant-scoped — closing the old "disk-only, no DB table, lost on restart" gap. LIST reads hit only
 * Postgres (metadata); a single-item read fetches the full IR from object storage.
 */
import { getObjectStore } from "../../storage/index.js";
import * as objectKeys from "../../storage/keys.js";
import { currentTenant } from "../../tenancy/context.js";
import * as db from "../../db/harvest.js";
import { evaluateHarvestPromotion } from "./promotion.js";
const JSON_CT = "application/json";
// ── harvested templates ─────────────────────────────────────────────────────────
export async function saveHarvest(t, tenantId = currentTenant(), promotionOptions = {}) {
    const stored = {
        ...structuredClone(t),
        promotion: evaluateHarvestPromotion(t, promotionOptions),
    };
    const key = objectKeys.harvestedTemplate(tenantId, stored.id);
    await getObjectStore().put(key, JSON.stringify(stored), { contentType: JSON_CT });
    await db.insertHarvestedTemplate({
        id: stored.id,
        tenantId,
        ...(stored.sourceDesignId ? { sourceDesignId: stored.sourceDesignId } : {}),
        ...(stored.archetypeId ? { archetypeId: stored.archetypeId } : {}),
        ...(stored.stance ? { stance: stored.stance } : {}),
        fingerprint: stored.fingerprint,
        promotion: stored.promotion,
        objectKey: key,
    });
    return key;
}
export async function getHarvest(id, tenantId = currentTenant()) {
    const key = (await db.getHarvestedTemplateKey(tenantId, id)) ?? objectKeys.harvestedTemplate(tenantId, id);
    const s = await getObjectStore().getText(key).catch(() => null);
    if (s === null)
        return null;
    try {
        return JSON.parse(s);
    }
    catch {
        return null;
    }
}
/** Library list — metadata only (no IR bytes fetched). */
export async function listHarvests(tenantId = currentTenant()) {
    return db.listHarvestedTemplateMetas(tenantId);
}
// ── component library (dedup by (tenant, signature)) ─────────────────────────────
/** Save components, skipping any whose signature already exists for the tenant. Returns the count of
 *  NEW components added — bytes are written to object storage only for the genuinely-new ones. */
export async function saveComponents(comps, tenantId = currentTenant()) {
    let added = 0;
    for (const c of comps) {
        const key = objectKeys.component(tenantId, c.signature);
        const isNew = await db.insertHarvestedComponentIfNew({
            tenantId,
            signature: c.signature,
            id: c.id,
            type: c.type,
            tag: c.tag,
            ...(c.classes ? { classes: c.classes } : {}),
            ...(c.sourceDesignId ? { sourceDesignId: c.sourceDesignId } : {}),
            objectKey: key,
        });
        if (isNew) {
            await getObjectStore().put(key, JSON.stringify(c), { contentType: JSON_CT });
            added++;
        }
    }
    return added;
}
export async function getComponent(signature, tenantId = currentTenant()) {
    const key = (await db.getHarvestedComponentKey(tenantId, signature)) ?? objectKeys.component(tenantId, signature);
    const s = await getObjectStore().getText(key).catch(() => null);
    if (s === null)
        return null;
    try {
        return JSON.parse(s);
    }
    catch {
        return null;
    }
}
/** Library list — metadata only. */
export async function listComponents(tenantId = currentTenant()) {
    return db.listHarvestedComponentMetas(tenantId);
}
//# sourceMappingURL=store.js.map