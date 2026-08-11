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
import type { DesignSystem } from "../design-system/types.js";
import type { AssetRecord, WorkbenchPage, WorkbenchSystem } from "./types.js";
import type { AssetUpsert, NewPage, SystemSummary, WorkbenchStore } from "./store.js";
export interface CommitParams {
    vibeId: string | null;
    prompt: string;
    archetypeId: string;
    /** The resolved identity (deterministic from the archetype). */
    ds: DesignSystem;
    /** Page 0 content — the vibe's HTML, the starting point of the workbench. */
    seedHtml: string;
    /** Title for page 0. Defaults to "Home". */
    seedTitle?: string;
}
export declare class WorkbenchSessionManager {
    private readonly store;
    private readonly cache;
    constructor(store: WorkbenchStore);
    /** Cache key is tenant-qualified: the cache sits in FRONT of the tenant-scoped store, so keying by
     *  systemId alone would let one tenant read another's system on a cache hit (bypassing loadSystem's
     *  scope). Prefixing the ambient tenant keeps each tenant's view isolated. */
    private cacheKey;
    /** Get a system, rehydrating from the store on a cache miss. Null if unknown FOR THIS TENANT. */
    get(systemId: string): Promise<WorkbenchSystem | null>;
    /** List committed-system summaries (most recent first) — for Style-Dropper source pickers. */
    list(limit?: number): Promise<SystemSummary[]>;
    /** Commit an identity: persist the system + seed page 0, cache it, return it. */
    commit(params: CommitParams): Promise<WorkbenchSystem>;
    /** Append a page to a system (Phase 3 multi-page). Throws if the system is unknown. */
    addPage(systemId: string, page: NewPage): Promise<WorkbenchPage>;
    /** Overwrite a page's HTML (re-theme propagation); keeps the cache in sync. */
    updatePage(systemId: string, pageId: string, html: string): Promise<void>;
    /** Record the OpenPencil node id a page was opened as on the canvas; keeps the cache in sync. */
    setPageDocRef(systemId: string, pageId: string, docRef: string): Promise<void>;
    /** Replace the stored DesignSystem (e.g. after a bench asset source lands in ds.assets). */
    updateDs(systemId: string, ds: DesignSystem): Promise<void>;
    /** Insert-or-update a bench asset (slot is unique per system); keeps the cache in sync. */
    markAsset(systemId: string, asset: AssetUpsert): Promise<AssetRecord>;
    /** Drop a system from the cache (tests / explicit eviction). Evicts the CURRENT tenant's entry. */
    evict(systemId: string): void;
    private requireSystem;
}
//# sourceMappingURL=session.d.ts.map