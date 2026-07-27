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

export class WorkbenchSessionManager {
  private readonly cache = new Map<string, WorkbenchSystem>();

  constructor(private readonly store: WorkbenchStore) {}

  /** Cache key is tenant-qualified: the cache sits in FRONT of the tenant-scoped store, so keying by
   *  systemId alone would let one tenant read another's system on a cache hit (bypassing loadSystem's
   *  scope). Prefixing the ambient tenant keeps each tenant's view isolated. */
  private cacheKey(systemId: string): string {
    return `${currentTenant()}::${systemId}`;
  }

  /** Get a system, rehydrating from the store on a cache miss. Null if unknown FOR THIS TENANT. */
  async get(systemId: string): Promise<WorkbenchSystem | null> {
    const cached = this.cache.get(this.cacheKey(systemId));
    if (cached) return cached;
    const loaded = await this.store.loadSystem(systemId);
    if (loaded) this.cache.set(this.cacheKey(systemId), loaded);
    return loaded;
  }

  /** List committed-system summaries (most recent first) — for Style-Dropper source pickers. */
  async list(limit?: number): Promise<SystemSummary[]> {
    return this.store.listSystems(limit);
  }

  /** Commit an identity: persist the system + seed page 0, cache it, return it. */
  async commit(params: CommitParams): Promise<WorkbenchSystem> {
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
  async addPage(systemId: string, page: NewPage): Promise<WorkbenchPage> {
    const system = await this.requireSystem(systemId);
    const saved = await this.store.addPage(systemId, page);
    system.pages.push(saved);
    system.pages.sort((a, b) => a.idx - b.idx);
    return saved;
  }

  /** Overwrite a page's HTML (re-theme propagation); keeps the cache in sync. */
  async updatePage(systemId: string, pageId: string, html: string): Promise<void> {
    const system = await this.requireSystem(systemId);
    const page = system.pages.find((p) => p.id === pageId);
    if (!page) throw new Error(`page ${pageId} not found in system ${systemId}`);
    await this.store.updatePageHtml(systemId, pageId, html);
    page.html = html;
  }

  /** Record the OpenPencil node id a page was opened as on the canvas; keeps the cache in sync. */
  async setPageDocRef(systemId: string, pageId: string, docRef: string): Promise<void> {
    const system = await this.requireSystem(systemId);
    const page = system.pages.find((p) => p.id === pageId);
    if (!page) throw new Error(`page ${pageId} not found in system ${systemId}`);
    await this.store.setPageDocRef(systemId, pageId, docRef);
    page.docRef = docRef;
  }

  /** Replace the stored DesignSystem (e.g. after a bench asset source lands in ds.assets). */
  async updateDs(systemId: string, ds: DesignSystem): Promise<void> {
    const system = await this.requireSystem(systemId);
    await this.store.saveDs(systemId, ds);
    system.ds = ds;
  }

  /** Insert-or-update a bench asset (slot is unique per system); keeps the cache in sync. */
  async markAsset(systemId: string, asset: AssetUpsert): Promise<AssetRecord> {
    const system = await this.requireSystem(systemId);
    const saved = await this.store.upsertAsset(systemId, asset);
    const idx = system.assets.findIndex((a) => a.slot === saved.slot);
    if (idx >= 0) system.assets[idx] = saved;
    else system.assets.push(saved);
    return saved;
  }

  /** Drop a system from the cache (tests / explicit eviction). Evicts the CURRENT tenant's entry. */
  evict(systemId: string): void {
    this.cache.delete(this.cacheKey(systemId));
  }

  private async requireSystem(systemId: string): Promise<WorkbenchSystem> {
    const system = await this.get(systemId);
    if (!system) throw new Error(`workbench system ${systemId} not found`);
    return system;
  }
}
