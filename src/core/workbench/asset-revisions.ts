import { createHash } from "node:crypto";
import { getPool } from "../../db/client.js";
import { currentTenant } from "../../tenancy/context.js";
import type { V7AssetRenderedArtifact } from "./asset-artifacts.js";
import type { AssetMask } from "../v7/contracts.js";

export type V7AssetEditOperation =
  | { type: "setPalette"; palette: Record<string, string> }
  | { type: "setCrop"; crop: { x: number; y: number; width: number; height: number } }
  | { type: "setFocalPoint"; focalPoint: { x: number; y: number } }
  | { type: "setMask"; mask: AssetMask | null }
  | { type: "setGeometry"; geometry: Record<string, unknown> }
  | { type: "bindTokens"; tokens: string[] }
  | { type: "regenerateRegions"; regionIds: string[] }
  | { type: "replaceRegions"; replacements: Array<{ id: string; source: Record<string, unknown> }> }
  | { type: "replaceLayers"; replacements: Array<{ id: string; source: Record<string, unknown> }> };

export interface V7AssetSourceRevision {
  assetId: string;
  revision: number;
  systemId: string;
  schemaVersion: 1;
  parentRevision: number | null;
  source: Record<string, unknown>;
  sourceDigest: string;
  renderedDigest: string;
  /** Absent only on source revisions created before immutable rendered artifacts shipped. */
  renderedArtifact?: V7AssetRenderedArtifact;
  tokensConsumed: string[];
  provenance: Record<string, unknown>;
  createdAt: Date;
}

function digest(value: unknown): string { return `sha256:${createHash("sha256").update(JSON.stringify(value)).digest("hex")}`; }
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const ARTIFACT_MIME_TYPES = new Set(["image/svg+xml", "image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4", "video/webm"]);

export class AssetRevisionIntegrityError extends Error {
  readonly code = "ASA_ASSET_REVISION_INTEGRITY";
}

function verified(revision: V7AssetSourceRevision): V7AssetSourceRevision {
  if (revision.sourceDigest !== digest(revision.source)) throw new AssetRevisionIntegrityError(`Asset ${revision.assetId} revision ${revision.revision} has a corrupt source digest.`);
  if (!DIGEST.test(revision.renderedDigest)) throw new AssetRevisionIntegrityError(`Asset ${revision.assetId} revision ${revision.revision} has an invalid rendered digest.`);
  if (revision.renderedArtifact && (
    !revision.renderedArtifact.objectKey || revision.renderedArtifact.objectKey.startsWith("/") || revision.renderedArtifact.objectKey.includes("..") ||
    !ARTIFACT_MIME_TYPES.has(revision.renderedArtifact.mimeType) ||
    !Number.isInteger(revision.renderedArtifact.byteLength) || revision.renderedArtifact.byteLength < 1 || revision.renderedArtifact.byteLength > 2_000_000
  )) throw new AssetRevisionIntegrityError(`Asset ${revision.assetId} revision ${revision.revision} has an invalid rendered artifact reference.`);
  return revision;
}

