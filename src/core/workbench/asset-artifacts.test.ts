import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryAssetArtifactStore } from "./asset-artifacts.js";

const digest = (bytes: Buffer): string => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

test("rendered asset artifacts are content-addressed, tenant-bound, and digest-verified", async () => {
  const store = new MemoryAssetArtifactStore();
  const bytes = Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"1\" height=\"1\"/></svg>");
  const expectedDigest = digest(bytes);
  const artifact = await store.put({ tenantId: "tenant-a", systemId: "system-a", assetId: "asset-a",
    digest: expectedDigest, mimeType: "image/svg+xml", bytes });
  assert.match(artifact.objectKey, /tenants\/tenant-a\/workbench\/systems\/system-a\/assets\/asset-a\/[a-f0-9]{64}\.svg$/);
  assert.deepEqual(await store.read({ tenantId: "tenant-a", systemId: "system-a", assetId: "asset-a",
    artifact, expectedDigest }), bytes);
  await assert.rejects(() => store.read({ tenantId: "tenant-b", systemId: "system-a", assetId: "asset-a",
    artifact, expectedDigest }), /does not belong/);
  store.objects.set(artifact.objectKey, Buffer.from("tampered"));
  await assert.rejects(() => store.read({ tenantId: "tenant-a", systemId: "system-a", assetId: "asset-a",
    artifact, expectedDigest }), /digest verification/);
});
