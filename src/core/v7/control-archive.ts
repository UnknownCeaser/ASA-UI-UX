import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { controlStudyArtifact, controlStudyPrefix } from "../../storage/keys.js";
import type { ObjectStore } from "../../storage/types.js";
import { canonicalV7Json } from "./artifacts.js";
import type { AsaControlFreezeManifest } from "./control-freeze.js";

const sha256 = (value: string | Uint8Array) => `sha256:${createHash("sha256").update(value).digest("hex")}`;
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".json": "application/json", ".png": "image/png",
};

export interface AsaControlArchiveReceipt {
  schemaVersion: 1;
  batchId: string;
  sourceTreeDigest: string;
  manifestDigest: string;
  objectPrefix: string;
  files: number;
  bytes: number;
  complete: boolean;
  blockers: string[];
}

/** Writes every source byte first and the canonical freeze manifest last. Existing immutable objects
 * may be reused only when their bytes still match the frozen digest. */
export async function archiveAsaControlStudy(
  store: ObjectStore,
  root: string,
  manifest: AsaControlFreezeManifest,
): Promise<AsaControlArchiveReceipt> {
  let totalBytes = 0;
  for (const file of manifest.files) {
    const bytes = await readFile(join(root, file.path));
    if (bytes.byteLength !== file.bytes || sha256(bytes) !== file.digest) {
      throw new Error(`Frozen control source changed before archive: ${file.path}`);
    }
    const key = controlStudyArtifact(manifest.batchId, manifest.sourceTreeDigest, file.path);
    const existing = await store.get(key);
    if (existing && sha256(existing) !== file.digest) throw new Error(`Immutable control object conflicts at ${key}`);
    if (!existing) await store.put(key, bytes, {
      contentType: MIME[extname(file.path).toLowerCase()] ?? "application/octet-stream",
      cacheControl: "private, max-age=31536000, immutable",
    });
    totalBytes += bytes.byteLength;
  }
  const canonicalManifest = canonicalV7Json(manifest);
  const manifestDigest = sha256(canonicalManifest);
  const manifestKey = controlStudyArtifact(manifest.batchId, manifest.sourceTreeDigest, "freeze-manifest.json");
  const existingManifest = await store.get(manifestKey);
  if (existingManifest && sha256(existingManifest) !== manifestDigest) throw new Error(`Immutable control manifest conflicts at ${manifestKey}`);
  if (!existingManifest) await store.put(manifestKey, canonicalManifest, {
    contentType: "application/json", cacheControl: "private, max-age=31536000, immutable",
  });
  return { schemaVersion: 1, batchId: manifest.batchId, sourceTreeDigest: manifest.sourceTreeDigest,
    manifestDigest, objectPrefix: controlStudyPrefix(manifest.batchId, manifest.sourceTreeDigest),
    files: manifest.files.length, bytes: totalBytes, complete: manifest.complete, blockers: [...manifest.blockers] };
}
