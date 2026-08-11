import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { applyAssetEdit, AssetRevisionIntegrityError, MemoryAssetRevisionStore, validateAssetEditOperation } from "./asset-revisions.js";
import { MemoryAssetArtifactStore } from "./asset-artifacts.js";

test("typed asset edits enforce normalized geometry and reject executable or remote payloads", () => {
  assert.deepEqual(applyAssetEdit({}, { type: "setCrop", crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.5 } }).crop,
    { x: 0.1, y: 0.2, width: 0.5, height: 0.5 });
  assert.throws(() => validateAssetEditOperation({ type: "setCrop", crop: { x: 0.8, y: 0, width: 0.5, height: 1 } }), AssetRevisionIntegrityError);
  assert.throws(() => validateAssetEditOperation({ type: "setPalette", palette: { accent: "red" } }), AssetRevisionIntegrityError);
  assert.throws(() => validateAssetEditOperation({ type: "setGeometry", geometry: { url: "https://evil.example/payload" } }), AssetRevisionIntegrityError);
  assert.deepEqual(applyAssetEdit({}, { type: "setMask", mask: { kind: "ellipse", cx: 0.5, cy: 0.5, rx: 0.4, ry: 0.3 } }).mask,
    { kind: "ellipse", cx: 0.5, cy: 0.5, rx: 0.4, ry: 0.3 });
  assert.throws(() => validateAssetEditOperation({ type: "setMask", mask: { kind: "polygon", points: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }] } }), AssetRevisionIntegrityError);
  const selective = applyAssetEdit({ regions: [{ id: "sky", pathData: "M0 0" }, { id: "ground", pathData: "M1 1" }] },
    { type: "replaceRegions", replacements: [{ id: "sky", source: { pathData: "M2 2", fillToken: "color.accent" } }] });
  assert.deepEqual((selective.regions as Array<Record<string, unknown>>)[0], { id: "sky", pathData: "M2 2", fillToken: "color.accent" });
  const layered = applyAssetEdit({ spec: { layers: [{ id: "mist", motion: { kind: "sway" } }, { id: "ink", motion: { kind: "hold" } }] } },
    { type: "replaceLayers", replacements: [{ id: "mist", source: { motion: { kind: "ripple", amount: 0.2 } } }] });
  assert.deepEqual(((layered.spec as { layers: Array<Record<string, unknown>> }).layers)[0],
    { id: "mist", motion: { kind: "ripple", amount: 0.2 } });
  assert.throws(() => applyAssetEdit({ regions: [{ id: "sky" }] },
    { type: "replaceRegions", replacements: [{ id: "missing", source: { pathData: "M2 2" } }] }), AssetRevisionIntegrityError);
});

test("asset source revisions are immutable, CAS-linked, and digest-verified on read", async () => {
  const store = new MemoryAssetRevisionStore(() => new Date("2026-08-06T00:00:00Z"));
  const artifacts = new MemoryAssetArtifactStore();
  const bytes = Buffer.from("<svg/>");
  const digest = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
  const renderedArtifact = await artifacts.put({ tenantId: "default", systemId: "system-1", assetId: "asset-1",
    digest, mimeType: "image/svg+xml", bytes });
  const first = await store.revise({ assetId: "asset-1", systemId: "system-1", baseRevision: null,
    source: { layers: [{ id: "mark" }] }, renderedDigest: digest, renderedArtifact, provenance: { client: "test" } });
  const second = await store.revise({ assetId: "asset-1", systemId: "system-1", baseRevision: 1,
    source: { layers: [{ id: "mark", color: "#112233" }] }, renderedDigest: digest, renderedArtifact, provenance: { client: "test" } });
  assert.equal(first.revision, 1); assert.equal(second.parentRevision, 1);
  await assert.rejects(() => store.revise({ assetId: "asset-1", systemId: "system-1", baseRevision: 1,
    source: {}, renderedDigest: digest, renderedArtifact, provenance: {} }), /Stale asset revision/);
  assert.equal((await store.get("asset-1", 1))?.sourceDigest, first.sourceDigest);

  store.revisions.get("asset-1")![0]!.source = { tampered: true };
  await assert.rejects(() => store.get("asset-1", 1), AssetRevisionIntegrityError);
  store.revisions.get("asset-1")![0]!.source = structuredClone(first.source);
  store.revisions.get("asset-1")![0]!.renderedArtifact!.objectKey = "../foreign.svg";
  await assert.rejects(() => store.get("asset-1", 1), AssetRevisionIntegrityError);
});
