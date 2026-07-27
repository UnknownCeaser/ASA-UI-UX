import assert from "node:assert/strict";
import test from "node:test";
import { isGenerateRequest } from "../../types.js";
import { resolveV7StyleIntentOwnership } from "./profiles.js";

test("generation style intent rejects invented axes and resolves register ownership", () => {
  assert.equal(isGenerateRequest({ prompt: "A page", styleIntent: { axes: { density: "ultra" } } }), false);
  assert.equal(isGenerateRequest({ prompt: "A page", styleIntent: { axes: { mystery: "dense" } } }), false);
  assert.equal(isGenerateRequest({ prompt: "A page", styleIntent: { registerId: "terminal", axes: { density: "dense" } } }), true);
  assert.deepEqual(resolveV7StyleIntentOwnership({ registerId: "terminal" }), {
    ok: true,
    value: { registerId: "terminal", archetypeId: "brutalist-maximalist" },
  });
  const mismatch = resolveV7StyleIntentOwnership({ archetypeId: "swiss-modernist", registerId: "terminal" });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.match(mismatch.error, /does not belong/);
  assert.equal(resolveV7StyleIntentOwnership({ registerId: "invented" }).ok, false);
});

test("generation accepts only bounded tenant media registry ids", () => {
  const first = `asset_media_${"a".repeat(24)}`;
  const second = `asset_media_${"b".repeat(24)}`;
  assert.equal(isGenerateRequest({ prompt: "A page", mediaAssetIds: [first, second] }), true);
  assert.equal(isGenerateRequest({ prompt: "A page", mediaAssetIds: [first, first] }), false);
  assert.equal(isGenerateRequest({ prompt: "A page", mediaAssetIds: ["https://example.com/image.webp"] }), false);
  assert.equal(isGenerateRequest({ prompt: "A page", mediaAssetIds: Array.from({ length: 9 }, (_, index) => `asset_media_${index.toString(16).padStart(24, "0")}`) }), false);
});
