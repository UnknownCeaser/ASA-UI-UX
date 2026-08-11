/**
 * createMemoryWorkbenchStore — an in-memory WorkbenchStore.
 *
 * Stores normalized "rows" (a system row + separate page/asset arrays) and
 * reassembles them in loadSystem, exactly like the pg impl — and deep-clones on
 * every read/write so nothing shares references with the caller (a JSON round-trip,
 * like a real DB). That makes it a faithful stand-in for the session manager's
 * "survives restart" rehydration test, and a usable DB-less store for local dev.
 */

import type { DesignSystem } from "../design-system/types.js";
import type { AssetRecord, WorkbenchPage, WorkbenchSystem } from "./types.js";
import type { AssetUpsert, NewPage, NewSystem, SystemSummary, WorkbenchStore } from "./store.js";

interface SystemRow {
  id: string;
  vibeId: string | null;
  prompt: string;
  archetypeId: string;
  ds: DesignSystem;
  createdAt: Date;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function createMemoryWorkbenchStore(): WorkbenchStore {
  const systems = new Map<string, SystemRow>();
  const pages = new Map<string, WorkbenchPage[]>();
  const assets = new Map<string, AssetRecord[]>();
  let counter = 0;
  const id = (prefix: string): string => `${prefix}-${++counter}`;

  return {
    async createSystem(s: NewSystem): Promise<WorkbenchSystem> {
      const sysId = s.id ?? id("sys");
      const row: SystemRow = {
        id: sysId,
        vibeId: s.vibeId,
        prompt: s.prompt,
        archetypeId: s.archetypeId,
        ds: clone(s.ds),
        createdAt: new Date(),
      };
      systems.set(sysId, row);
      pages.set(sysId, []);
      assets.set(sysId, []);
      return { ...clone(row), createdAt: row.createdAt, pages: [], assets: [] };
    },

    async loadSystem(sysId: string): Promise<WorkbenchSystem | null> {
      const row = systems.get(sysId);
      if (!row) return null;
      return {
        ...clone(row),
        createdAt: row.createdAt,
        pages: (pages.get(sysId) ?? []).map((p) => ({ ...clone(p), createdAt: p.createdAt })),
        assets: (assets.get(sysId) ?? []).map((a) => ({ ...clone(a), updatedAt: a.updatedAt })),
      };
    },

    async listSystems(limit = 100): Promise<SystemSummary[]> {
      return [...systems.values()]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit)
        .map((r) => ({ id: r.id, prompt: r.prompt, archetypeId: r.archetypeId, createdAt: r.createdAt }));
    },

    async saveDs(sysId: string, ds: DesignSystem): Promise<void> {
      const row = systems.get(sysId);
      if (!row) throw new Error(`system ${sysId} not found`);
      row.ds = clone(ds);
    },

    async addPage(sysId: string, page: NewPage): Promise<WorkbenchPage> {
      const list = pages.get(sysId);
      if (!list) throw new Error(`system ${sysId} not found`);
      const saved: WorkbenchPage = {
        id: id("page"),
        systemId: sysId,
        idx: page.idx,
        title: page.title ?? null,
        html: page.html,
      docRef: page.docRef ?? null,
      activeV7RunId: null,
      createdAt: new Date(),
      };
      list.push(saved);
      return { ...clone(saved), createdAt: saved.createdAt };
    },

    async updatePageHtml(sysId: string, pageId: string, html: string): Promise<void> {
      const page = (pages.get(sysId) ?? []).find((p) => p.id === pageId);
      if (!page) throw new Error(`page ${pageId} not found in system ${sysId}`);
      page.html = html;
    },

    async setPageDocRef(sysId: string, pageId: string, docRef: string): Promise<void> {
      const page = (pages.get(sysId) ?? []).find((p) => p.id === pageId);
      if (!page) throw new Error(`page ${pageId} not found in system ${sysId}`);
      page.docRef = docRef;
    },

    async upsertAsset(sysId: string, asset: AssetUpsert): Promise<AssetRecord> {
      const list = assets.get(sysId);
      if (!list) throw new Error(`system ${sysId} not found`);
      const existing = list.find((a) => a.slot === asset.slot);
      const saved: AssetRecord = {
        id: existing?.id ?? id("asset"),
        systemId: sysId,
        slot: asset.slot,
        tool: asset.tool,
        status: asset.status,
        source: asset.source ?? null,
        renderedPath: asset.renderedPath ?? null,
        // Clone the array so the stored row can't be mutated through the caller's reference —
        // mirrors the pg store's serialize-on-write (else this test double would diverge).
        tokensConsumed: asset.tokensConsumed != null ? [...asset.tokensConsumed] : null,
        error: asset.error ?? null,
        updatedAt: new Date(),
      };
      if (existing) list[list.indexOf(existing)] = saved;
      else list.push(saved);
      return { ...clone(saved), updatedAt: saved.updatedAt };
    },
  };
}
