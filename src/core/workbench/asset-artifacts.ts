import { createHash } from "node:crypto";
import { getObjectStore, type ObjectStore } from "../../storage/index.js";
import { assetRevisionArtifact } from "../../storage/keys.js";

export interface V7AssetRenderedArtifact {
  objectKey: string;
  mimeType: "image/svg+xml" | "image/png" | "image/jpeg" | "image/webp" | "image/gif" | "video/mp4" | "video/webm";
  byteLength: number;
}

export interface AssetArtifactStore {
  put(input: { tenantId: string; systemId: string; assetId: string; digest: string;
    mimeType: V7AssetRenderedArtifact["mimeType"]; bytes: Buffer }): Promise<V7AssetRenderedArtifact>;
  read(input: { tenantId: string; systemId: string; assetId: string; artifact: V7AssetRenderedArtifact;
    expectedDigest: string }): Promise<Buffer>;
}

function sha256(bytes: Buffer): string {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}

function extension(mimeType: V7AssetRenderedArtifact["mimeType"]): string {
  return ({ "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
    "video/mp4": "mp4", "video/webm": "webm" })[mimeType];
}

function verify(bytes: Buffer, artifact: V7AssetRenderedArtifact, expectedDigest: string): Buffer {
  if (bytes.byteLength !== artifact.byteLength || sha256(bytes) !== expectedDigest) {
    throw new Error(`Rendered asset artifact ${artifact.objectKey} failed immutable digest verification.`);
  }
  return bytes;
}

export class ObjectAssetArtifactStore implements AssetArtifactStore {
  constructor(private readonly store: ObjectStore = getObjectStore()) {}

  async put(input: Parameters<AssetArtifactStore["put"]>[0]): Promise<V7AssetRenderedArtifact> {
    if (sha256(input.bytes) !== input.digest) throw new Error("Rendered asset bytes do not match their declared digest.");
    const objectKey = assetRevisionArtifact(input.tenantId, input.systemId, input.assetId, input.digest, extension(input.mimeType));
    await this.store.put(objectKey, input.bytes, { contentType: input.mimeType, cacheControl: "private, max-age=31536000, immutable" });
    return { objectKey, mimeType: input.mimeType, byteLength: input.bytes.byteLength };
  }

  async read(input: Parameters<AssetArtifactStore["read"]>[0]): Promise<Buffer> {
    const expectedKey = assetRevisionArtifact(input.tenantId, input.systemId, input.assetId, input.expectedDigest, extension(input.artifact.mimeType));
    if (input.artifact.objectKey !== expectedKey) throw new Error("Rendered asset artifact does not belong to the authorized tenant, system, asset, and digest.");
    const bytes = await this.store.get(input.artifact.objectKey);
    if (!bytes) throw new Error(`Rendered asset artifact ${input.artifact.objectKey} is missing.`);
    return verify(bytes, input.artifact, input.expectedDigest);
  }
}

export class MemoryAssetArtifactStore implements AssetArtifactStore {
  readonly objects = new Map<string, Buffer>();

  async put(input: Parameters<AssetArtifactStore["put"]>[0]): Promise<V7AssetRenderedArtifact> {
    if (sha256(input.bytes) !== input.digest) throw new Error("Rendered asset bytes do not match their declared digest.");
    const objectKey = assetRevisionArtifact(input.tenantId, input.systemId, input.assetId, input.digest, extension(input.mimeType));
    this.objects.set(objectKey, Buffer.from(input.bytes));
    return { objectKey, mimeType: input.mimeType, byteLength: input.bytes.byteLength };
  }

  async read(input: Parameters<AssetArtifactStore["read"]>[0]): Promise<Buffer> {
    const expectedKey = assetRevisionArtifact(input.tenantId, input.systemId, input.assetId, input.expectedDigest, extension(input.artifact.mimeType));
    if (input.artifact.objectKey !== expectedKey) throw new Error("Rendered asset artifact does not belong to the authorized tenant, system, asset, and digest.");
    const bytes = this.objects.get(input.artifact.objectKey);
    if (!bytes) throw new Error(`Rendered asset artifact ${input.artifact.objectKey} is missing.`);
    return verify(Buffer.from(bytes), input.artifact, input.expectedDigest);
  }
}
