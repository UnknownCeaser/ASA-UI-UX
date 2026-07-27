/**
 * The unified asset catalog's contract: ids exist before pixels, all three phases see one truth.
 *
 * Round 8 proved the gap (spine sections no blind plan could fill) and the fix's discipline: a
 * provider is admissible only if its asset ids can be minted at dump time and its bytes reproduced
 * at packet time. Lumen mints codes, the bench mints digest-stable SVG, and Pexels — the one
 * provider whose upstream drifts — is pinned by downloading at dump and reading files thereafter.
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  deriveDeterministicAssets,
  fetchPexelsAssets,
  materializeBoundAssets,
  readV7AssetManifest,
  writeV7AssetManifest,
  type V7AssetManifest,
} from "./asset-catalog.js";
import { stockPhotoQuery } from "./asset-catalog.js";
import { createFallbackIntentPlan } from "./intent.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../../core/design-system/index.js";

const BRIEF = "Create a marketing site for the Meridian Line Archive, a public collection of 40,000 coastal survey photographs from 1890 to 1975, free to browse and licensed for research.";

function fixture() {
  return {
    cellId: "fog-observatory-marketing",
    archetypeId: "dimensional-chrome",
    designSystem: resolveDesignSystem(getArchetype("dimensional-chrome")!, { id: "ds_catalog_test", prompt: BRIEF }),
    intent: createFallbackIntentPlan(BRIEF),
  };
}

test("the deterministic catalog derives identically and spans both zero-API providers", async () => {
  const first = await deriveDeterministicAssets(fixture());
  const second = await deriveDeterministicAssets(fixture());
  assert.deepEqual(first, second, "dump, replay, and packet must derive the same catalog");
  const byProvider = new Map<string, number>();
  for (const planned of first) byProvider.set(planned.source.provider, (byProvider.get(planned.source.provider) ?? 0) + 1);
  assert.equal(byProvider.get("lumen"), 3);
  assert.equal(byProvider.get("bench-local"), 2, "the bench must contribute brief-derived illustrations");
  assert.equal(new Set(first.map((planned) => planned.asset.id)).size, first.length, "asset ids must be unique");
  // Bench renderables are self-contained: the manifest itself must be able to materialize them.
  for (const planned of first) {
    if (planned.source.provider !== "bench-local") continue;
    assert.match(planned.source.renderable.src, /^data:image\/svg\+xml/);
    assert.equal(planned.source.renderable.provenance?.origin, "v7-local-creative");
  }
});

test("the manifest round-trips and materializes exactly the bound bench asset", async () => {
  const directory = await mkdtemp(join(tmpdir(), "asa-asset-catalog-"));
  const assets = await deriveDeterministicAssets(fixture());
  const manifest: V7AssetManifest = { schemaVersion: 1, cellId: "fog-observatory-marketing", assets };
  await writeV7AssetManifest(directory, manifest);
  const loaded = await readV7AssetManifest(directory);
  assert.deepEqual(loaded, manifest);
  const bench = assets.find((planned) => planned.source.provider === "bench-local")!;
  const rendered = await materializeBoundAssets({
    manifest: loaded!,
    boundIds: new Set([bench.asset.id]),
    assetsDir: join(directory, "assets"),
    lumenService: () => { throw new Error("no lumen asset was bound, so the service must not launch"); },
  });
  assert.equal(rendered.length, 1);
  assert.equal(rendered[0]!.id, bench.asset.id);
  assert.match(rendered[0]!.src, /^data:image\/svg\+xml/);
});

test("pexels assets are downloaded at dump and served from disk thereafter", async () => {
  const directory = await mkdtemp(join(tmpdir(), "asa-asset-pexels-"));
  // A fake provider returning a data: URL — fetch() resolves it without any network, which is the
  // point: this pins the download-once/file-thereafter mechanics, not the Pexels API.
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(4_000, 7)]);
  const url = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  const planned = await fetchPexelsAssets({
    provider: { name: "pexels", searchDetailed: async () => [{ url, alt: "Archive drawer of handwritten survey records", photographer: "A. Chart" }] },
    intent: fixture().intent,
    assetsDir: join(directory, "assets"),
  });
  assert.equal(planned.length, 1);
  const asset = planned[0]!;
  assert.match(asset.asset.id, /^asset_photo_[0-9a-f]{8}$/);
  assert.equal(asset.asset.semantics?.visualMode, "photographic");
  // The photo's own alt travels into the description — binding sight-unseen must not require invention.
  assert.match(asset.asset.description, /Archive drawer of handwritten survey records/);
  assert.match(asset.asset.description, /by A\. Chart/);
  assert.ok(asset.source.provider === "pexels");
  const stored = await readFile(join(directory, "assets", asset.source.file));
  assert.ok(stored.equals(jpeg), "the dump must persist exactly the downloaded bytes");
  // Materialization reads the file — the upstream URL is provenance, never a dependency.
  const rendered = await materializeBoundAssets({
    manifest: { schemaVersion: 1, cellId: "x", assets: planned },
    boundIds: new Set([asset.asset.id]),
    assetsDir: join(directory, "assets"),
    lumenService: () => { throw new Error("unused"); },
  });
  assert.equal(rendered.length, 1);
  assert.match(rendered[0]!.src, /^data:image\/jpeg;base64,/);
  assert.equal(rendered[0]!.provenance?.origin, "pexels");
  assert.equal(rendered[0]!.provenance?.sourceUrl, url);
  assert.match(rendered[0]!.provenance?.sourceDigest ?? "", /^sha256:[0-9a-f]{64}$/);
});

test("stock queries come from the category, never the brand", () => {
  const halyard = createFallbackIntentPlan("Create a marketing site for Halyard, a small workshop that makes one hand-finished aluminium desk lamp, sold direct with a ten-year repair guarantee and a two-week lead time.");
  const query = stockPhotoQuery(halyard);
  assert.ok(!query.includes("Halyard"), `brand leaked into the stock query: "${query}"`);
  assert.match(query, /workshop/);
});

test("a failing search or an oversized photo shrinks the catalog instead of failing it", async () => {
  const directory = await mkdtemp(join(tmpdir(), "asa-asset-pexels-degrade-"));
  const failing = await fetchPexelsAssets({
    provider: { name: "pexels", searchDetailed: async () => { throw new Error("upstream 500"); } },
    intent: fixture().intent,
    assetsDir: join(directory, "assets"),
  });
  assert.deepEqual(failing, []);
  const oversized = await fetchPexelsAssets({
    provider: { name: "pexels", searchDetailed: async () => [{ url: `data:image/jpeg;base64,${Buffer.alloc(1_200_000, 1).toString("base64")}`, alt: "big", photographer: "" }] },
    intent: fixture().intent,
    assetsDir: join(directory, "assets"),
  });
  assert.deepEqual(oversized, [], "a photo over the data-URI budget must be skipped, not embedded");
  // The provenance guard: a generative provider must be refused loudly, never relabeled.
  await assert.rejects(
    () => fetchPexelsAssets({
      provider: { name: "fal", searchDetailed: async () => [] },
      intent: fixture().intent,
      assetsDir: join(directory, "assets"),
    }),
    /requires the pexels provider/,
  );
});
