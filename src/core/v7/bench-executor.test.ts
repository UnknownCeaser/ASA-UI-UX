import { test } from "node:test";
import assert from "node:assert/strict";
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "../../storage/types.js";
import { getArchetype } from "../archetypes/index.js";
import { compileBenchMotionToDotLottie, inspectBenchDotLottie } from "../bench/dotlottie.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { createPersistentDavinciBenchExecutor } from "./bench-executor.js";
import { createDavinciBenchAssetSurface } from "./creative-assets.js";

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
    return value ? { size: value.byteLength, ...this.metadata.get(key)?.contentType ? { contentType: this.metadata.get(key)!.contentType } : {} } : null;
  }
  async delete(key: string): Promise<void> { this.values.delete(key); this.metadata.delete(key); }
  async list(prefix: string): Promise<string[]> { return [...this.values.keys()].filter((key) => key.startsWith(prefix)).sort(); }
  async url(key: string, _options?: UrlOptions): Promise<string> { return `/__store/${key}`; }
}

class FailingPackageStore extends MemoryObjectStore {
  override async put(key: string, body: Buffer | string, options?: PutOptions): Promise<void> {
    if (key.endsWith(".lottie")) throw new Error("simulated package write failure");
    await super.put(key, body, options);
  }
}

function fixtureDesignSystem() {
  const archetype = getArchetype("swiss-modernist");
  assert.ok(archetype);
  return resolveDesignSystem(archetype, { id: "bench_dotlottie", prompt: "A signal archive" });
}

test("provider-free Bench compiler emits deterministic bounded dotLottie v2 packages", () => {
  const designSystem = fixtureDesignSystem();
  const first = compileBenchMotionToDotLottie({
    capability: "generate_cinemagraph",
    subject: "orbital archive signal",
    designSystem,
  });
  const second = compileBenchMotionToDotLottie({
    capability: "generate_cinemagraph",
    subject: "orbital archive signal",
    designSystem,
  });
  assert.deepEqual(first.bytes, second.bytes);
  assert.equal(first.sourceDigest, second.sourceDigest);
  assert.equal(first.durationMs, 6_000);
  assert.ok(first.bytes.byteLength < 512_000);
  const inspected = inspectBenchDotLottie(first.bytes);
  assert.deepEqual(inspected.entries, [`a/${first.animationId}.json`, "manifest.json"]);
  assert.equal(inspected.manifest.version, "2");
  assert.equal(inspected.manifest.initial?.animation, first.animationId);
  assert.equal(inspected.animation.w, 1200);
  assert.equal(inspected.animation.h, 720);
  assert.deepEqual(inspected.animation.assets, []);

  const ascii = compileBenchMotionToDotLottie({
    capability: "generate_ascii_motion",
    subject: "orbital archive signal",
    designSystem,
  });
  assert.notEqual(ascii.sourceDigest, first.sourceDigest);
  const damaged = Buffer.from(first.bytes);
  damaged[Math.floor(damaged.length / 2)]! ^= 0xff;
  assert.throws(() => inspectBenchDotLottie(damaged));
});

test("Davinci executor stages candidates and commits only selected static assets", async () => {
  const store = new MemoryObjectStore();
  const executor = createPersistentDavinciBenchExecutor({
    designSystem: fixtureDesignSystem(),
    workspaceId: "workspace/static",
    store,
  });
  const surface = createDavinciBenchAssetSurface(executor, "workspace/static", 3);
  const selected = await surface.generator.generate({
    capability: "generate_illustration",
    subject: "selected landscape",
    alt: "A selected landscape",
  });
  await surface.generator.generate({
    capability: "add_lens",
    subject: "discarded optical field",
    alt: "A discarded optical field",
  });
  assert.equal(store.values.size, 0, "agent-loop candidates remain in memory");
  await surface.commitReferencedAssets?.([selected.id]);
  assert.equal(store.values.size, 1);
  const [key] = [...store.values.keys()];
  assert.match(key!, /generate_illustration-.+\.svg$/);
  assert.equal(store.metadata.get(key!)?.contentType, "image/svg+xml");
});

test("Davinci executor commits an animation and required poster as one selected bundle", async () => {
  const store = new MemoryObjectStore();
  const executor = createPersistentDavinciBenchExecutor({
    designSystem: fixtureDesignSystem(),
    workspaceId: "workspace-motion",
    store,
  });
  const surface = createDavinciBenchAssetSurface(executor, "workspace-motion", 1);
  const selected = await surface.generator.generate({
    capability: "generate_cinemagraph",
    subject: "orbiting archive field",
    alt: "Signals orbit an archive field",
  });
  assert.equal(selected.kind, "animation");
  assert.equal(store.values.size, 0);
  await surface.commitReferencedAssets?.([selected.id]);
  assert.equal(store.values.size, 2);
  const animationEntry = [...store.values.entries()].find(([key]) => key.endsWith(".lottie"));
  assert.ok(animationEntry);
  assert.equal(store.metadata.get(animationEntry[0])?.contentType, "application/zip+dotlottie");
  assert.equal(inspectBenchDotLottie(animationEntry[1]).manifest.version, "2");
  assert.ok([...store.values.keys()].some((key) => key.endsWith("-poster.svg")));
});

test("failed animation package persistence rolls back its newly written poster", async () => {
  const store = new FailingPackageStore();
  const executor = createPersistentDavinciBenchExecutor({
    designSystem: fixtureDesignSystem(),
    workspaceId: "workspace-failure",
    store,
  });
  const surface = createDavinciBenchAssetSurface(executor, "workspace-failure", 1);
  const selected = await surface.generator.generate({
    capability: "generate_ascii_motion",
    subject: "faulted signal matrix",
    alt: "A faulted signal matrix",
  });
  assert.ok(surface.commitReferencedAssets);
  await assert.rejects(surface.commitReferencedAssets([selected.id]), /simulated package write failure/);
  assert.equal(store.values.size, 0);
});
