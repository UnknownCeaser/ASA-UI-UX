/**
 * In-memory drop-in replacement for src/db/client.ts.
 *
 * Used only in the Cloudflare Containers deploy image: the postgres alpine
 * package consistently failed to upload to Cloudflare's registry on a
 * specific compressed blob (~50MB), so the deploy Dockerfile substitutes
 * this file at build time to drop the database entirely.
 *
 * Data resets every container restart (sleep_after = 15m). That matches
 * the demo-grade intent of this first deploy; the postgres path is still
 * the default for local development via asa/.env DATABASE_URL.
 *
 * Public surface is byte-identical to the pg-backed module so the rest
 * of the server can import unchanged.
 */

import { randomUUID } from "node:crypto";
import type {
  BoardRecord,
  DesignRecord,
  StylePreset,
  StylePresetRecord,
  VariationVector,
} from "../types.js";

interface FakePool {
  query: (sql: string, args?: unknown[]) => Promise<{ rows: unknown[] }>;
  end: () => Promise<void>;
}

const designs = new Map<string, DesignRecord>();
const boards = new Map<string, BoardRecord>();
const stylePresets = new Map<string, StylePresetRecord>();
const stylePresetsByName = new Map<string, string>();

const fakePool: FakePool = {
  // The few `getPool().query(...)` callers in the codebase only go through
  // the typed helpers below — this is just for surface compatibility.
  query: async () => ({ rows: [] }),
  end: async () => {},
};

export function getPool(): FakePool {
  return fakePool;
}

export async function closePool(): Promise<void> {
  designs.clear();
  boards.clear();
  stylePresets.clear();
  stylePresetsByName.clear();
}

// ─── Designs ──────────────────────────────────────────────────────────────────

export async function saveDesign(params: {
  id: string;
  prompt: string;
  filepath: string;
  variation?: VariationVector;
  stylePreset?: StylePreset;
  boardId?: string;
}): Promise<DesignRecord> {
  const record: DesignRecord = {
    id: params.id,
    prompt: params.prompt,
    filepath: params.filepath,
    variation: params.variation ?? null,
    stylePreset: params.stylePreset ?? null,
    boardId: params.boardId ?? null,
    createdAt: new Date(),
  };
  designs.set(params.id, record);
  return record;
}

export async function getDesign(id: string): Promise<DesignRecord | null> {
  return designs.get(id) ?? null;
}

export async function listDesigns(boardId?: string): Promise<DesignRecord[]> {
  const all = Array.from(designs.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );
  if (boardId) return all.filter((d) => d.boardId === boardId);
  return all.slice(0, 50);
}

// ─── Boards ───────────────────────────────────────────────────────────────────

export async function createBoard(name: string): Promise<BoardRecord> {
  const record: BoardRecord = {
    id: randomUUID(),
    name,
    createdAt: new Date(),
  };
  boards.set(record.id, record);
  return record;
}

export async function listBoards(): Promise<BoardRecord[]> {
  return Array.from(boards.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );
}

// ─── Style Presets ────────────────────────────────────────────────────────────

export async function saveStylePreset(params: {
  name: string;
  preset: StylePreset;
  sourceId?: string;
}): Promise<StylePresetRecord> {
  // Upsert by name — mirrors the SQL `ON CONFLICT (name) DO UPDATE`.
  const existingId = stylePresetsByName.get(params.name);
  const id = existingId ?? randomUUID();
  const record: StylePresetRecord = {
    id,
    name: params.name,
    preset: params.preset,
    sourceId: params.sourceId ?? null,
    createdAt: stylePresets.get(id)?.createdAt ?? new Date(),
  };
  stylePresets.set(id, record);
  stylePresetsByName.set(params.name, id);
  return record;
}

export async function getStylePreset(id: string): Promise<StylePresetRecord | null> {
  return stylePresets.get(id) ?? null;
}

export async function listStylePresets(): Promise<StylePresetRecord[]> {
  return Array.from(stylePresets.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );
}
