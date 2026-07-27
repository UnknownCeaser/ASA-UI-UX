/** Tenant-owned registry for sanitized raster assets. Derivative bytes use opaque public `/vibes`
 * capability paths; the registry is private and is the authority for attaching them to generation. */

import { createHash } from "node:crypto";
import type { ObjectStore } from "../../storage/index.js";
import { getObjectStore } from "../../storage/index.js";
import { DEFAULT_TENANT, v7MediaAsset, vibeAsset } from "../../storage/keys.js";
import { compileRasterImage } from "../assets/raster-image.js";
import type { V7ShadowAsset } from "../v7/shadow-generation.js";
import { putRasterImageBundle } from "./raster-assets.js";
import { inferV7MediaSemantics } from "../v7/media-choreography.js";

export interface RegisteredV7RasterAsset extends V7ShadowAsset {
  description: string;
  altRequired: true;
}

interface V7MediaAssetRecord {
  version: 1;
  asset: RegisteredV7RasterAsset;
}

function safeDescription(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, 240);
}

function publicVibeKey(src: string): string {
  const url = new URL(src, "https://asa.invalid");
  const match = /^\/vibes\/([^/]+)\/([^/]+)$/.exec(url.pathname);
  if (!match) throw new Error("Registered raster derivative has an invalid capability URL.");
  return vibeAsset(DEFAULT_TENANT, match[1]!, match[2]!);
}

export async function registerV7RasterAsset(input: {
  bytes: Buffer;
  declaredMimeType?: string;
  description: string;
  tenantId: string;
  store?: ObjectStore;
}): Promise<RegisteredV7RasterAsset> {
  const description = safeDescription(input.description);
  if (!description) throw new Error("Raster asset description is required.");
  const store = input.store ?? getObjectStore();
  const compiled = await compileRasterImage(input.bytes, input.declaredMimeType ? { declaredMimeType: input.declaredMimeType } : {});
  const digest = compiled.sourceDigest.slice("sha256:".length);
  const id = `asset_media_${digest.slice(0, 24)}`;
  const systemId = `v7-media-${digest.slice(0, 20)}`;
  const projection = await putRasterImageBundle(systemId, "image", compiled, store);
  const asset: RegisteredV7RasterAsset = {
    id,
    kind: "image",
    src: projection.src,
    mimeType: "image/webp",
    width: projection.width,
    height: projection.height,
    lifecycle: "ready",
    image: projection.image,
    description,
    altRequired: true,
    semantics: inferV7MediaSemantics(description, "image"),
    provenance: { origin: "v7-raster-ingest", sourceDigest: compiled.sourceDigest },
  };
  const body = JSON.stringify({ version: 1, asset } satisfies V7MediaAssetRecord);
  await store.put(v7MediaAsset(input.tenantId, id), body, {
    contentType: "application/json",
    cacheControl: "private, no-store",
  });
  return asset;
}

export async function loadRegisteredV7RasterAsset(
  tenantId: string,
  assetId: string,
  store: ObjectStore = getObjectStore(),
): Promise<RegisteredV7RasterAsset | null> {
  if (!/^asset_media_[a-f0-9]{24}$/.test(assetId)) return null;
  const text = await store.getText(v7MediaAsset(tenantId, assetId));
  if (!text) return null;
  let record: V7MediaAssetRecord;
  try { record = JSON.parse(text) as V7MediaAssetRecord; }
  catch { return null; }
  const asset = record.asset;
  if (record.version !== 1 || asset?.id !== assetId || asset.kind !== "image" || asset.mimeType !== "image/webp" || asset.provenance?.origin !== "v7-raster-ingest" || !asset.image || asset.image.sources.length < 1 || asset.image.sources.length > 4) return null;
  for (const source of asset.image.sources) {
    if (!/^sha256:[a-f0-9]{64}$/.test(source.digest)) return null;
    const bytes = await store.get(publicVibeKey(source.src));
    if (!bytes || `sha256:${createHash("sha256").update(bytes).digest("hex")}` !== source.digest) return null;
  }
  return asset;
}

export async function loadRegisteredV7RasterAssets(
  tenantId: string,
  assetIds: readonly string[],
  store: ObjectStore = getObjectStore(),
): Promise<RegisteredV7RasterAsset[]> {
  const unique = [...new Set(assetIds)];
  if (unique.length > 8) throw new Error("A generation may attach at most eight registered images.");
  const loaded = await Promise.all(unique.map((id) => loadRegisteredV7RasterAsset(tenantId, id, store)));
  if (loaded.some((asset) => !asset)) throw new Error("One or more requested image assets are missing, corrupt, or owned by another tenant.");
  return loaded as RegisteredV7RasterAsset[];
}
