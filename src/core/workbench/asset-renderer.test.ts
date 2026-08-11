import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { createWorkbenchAssetSourceRenderer } from "./asset-renderer.js";
import type { AssetRecord } from "./types.js";
import type { V7AssetEditOperation } from "./asset-revisions.js";

const asset = (tool: AssetRecord["tool"]): AssetRecord => ({
  id: `asset-${tool}`, systemId: "system-1", slot: tool === "scopper" ? "hero" : "illustration:0",
  tool, status: "ready", source: "{}", renderedPath: null, tokensConsumed: [], error: null, updatedAt: new Date(0),
});
const operation: V7AssetEditOperation = { type: "bindTokens", tokens: [] };

test("editable ASCII IR compiles to deterministic bounded GIF bytes and consumes palette edits", async () => {
  const render = createWorkbenchAssetSourceRenderer({ bench: { async generateLogo() { throw new Error("unused"); },
    async generateIllustration() { throw new Error("unused"); }, async recolorFromIr() { throw new Error("unused"); } } });
  const source = { kind: "ascii", text: "SIGNAL / NORTH", effect: "glitch", seed: 7,
    palette: { accent: "#33ff66", bg: "#000000" }, geometry: { frames: 12, fps: 8, fontSize: 20 } };
  const first = await render({ asset: asset("ascii"), source, operation });
  const second = await render({ asset: asset("ascii"), source: structuredClone(source), operation });
  assert.equal(first.mimeType, "image/gif");
  assert.equal(Buffer.from(first.bytes).subarray(0, 6).toString("ascii"), "GIF89a");
  assert.deepEqual(first.bytes, second.bytes);
  const recolored = await render({ asset: asset("ascii"), source: { ...source, palette: { accent: "#ff3366" } }, operation });
  assert.notDeepEqual(first.bytes, recolored.bytes);
  assert.ok(Buffer.from(first.bytes).byteLength < 2_000_000);
});

test("ASCII rendering rejects untyped or oversized source instead of interpreting opaque legacy text", async () => {
  const render = createWorkbenchAssetSourceRenderer();
  await assert.rejects(() => render({ asset: asset("ascii"), source: { kind: "ascii", source: "legacy-fragment" }, operation }), /requires 1–240 characters/);
  await assert.rejects(() => render({ asset: asset("ascii"), source: { kind: "ascii", text: "x".repeat(241), effect: "glitch" }, operation }), /1–240/);
});

test("synth-only Scopper IR compiles through a fail-closed fresh render into deterministic MP4", async () => {
  const canvas = createCanvas(64, 64); canvas.getContext("2d").fillRect(0, 0, 64, 64);
  const png = canvas.encodeSync("png");
  const calls: unknown[] = [];
  const render = createWorkbenchAssetSourceRenderer({ scopper: { async renderCinemagraph(input) {
    calls.push(input); return { frames: [png, png], fps: 6, spec: JSON.stringify(input.spec) };
  } } });
  const source = { kind: "scopper", palette: { bg: "#123456" }, spec: {
    source: { synth: { kind: "tree" }, width: 64, height: 64 },
    loop: { durationSec: 1, fps: 6, seamless: true },
    layers: [{ id: "field", mask: { kind: "region", shape: { kind: "rect", center: { x: 0, y: 0 }, width: 1, height: 1 } }, motion: { kind: "sway" } }],
  } };
  const output = await render({ asset: asset("scopper"), source, operation });
  assert.equal(output.mimeType, "video/mp4");
  assert.equal(Buffer.from(output.bytes).subarray(4, 8).toString("ascii"), "ftyp");
  assert.equal((calls[0] as { failClosed: boolean }).failClosed, true);
  assert.deepEqual((calls[0] as { spec: { background: unknown } }).spec.background, { kind: "hex", value: "#123456" });
});

test("production Scopper renderer compiles certified synth IR with the real no-key CLI", async (t) => {
  if (!existsSync(resolve(process.cwd(), "../../scopper/cli.ts")) && !process.env.SCOPPER_DIR) {
    t.skip("scopper sibling checkout is not installed"); return;
  }
  const render = createWorkbenchAssetSourceRenderer();
  const source = { kind: "scopper", spec: {
    source: { synth: { kind: "tree" }, width: 64, height: 64 }, loop: { durationSec: 1, fps: 6, seamless: true },
    layers: [{ id: "field", mask: { kind: "region", shape: { kind: "rect", center: { x: 0, y: 0 }, width: 1, height: 1 } },
      motion: { kind: "sway", ampX: 0.01, ampY: 0.01, freqX: 0.5, phaseByY: 1 } }],
  } };
  const output = await render({ asset: asset("scopper"), source, operation });
  assert.equal(output.mimeType, "video/mp4");
  assert.equal(Buffer.from(output.bytes).subarray(4, 8).toString("ascii"), "ftyp");
  assert.ok(Buffer.from(output.bytes).byteLength <= 1_000_000);
});

test("Scopper revisions reject ambient files, URLs, excessive geometry, and invalid loops before transport", async () => {
  let called = false;
  const render = createWorkbenchAssetSourceRenderer({ scopper: { async renderCinemagraph() { called = true; throw new Error("must not run"); } } });
  const base = { source: { synth: { kind: "tree" }, width: 64, height: 64 }, loop: { durationSec: 1 },
    layers: [{ id: "field", mask: { kind: "image", src: "https://example.com/x.png" }, motion: { kind: "sway" } }] };
  await assert.rejects(() => render({ asset: asset("scopper"), source: { spec: base }, operation }), /forbidden field src/);
  await assert.rejects(() => render({ asset: asset("scopper"), source: { spec: { ...base, layers: [{ id: "x", mask: {}, motion: {} }], source: { synth: { kind: "tree" }, width: 641, height: 64 } } }, operation }), /64–640/);
  await assert.rejects(() => render({ asset: asset("scopper"), source: { spec: { ...base, layers: [{ id: "x", mask: {}, motion: {} }], loop: { durationSec: 12 } } }, operation }), /0.25–10/);
  assert.equal(called, false);
});
