import { test } from "node:test";
import assert from "node:assert/strict";
import type { PersistedVibeAsset } from "../../db/client.js";
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "../../storage/types.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { persistV7Artifact } from "./artifacts.js";
import { projectV6BenchAssets, V7_PROJECTED_ASSET_LIMIT } from "./asset-projection.js";
import { runV7ShadowGeneration } from "./shadow-generation.js";

class MemoryObjectStore implements ObjectStore {
  readonly values = new Map<string, Buffer>();
  async put(key: string, body: Buffer | string, _options?: PutOptions): Promise<void> {
    this.values.set(key, Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body));
  }
  async get(key: string): Promise<Buffer | null> { return this.values.get(key) ?? null; }
  async getText(key: string): Promise<string | null> { return (await this.get(key))?.toString("utf8") ?? null; }
  async head(key: string): Promise<ObjectMeta | null> {
    const value = this.values.get(key);
    return value ? { size: value.byteLength } : null;
  }
  async delete(key: string): Promise<void> { this.values.delete(key); }
  async list(prefix: string): Promise<string[]> { return [...this.values.keys()].filter((key) => key.startsWith(prefix)); }
  async url(key: string, _options?: UrlOptions): Promise<string> { return `/__store/${key}`; }
}

function vector(slot: string, overrides: Partial<PersistedVibeAsset> = {}): PersistedVibeAsset {
  return {
    slot,
    tool: "picasso",
    source: JSON.stringify({ slot, privateIr: true }),
    tokensConsumed: ["color.accent"],
    ...overrides,
  };
}

test("v6 asset projection recompiles vector IR, reuses safe media, and excludes unsupported widgets", async () => {
  const rendered: string[] = [];
  const loaded: string[] = [];
  const result = await projectV6BenchAssets("legacy_01", [
    vector("illustration:0"),
    { slot: "poster", tool: "ascii", source: "poster-spec", renderedPath: "/vibes/sys/poster.webp?v=2" },
    { slot: "motion", tool: "scopper", source: "motion-spec", renderedPath: "/vibes/sys/motion.html?v=2" },
    { slot: "foreign", tool: "picasso", source: "{}", renderedPath: "https://foreign.example/asset.svg" },
    vector("illustration:0", { source: "duplicate" }),
  ], {
    renderVectorSource: async (source) => {
      rendered.push(source);
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><path/></svg>';
    },
    loadRenderedAsset: async (path) => {
      loaded.push(path);
      return { body: Buffer.from("poster-bytes"), contentType: "image/webp" };
    },
  });

  assert.equal(rendered.length, 1, "stored vector IR is compiled once without generation");
  assert.deepEqual(loaded, ["/vibes/sys/poster.webp?v=2"]);
  assert.equal(result.assets.length, 2);
  const illustration = result.assets.find((asset) => asset.kind === "illustration");
  assert.ok(illustration);
  assert.match(illustration.id, /^asset_v6_illustration_0_[a-f0-9]{16}$/);
  assert.match(illustration.src, /^data:image\/svg\+xml;base64,/);
  assert.match(illustration.provenance?.sourceDigest ?? "", /^sha256:[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(illustration).includes("privateIr"), "raw editable IR never enters the v7 manifest");
  assert.match(result.assets.find((asset) => asset.kind === "image")?.src ?? "", /^data:image\/webp;base64,/);
  assert.deepEqual(result.issues.map((candidate) => candidate.code), [
    "unsupported_output", "invalid_rendered_path", "duplicate_slot",
  ]);
});

test("v6 asset projection is bounded and records render failures per asset", async () => {
  const sourceAssets = Array.from({ length: V7_PROJECTED_ASSET_LIMIT + 1 }, (_, index) =>
    vector(`illustration:${index}`, { renderedPath: `/vibes/sys/illustration-${index}.svg` })
  );
  sourceAssets.unshift(vector("broken"));
  const result = await projectV6BenchAssets("legacy_02", sourceAssets, {
    renderVectorSource: async () => { throw new Error("invalid IR"); },
    loadRenderedAsset: async () => ({ body: Buffer.from("<svg/>"), contentType: "image/svg+xml" }),
  });
  assert.equal(result.assets.length, V7_PROJECTED_ASSET_LIMIT);
  assert.equal(result.issues[0]?.code, "render_failed");
  assert.equal(result.issues.at(-1)?.code, "asset_limit");
});

test("production projection routes legacy raster bytes through governed ingestion", async () => {
  const calls: Array<{ mimeType: string; description: string }> = [];
  const result = await projectV6BenchAssets("legacy_raster", [
    { slot: "poster", tool: "ascii", source: "poster-spec", renderedPath: "/vibes/sys/poster.webp" },
  ], {
    renderVectorSource: async () => "<svg/>",
    loadRenderedAsset: async () => ({ body: Buffer.from("decoded-source-placeholder"), contentType: "image/webp" }),
    ingestRasterAsset: async ({ mimeType, description }) => {
      calls.push({ mimeType, description });
      return {
        id: `asset_media_${"a".repeat(24)}`,
        kind: "image",
        src: "/vibes/v7-media-a/image-w480-a.webp",
        mimeType: "image/webp",
        width: 480,
        height: 240,
        description,
        altRequired: true,
        lifecycle: "ready",
        provenance: { origin: "v7-raster-ingest", sourceDigest: `sha256:${"b".repeat(64)}` },
      };
    },
  });
  assert.equal(result.issues.length, 0);
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0]?.provenance?.origin, "v7-raster-ingest");
  assert.deepEqual(calls, [{ mimeType: "image/webp", description: "Generated image media from the v6 poster slot." }]);
});

