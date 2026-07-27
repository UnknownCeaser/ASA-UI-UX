import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "../../storage/types.js";
import { compileRasterImage, sniffRasterMime } from "../assets/raster-image.js";
import { loadRegisteredV7RasterAsset, registerV7RasterAsset } from "../persistence/v7-media-assets.js";
import { compilePageDocument } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import { renderPageDocument } from "./render-page-document.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";

class MemoryObjectStore implements ObjectStore {
  readonly values = new Map<string, Buffer>();
  readonly metadata = new Map<string, PutOptions>();
  async put(key: string, body: Buffer | string, options?: PutOptions): Promise<void> {
    this.values.set(key, Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body));
    this.metadata.set(key, options ?? {});
  }
  async get(key: string): Promise<Buffer | null> { return this.values.get(key) ?? null; }
  async getText(key: string): Promise<string | null> { return (await this.get(key))?.toString("utf8") ?? null; }
  async head(key: string): Promise<ObjectMeta | null> {
    const value = this.values.get(key);
    return value ? { size: value.byteLength } : null;
  }
  async delete(key: string): Promise<void> { this.values.delete(key); this.metadata.delete(key); }
  async list(prefix: string): Promise<string[]> { return [...this.values.keys()].filter((key) => key.startsWith(prefix)).sort(); }
  async url(key: string, _options?: UrlOptions): Promise<string> { return `/__store/${key}`; }
}

function sourcePng(width = 2_000, height = 1_000): Buffer {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#071d34";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#f4b942";
  context.fillRect(width / 3, height / 4, width / 2, height / 2);
  return Buffer.concat([canvas.encodeSync("png"), Buffer.from("PRIVATE-EXIF-LIKE-METADATA")]);
}

test("raster compiler decodes, strips metadata, and emits bounded responsive WebP derivatives", async () => {
  const input = sourcePng();
  assert.equal(sniffRasterMime(input), "image/png");
  const compiled = await compileRasterImage(input, { declaredMimeType: "image/png" });
  assert.equal(compiled.inputWidth, 2_000);
  assert.equal(compiled.inputHeight, 1_000);
  assert.deepEqual(compiled.derivatives.map((item) => item.width), [480, 960, 1_600, 1_920]);
  assert.deepEqual(compiled.derivatives.map((item) => item.height), [240, 480, 800, 960]);
  assert.ok(compiled.derivatives.every((item) => sniffRasterMime(item.bytes) === "image/webp"));
  assert.ok(compiled.derivatives.every((item) => !item.bytes.includes(Buffer.from("PRIVATE-EXIF-LIKE-METADATA"))));
  await assert.rejects(compileRasterImage(input, { declaredMimeType: "image/jpeg" }), /does not match decoded bytes/);
  await assert.rejects(compileRasterImage(Buffer.from("not an image")), /PNG, JPEG, or WebP/);
});

test("tenant registry verifies every derivative digest before reattaching an image", async () => {
  const store = new MemoryObjectStore();
  const asset = await registerV7RasterAsset({
    bytes: sourcePng(1_100, 550),
    declaredMimeType: "image/png",
    description: "  Golden archive landscape  ",
    tenantId: "tenant-a",
    store,
  });
  assert.match(asset.id, /^asset_media_[a-f0-9]{24}$/);
  assert.equal(asset.description, "Golden archive landscape");
  assert.equal(asset.image?.sources.length, 3);
  assert.ok(asset.image?.sources.every((source) => source.src.startsWith("/vibes/v7-media-")));
  assert.equal((await loadRegisteredV7RasterAsset("tenant-a", asset.id, store))?.id, asset.id);
  assert.equal(await loadRegisteredV7RasterAsset("tenant-b", asset.id, store), null);

  const derivativeKey = [...store.values.keys()].find((key) => key.endsWith(".webp"));
  assert.ok(derivativeKey);
  store.values.set(derivativeKey, Buffer.from("tampered"));
  assert.equal(await loadRegisteredV7RasterAsset("tenant-a", asset.id, store), null);
});

test("sanitized images render responsive foreground and background projections", async () => {
  const store = new MemoryObjectStore();
  const asset = await registerV7RasterAsset({
    bytes: sourcePng(1_100, 550),
    description: "Hero archive landscape",
    tenantId: "tenant-a",
    store,
  });
  const document = marketingFixture("swiss-modernist");
  const hero = document.nodes.find((node) => node.component === "Hero")!;
  hero.bindings = { assets: {
    media: { assetId: asset.id, alt: "A gold rectangle within a blue archive landscape", presentation: { fit: "contain", focalPoint: { x: 68, y: 42 } } },
    background: { assetId: asset.id, presentation: { fit: "cover", scrim: "strong", loading: "eager" } },
  } };
  const archetype = getArchetype("swiss-modernist");
  assert.ok(archetype);
  const designSystem = resolveDesignSystem(archetype, { id: "raster_render", prompt: "Archive landscape" });
  const compiled = compilePageDocument(document);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const rendered = renderPageDocument(document, designSystem, { assets: [asset] });
  assert.equal(rendered.ok, true, rendered.ok ? undefined : JSON.stringify(rendered.diagnostics));
  if (rendered.ok) {
    assert.match(rendered.rendered.body, /srcset="[^"]+480w,[^"]+960w,[^"]+1100w"/);
    assert.match(rendered.rendered.body, /sizes="100vw"/);
    assert.match(rendered.rendered.body, /data-asa-scrim="strong"/);
    assert.match(rendered.rendered.body, /width="1100" height="550"/);
  }
  hero.bindings.assets!.background!.presentation = { fit: "cover", scrim: "none" };
  const unsafeBackground = renderPageDocument(document, designSystem, { assets: [asset] });
  assert.equal(unsafeBackground.ok, false);
  if (!unsafeBackground.ok) assert.ok(unsafeBackground.diagnostics.some((diagnostic) => /requires a governed.+scrim/.test(diagnostic.message)));
});
