import { test } from "node:test";
import assert from "node:assert/strict";
import { createFindImageTool, type FindImageDetails } from "./find-image.js";
import type { ImageProvider } from "./image-providers.js";

const url = (r: { details?: unknown }) => (r.details as FindImageDetails).url;
const details = (r: { details?: unknown }) => r.details as FindImageDetails;
const mock = (urls: string[]): ImageProvider => ({ name: "mock", search: async () => urls });

test("find_image 'logo' slot returns the system's bespoke logo when present (asset reuse)", async () => {
  const tool = createFindImageTool({ brandLogoUrl: "/vibes/sys-1/logo.svg" });
  const r = await tool.execute("t", { query: "brand mark", slot: "logo" });
  assert.equal(url(r), "/vibes/sys-1/logo.svg");
});

test("find_image 'logo' slot falls back to a stock image when no bespoke logo exists", async () => {
  const tool = createFindImageTool();
  const r = await tool.execute("t", { query: "brand mark", slot: "logo" });
  assert.match(url(r), /picsum\.photos/);
});

test("the brand logo only affects the 'logo' slot — other slots stay stock photos", async () => {
  const tool = createFindImageTool({ brandLogoUrl: "/vibes/sys-1/logo.svg", imageProvider: null });
  const r = await tool.execute("t", { query: "mountain sunrise", slot: "hero" });
  assert.match(url(r), /picsum\.photos/);
  assert.notEqual(url(r), "/vibes/sys-1/logo.svg");
});

// ─── Phase 4: semantic provider seam ───────────────────────────────────────────

test("a configured provider supplies a subject-matched photo for non-logo slots (deterministic)", async () => {
  const tool = createFindImageTool({ imageProvider: mock(["https://x/1", "https://x/2", "https://x/3"]) });
  const a = await tool.execute("t", { query: "mountain lake", slot: "hero" });
  const b = await tool.execute("t", { query: "mountain lake", slot: "hero" });
  assert.equal(details(a).category, "mock", "came from the provider, not Picsum");
  assert.ok(url(a).startsWith("https://x/"));
  assert.equal(url(a), url(b), "same query+slot → same pick");
});

test("provider returning nothing falls back to the Picsum pool", async () => {
  const tool = createFindImageTool({ imageProvider: mock([]) });
  assert.match(url(await tool.execute("t", { query: "snowy summit", slot: "hero" })), /picsum\.photos/);
});

test("provider throwing falls back to the Picsum pool", async () => {
  const tool = createFindImageTool({
    imageProvider: { name: "boom", search: async () => { throw new Error("nope"); } },
  });
  assert.match(url(await tool.execute("t", { query: "city street", slot: "card" })), /picsum\.photos/);
});

test("the logo slot returns the brand mark even when a provider is configured", async () => {
  const tool = createFindImageTool({ brandLogoUrl: "/vibes/_fanout/x.svg", imageProvider: mock(["https://x/1"]) });
  const r = await tool.execute("t", { query: "brand", slot: "logo" });
  assert.equal(url(r), "/vibes/_fanout/x.svg");
  assert.equal(details(r).category, "brand");
});