function boundedObject(value: unknown, label: string): void {
  const encoded = JSON.stringify(value);
  if (encoded.length > 256_000) throw new AssetRevisionIntegrityError(`${label} exceeds the 256 KB source-operation limit.`);
  const visit = (current: unknown, depth: number): void => {
    if (depth > 16) throw new AssetRevisionIntegrityError(`${label} exceeds the maximum nesting depth.`);
    if (Array.isArray(current)) { if (current.length > 2_000) throw new AssetRevisionIntegrityError(`${label} has too many entries.`); current.forEach((item) => visit(item, depth + 1)); return; }
    if (!current || typeof current !== "object") {
      if (typeof current === "string" && (/<script\b|javascript:|https?:\/\//i.test(current) || current.length > 20_000)) throw new AssetRevisionIntegrityError(`${label} contains executable, remote, or oversized text.`);
      return;
    }
    const entries = Object.entries(current as Record<string, unknown>);
    if (entries.length > 500) throw new AssetRevisionIntegrityError(`${label} has too many fields.`);
    for (const [key, item] of entries) {
      if (/^(?:html|javascript|script|url|href|src|filesystemPath|path)$/i.test(key)) throw new AssetRevisionIntegrityError(`${label} contains forbidden field ${key}.`);
      visit(item, depth + 1);
    }
  };
  visit(value, 0);
}

export function validateAssetEditOperation(operation: V7AssetEditOperation): void {
  switch (operation.type) {
    case "setPalette": {
      const entries = Object.entries(operation.palette);
      if (entries.length < 1 || entries.length > 32 || entries.some(([key, value]) => !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key) || !/^#[a-fA-F0-9]{6}(?:[a-fA-F0-9]{2})?$/.test(value))) {
        throw new AssetRevisionIntegrityError("Palette edits require 1–32 named six/eight-digit hex colors.");
      }
      break;
    }
    case "setCrop": {
      const { x, y, width, height } = operation.crop;
      if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > 1 || y + height > 1) throw new AssetRevisionIntegrityError("Crop coordinates must describe a positive normalized rectangle inside 0–1.");
      break;
    }
    case "setFocalPoint":
      if (![operation.focalPoint.x, operation.focalPoint.y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) throw new AssetRevisionIntegrityError("Focal point coordinates must be normalized to 0–1.");
      break;
    case "setMask": {
      if (!operation.mask) break;
      const normalized = (value: number): boolean => Number.isFinite(value) && value >= 0 && value <= 1;
      const valid = operation.mask.kind === "inset"
        ? [operation.mask.top, operation.mask.right, operation.mask.bottom, operation.mask.left].every(normalized) && operation.mask.top + operation.mask.bottom < 1 && operation.mask.left + operation.mask.right < 1
        : operation.mask.kind === "ellipse"
          ? [operation.mask.cx, operation.mask.cy, operation.mask.rx, operation.mask.ry].every(normalized) && operation.mask.rx > 0 && operation.mask.ry > 0
          : operation.mask.kind === "polygon" && operation.mask.points.length >= 3 && operation.mask.points.length <= 12 && operation.mask.points.every((point) => normalized(point.x) && normalized(point.y));
      if (!valid) throw new AssetRevisionIntegrityError("Masks must use bounded normalized inset, ellipse, or 3–12 point polygon geometry.");
      break;
    }
    case "setGeometry": boundedObject(operation.geometry, "Geometry"); break;
    case "bindTokens":
      if (operation.tokens.length > 64 || operation.tokens.some((token) => !/^[A-Za-z][A-Za-z0-9_.-]{0,127}$/.test(token))) throw new AssetRevisionIntegrityError("Token bindings must contain at most 64 governed token paths.");
      break;
    case "regenerateRegions":
      if (operation.regionIds.length < 1 || operation.regionIds.length > 32 || operation.regionIds.some((id) => !/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(id))) throw new AssetRevisionIntegrityError("Selective regeneration requires 1–32 governed region ids.");
      break;
    case "replaceRegions":
    case "replaceLayers": {
      const ids = operation.replacements.map((replacement) => replacement.id);
      if (ids.length < 1 || ids.length > 32 || new Set(ids).size !== ids.length || ids.some((id) => !/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(id))) {
        throw new AssetRevisionIntegrityError(`${operation.type === "replaceLayers" ? "Layer" : "Region"} replacements require 1–32 unique governed ids.`);
      }
      operation.replacements.forEach((replacement) => boundedObject(replacement.source, `${operation.type === "replaceLayers" ? "Layer" : "Region"} ${replacement.id}`));
      break;
    }
  }
}

export interface AssetRevisionStore {
  get(assetId: string, revision: number): Promise<V7AssetSourceRevision | null>;
  list(assetId: string): Promise<V7AssetSourceRevision[]>;
  revise(input: { assetId: string; systemId: string; baseRevision: number | null; source: Record<string, unknown>;
    renderedDigest: string; renderedArtifact: V7AssetRenderedArtifact; tokensConsumed?: string[];
    provenance: Record<string, unknown> }): Promise<V7AssetSourceRevision>;
}

type Row = { asset_id: string; revision: number; system_id: string; schema_version: 1; parent_revision: number | null;
  source: Record<string, unknown>; source_digest: string; rendered_digest: string; rendered_artifact: V7AssetRenderedArtifact | null; tokens_consumed: string[];
  provenance: Record<string, unknown>; created_at: Date };
const row = (r: Row): V7AssetSourceRevision => ({ assetId: r.asset_id, revision: r.revision, systemId: r.system_id,
  schemaVersion: r.schema_version, parentRevision: r.parent_revision, source: r.source, sourceDigest: r.source_digest,
  renderedDigest: r.rendered_digest, ...(r.rendered_artifact ? { renderedArtifact: r.rendered_artifact } : {}),
  tokensConsumed: r.tokens_consumed, provenance: r.provenance, createdAt: r.created_at });

export function createDbAssetRevisionStore(): AssetRevisionStore {
  return {
    async get(assetId, revision) {
      const { rows } = await getPool().query<Row>(`SELECT * FROM asset_source_revisions WHERE asset_id=$1 AND revision=$2 AND tenant_id=$3`, [assetId, revision, currentTenant()]);
      return rows[0] ? verified(row(rows[0])) : null;
    },
    async list(assetId) {
      const { rows } = await getPool().query<Row>(`SELECT * FROM asset_source_revisions WHERE asset_id=$1 AND tenant_id=$2 ORDER BY revision DESC`, [assetId, currentTenant()]);
      return rows.map(row).map(verified);
    },
    async revise(input) {
      boundedObject(input.source, "Asset source");
      if (!DIGEST.test(input.renderedDigest)) throw new AssetRevisionIntegrityError("Rendered digest must be a SHA-256 digest.");
      const client = await getPool().connect();
      try {
        await client.query("BEGIN");
        const latest = await client.query<{ revision: number }>(`SELECT revision FROM asset_source_revisions WHERE asset_id=$1 AND tenant_id=$2 ORDER BY revision DESC LIMIT 1 FOR UPDATE`, [input.assetId, currentTenant()]);
        const actual = latest.rows[0]?.revision ?? null;
        if (actual !== input.baseRevision) throw new Error(`Stale asset revision: expected ${input.baseRevision ?? "none"}, active ${actual ?? "none"}.`);
        const revision = (actual ?? 0) + 1;
        const { rows } = await client.query<Row>(`INSERT INTO asset_source_revisions
          (asset_id,revision,tenant_id,system_id,schema_version,parent_revision,source,source_digest,rendered_digest,rendered_artifact,tokens_consumed,provenance)
          VALUES ($1,$2,$3,$4,1,$5,$6,$7,$8,$9,$10,$11) RETURNING *`, [input.assetId, revision, currentTenant(), input.systemId,
          actual, JSON.stringify(input.source), digest(input.source), input.renderedDigest, JSON.stringify(input.renderedArtifact),
          JSON.stringify(input.tokensConsumed ?? []), JSON.stringify(input.provenance)]);
        await client.query("COMMIT"); return row(rows[0]!);
      } catch (error) { await client.query("ROLLBACK").catch(() => undefined); throw error; } finally { client.release(); }
    },
  };
}

export class MemoryAssetRevisionStore implements AssetRevisionStore {
  readonly revisions = new Map<string, V7AssetSourceRevision[]>();
  constructor(private readonly now: () => Date = () => new Date()) {}
  async get(assetId: string, revision: number) {
    const found = this.revisions.get(assetId)?.find((item) => item.revision === revision);
    return found ? structuredClone(verified(found)) : null;
  }
  async list(assetId: string) {
    return (this.revisions.get(assetId) ?? []).map((item) => structuredClone(verified(item))).sort((a, b) => b.revision - a.revision);
  }
  async revise(input: Parameters<AssetRevisionStore["revise"]>[0]) {
    boundedObject(input.source, "Asset source");
    if (!DIGEST.test(input.renderedDigest)) throw new AssetRevisionIntegrityError("Rendered digest must be a SHA-256 digest.");
    const items = this.revisions.get(input.assetId) ?? [];
    const actual = items.at(-1)?.revision ?? null;
    if (actual !== input.baseRevision) throw new Error(`Stale asset revision: expected ${input.baseRevision ?? "none"}, active ${actual ?? "none"}.`);
    const revision: V7AssetSourceRevision = { assetId: input.assetId, revision: (actual ?? 0) + 1, systemId: input.systemId,
      schemaVersion: 1, parentRevision: actual, source: structuredClone(input.source), sourceDigest: digest(input.source),
      renderedDigest: input.renderedDigest, renderedArtifact: structuredClone(input.renderedArtifact),
      tokensConsumed: [...(input.tokensConsumed ?? [])], provenance: structuredClone(input.provenance), createdAt: this.now() };
    items.push(revision); this.revisions.set(input.assetId, items);
    return structuredClone(revision);
  }
}

export function applyAssetEdit(source: Record<string, unknown>, operation: V7AssetEditOperation): Record<string, unknown> {
  validateAssetEditOperation(operation);
  const next = structuredClone(source);
  switch (operation.type) {
    case "setPalette": next.palette = operation.palette; break;
    case "setCrop": next.crop = operation.crop; break;
    case "setFocalPoint": next.focalPoint = operation.focalPoint; break;
    case "setMask": if (operation.mask) next.mask = operation.mask; else delete next.mask; break;
    case "setGeometry": next.geometry = operation.geometry; break;
    case "bindTokens": next.tokenBindings = [...new Set(operation.tokens)].sort(); break;
    case "regenerateRegions": next.regenerateRegions = [...new Set(operation.regionIds)].sort(); break;
    case "replaceRegions":
    case "replaceLayers": {
      const collection = operation.type === "replaceLayers" ? "layers" : "regions";
      const nestedSpec = next.spec && typeof next.spec === "object" && !Array.isArray(next.spec)
        ? next.spec as Record<string, unknown> : undefined;
      const container = Array.isArray(next[collection]) ? next : nestedSpec && Array.isArray(nestedSpec[collection]) ? nestedSpec : undefined;
      if (!container) throw new AssetRevisionIntegrityError(`This asset source does not expose editable ${collection}.`);
      const replacements = new Map(operation.replacements.map((replacement) => [replacement.id, replacement.source]));
      const items = container[collection] as unknown[];
      const existing = new Set(items.flatMap((item) => item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "string"
        ? [(item as Record<string, unknown>).id as string] : []));
      const missing = [...replacements.keys()].filter((id) => !existing.has(id));
      if (missing.length) throw new AssetRevisionIntegrityError(`Unknown editable ${collection}: ${missing.join(", ")}.`);
      container[collection] = items.map((item) => {
        if (!item || typeof item !== "object") return item;
        const id = (item as Record<string, unknown>).id;
        return typeof id === "string" && replacements.has(id) ? { ...structuredClone(replacements.get(id)!), id } : item;
      });
      delete next.regenerateRegions;
      break;
    }
  }
  return next;
}
