/**
 * The picture service's one non-negotiable property: an LMN1 code minted by ASA is a real asset id.
 * Everything downstream — dump-time registration, blind bindAsset plans, packet rendering — rests on
 * ASA's encoder staying byte-compatible with the vendored decoder, so the pin here drives a code
 * through the REAL vendor/lumenshaders decodeDesign in a real browser, not a re-implementation.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LumenPictureService, encodeLumenDesign } from "./lumen-picture-service.js";
import { deriveLumenAssetPlan } from "../v7/lumen-assets.js";

const PALETTE = {
  bg: { hex: "#c8d0dc" }, fg: { hex: "#1b1f2a" }, accent: { hex: "#b6ff00" },
  muted: { hex: "#8a93a6" }, surface: { hex: "#e6ebf2" },
};

test("encodeLumenDesign refuses out-of-vocabulary input", () => {
  assert.throws(() => encodeLumenDesign({ mode: "oil" as never, seed: 1, colors: ["#000000", "#000000", "#000000", "#000000", "#000000"] }));
  assert.throws(() => encodeLumenDesign({ mode: "chrome", seed: 10_000, colors: ["#000000", "#000000", "#000000", "#000000", "#000000"] }));
  assert.throws(() => encodeLumenDesign({ mode: "chrome", seed: 1, colors: ["#000000", "#000000", "#000000", "#000000", "black"] as never }));
});

test("a derived asset plan is deterministic, identity-colored, and gallery-complete", () => {
  const plan = deriveLumenAssetPlan({ cellId: "mercury-atelier-marketing", archetypeId: "dimensional-chrome", palette: PALETTE });
  const again = deriveLumenAssetPlan({ cellId: "mercury-atelier-marketing", archetypeId: "dimensional-chrome", palette: PALETTE });
  assert.deepEqual(plan, again, "the plan must derive identically at dump, replay, and packet");
  // Gallery's slot minimum is two: a plan that cannot fill a gallery would recreate the round-8 gap.
  // 9 since the r13b slice: each of the three roles deals two alternate-material plates beside its
  // lead, and only bound assets ever render to pixels.
  assert.equal(plan.length, 9);
  const leads = plan.filter((item) => !item.asset.id.includes("_alt_"));
  assert.deepEqual(leads.map((item) => item.asset.id), ["asset_lumen_field", "asset_lumen_panel_a", "asset_lumen_panel_b"]);
  assert.ok(plan.every((item) => item.asset.kind === "image" && item.asset.altRequired && item.asset.lifecycle === "ready"));
  // The palette travels inside the code — decode the payload and find the identity's own inks.
  // Sibling roles rotate which ink leads (one register, one material, three distinct pictures),
  // so the pin is on the ink SET and the background staying last, not on the order.
  for (const item of plan) {
    const b64 = item.code.slice(5).replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(Buffer.from(b64 + "=".repeat((4 - b64.length % 4) % 4), "base64").toString("utf8")) as unknown[];
    assert.equal(payload[0], 3, "codes must use the v3 share layout");
    assert.deepEqual([...(payload.slice(3, 7) as string[])].sort(), ["1b1f2a", "8a93a6", "b6ff00", "e6ebf2"]);
    assert.equal(payload[7], "c8d0dc", "the background ink must stay the background");
  }
  const seeds = plan.map((item) => (JSON.parse(Buffer.from(item.code.slice(5).replace(/-/g, "+").replace(/_/g, "/") + "==", "base64").toString("utf8")) as number[])[2]);
  assert.equal(new Set(seeds).size, plan.length, "sibling plates (and their alternates) must not repeat a seed");
});

test("a minted code renders deterministic pixels through the real vendored decoder", async () => {
  const service = new LumenPictureService();
  try {
    const code = encodeLumenDesign({
      mode: "chrome", seed: 4212,
      colors: [PALETTE.fg.hex, PALETTE.muted.hex, PALETTE.accent.hex, PALETTE.surface.hex, PALETTE.bg.hex],
    });
    const png = await service.render({ code, width: 320, height: 200, format: "png" });
    assert.ok(png.length > 10_000, `a 320x200 plate should carry real image data; got ${png.length} bytes`);
    assert.deepEqual(png.subarray(0, 8), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "not a PNG");
    const again = await service.render({ code, width: 320, height: 200, format: "png" });
    assert.ok(png.equals(again), "the same code and phase must produce identical bytes");
    // The default format exists to fit the renderer's 1.4 MB per-asset data-URI budget.
    const webp = await service.render({ code, width: 1120, height: 720 });
    assert.equal(webp.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(webp.subarray(8, 12).toString("ascii"), "WEBP");
    assert.ok(webp.length * 1.34 < 1_400_000, `a gallery-size webp plate must fit the budget; got ${webp.length} bytes`);
    // Brightness is measured from real pixels, deterministically, and tracks the palette's polarity.
    const bright = await service.measureLuminance({ code });
    assert.ok(bright >= 0 && bright <= 1, `luminance must be normalized; got ${bright}`);
    assert.equal(bright, await service.measureLuminance({ code }), "the same code must measure identically");
    const darkCode = encodeLumenDesign({
      mode: "chrome", seed: 4212,
      colors: ["#0a0c10", "#141821", "#1d2430", "#0e1118", "#05060a"],
    });
    assert.ok(await service.measureLuminance({ code: darkCode }) < bright, "an all-dark palette must measure darker");
    // The decoder, not this repo, owns validity: a corrupted code must be refused loudly.
    await assert.rejects(() => service.render({ code: "LMN1.not-a-real-payload", width: 64, height: 64 }));
  } finally {
    await service.dispose();
  }
});