test("projected v6 illustration is author-bindable and persists as digest-only v7 provenance", async () => {
  const source = JSON.stringify({ privateIr: "must stay in v6", palette: { accent: "#f30" } });
  const projection = await projectV6BenchAssets("legacy_asset_shadow", [vector("illustration:hero", { source })], {
    renderVectorSource: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><rect width="1200" height="800"/></svg>',
  });
  const store = new MemoryObjectStore();
  const archetype = getArchetype("swiss-modernist");
  assert.ok(archetype);
  const generated = await runV7ShadowGeneration({
    legacyDesignId: "legacy_asset_shadow",
    prompt: "A governed archive for research teams",
    designSystem: resolveDesignSystem(archetype, { id: "legacy_asset_shadow", prompt: "A governed archive" }),
    assets: projection.assets,
    styleIntent: { registerId: "zurich-constructive" },
  }, {
    mode: "shadow",
    authorMode: "agent",
    distinctivenessMode: "off",
    registerMode: "active",
    runAgent: async (context) => {
      const asset = projection.assets[0]!;
      const commit = context.tools.find((tool) => tool.name === "commitStyleChoice");
      assert.ok(commit);
      const committed = await commit.execute("style", { registerId: "zurich-constructive" });
      assert.match(committed.content[0]?.type === "text" ? committed.content[0].text : "", /accepted/);
      const catalog = context.tools.find((tool) => tool.name === "getCatalog");
      assert.ok(catalog);
      const catalogResult = await catalog.execute("catalog", {});
      const catalogText = catalogResult.content[0]?.type === "text" ? catalogResult.content[0].text : "";
      assert.match(catalogText, new RegExp(asset.id));
      assert.doesNotMatch(catalogText, /data:image|sourceDigest|legacyRenderedPath/);
      const bind = context.tools.find((tool) => tool.name === "bindAsset");
      assert.ok(bind);
      const response = await bind.execute("bind-hero", {
        nodeId: "hero_main",
        slot: "media",
        binding: { assetId: asset.id, alt: "An abstract indexed archive rendered as ruled geometric shelves" },
      });
      assert.match(response.content[0]?.type === "text" ? response.content[0].text : "", /accepted/);
      return { summary: "Bound the projected archive illustration.", toolCalls: [] };
    },
    persist: (artifact) => persistV7Artifact(artifact, { store, tenantId: "tenant_asset" }),
  });
  assert.equal(generated.status, "complete", generated.status === "failed" ? generated.error : undefined);
  if (generated.status !== "complete") return;
  assert.match(generated.artifact.compiled.nodes.find((node) => node.component === "Hero")?.bindings.assets?.media?.assetId ?? "", /^asset_v6_/);
  assert.match(generated.artifact.manifest.objects.assets.key, /assets\.json$/);
  const persistedAssets = await store.getText(generated.artifact.manifest.objects.assets.key);
  assert.match(persistedAssets ?? "", /"origin":"v6-bench"/);
  assert.match(persistedAssets ?? "", /"sourceDigest":"sha256:/);
  assert.ok(!persistedAssets?.includes("must stay in v6"));
  assert.match((await store.getText(generated.artifact.manifest.objects.html.key)) ?? "", /data:image\/svg\+xml;base64,/);
});
