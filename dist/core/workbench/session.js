/**
 * WorkbenchSessionManager — an in-memory cache over a WorkbenchStore.
 *
 * The workbench is server-authoritative: the DB is the source of truth, and the
 * manager is a write-through cache in front of it. A cache miss rehydrates the
 * full system from the store, so a click-in survives a server restart (the
 * Phase 2 acceptance test). Every mutation writes to the store first, then
 * updates the cached aggregate so the in-memory view stays consistent for the
 * background asset jobs and the read endpoints.
 *
 * Single-process / single-user for v5: ops apply immediately. Turn-locking and an
 * oracle gate (cf. PCBPnR's attributed op-log — an agent must never self-accept)
 * slot in later behind the workbench_ops table without touching this surface.
 */
import { currentTenant } from "../../tenancy/context.js";
export class WorkbenchSessionManager {
    store;
    cache = new Map();
    constructor(store) {
        this.store = store;
    }
    /** Cache key is tenant-qualified: the cache sits in FRONT of the tenant-scoped store, so keying by
     *  systemId alone would let one tenant read another's system on a cache hit (bypassing loadSystem's
     *  scope). Prefixing the ambient tenant keeps each tenant's view isolated. */
    cacheKey(systemId) {
        return `${currentTenant()}::${systemId}`;
    }
    /** Get a system, rehydrating from the store on a cache miss. Null if unknown FOR THIS TENANT. */
    async get(systemId) {
        const cached = this.cache.get(this.cacheKey(systemId));
        if (cached)
            return cached;
        const loaded = await this.store.loadSystem(systemId);
        if (loaded)
            this.cache.set(this.cacheKey(systemId), loaded);
        return loaded;
    }
    /** List committed-system summaries (most recent first) — for Style-Dropper source pickers. */
    async list(limit) {
        return this.store.listSystems(limit);
    }
    /** Commit an identity: persist the system + seed page 0, cache it, return it. */
    async commit(params) {
        const system = await this.store.createSystem({
            vibeId: params.vibeId,
            prompt: params.prompt,
            archetypeId: params.archetypeId,
            ds: params.ds,
        });
        const page = await this.store.addPage(system.id, {
            idx: 0,
            title: params.seedTitle ?? "Home",
            html: params.seedHtml,
        });
        system.pages.push(page);
        this.cache.set(this.cacheKey(system.id), system);
        return system;
    }
    /** Append a page to a system (Phase 3 multi-page). Throws if the system is unknown. */
    async addPage(systemId, page) {
        const system = await this.requireSystem(systemId);
        const saved = await this.store.addPage(systemId, page);
        system.pages.push(saved);
        system.pages.sort((a, b) => a.idx - b.idx);
        return saved;
    }
    /** Overwrite a page's HTML (re-theme propagation); keeps the cache in sync. */
    async updatePage(systemId, pageId, html) {
        const system = await this.requireSystem(systemId);
        const page = system.pages.find((p) => p.id === pageId);
        if (!page)
            throw new Error(`page ${pageId} not found in system ${systemId}`);
        await this.store.updatePageHtml(systemId, pageId, html);
        page.html = html;
    }
    /** Record the OpenPencil node id a page was opened as on the canvas; keeps the cache in sync. */
    async setPageDocRef(systemId, pageId, docRef) {
        const system = await this.requireSystem(systemId);
        const page = system.pages.find((p) => p.id === pageId);
        if (!page)
            throw new Error(`page ${pageId} not found in system ${systemId}`);
        await this.store.setPageDocRef(systemId, pageId, docRef);
        page.docRef = docRef;
    }
    /** Replace the stored DesignSystem (e.g. after a bench asset source lands in ds.assets). */
    async updateDs(systemId, ds) {
        const system = await this.requireSystem(systemId);
        await this.store.saveDs(systemId, ds);
        system.ds = ds;
    }
    /** Insert-or-update a bench asset (slot is unique per system); keeps the cache in sync. */
    async markAsset(systemId, asset) {
        const system = await this.requireSystem(systemId);
        const saved = await this.store.upsertAsset(systemId, asset);
        const idx = system.assets.findIndex((a) => a.slot === saved.slot);
        if (idx >= 0)
            system.assets[idx] = saved;
        else
            system.assets.push(saved);
        return saved;
    }
    /** Drop a system from the cache (tests / explicit eviction). Evicts the CURRENT tenant's entry. */
    evict(systemId) {
        this.cache.delete(this.cacheKey(systemId));
    }
    async requireSystem(systemId) {
        const system = await this.get(systemId);
        if (!system)
            throw new Error(`workbench system ${systemId} not found`);
        return system;
    }
}
//# sourceMappingURL=session.js.map