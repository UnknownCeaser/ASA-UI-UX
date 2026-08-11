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
import { annotateLumenPlateLuminance, auditLumenPlatePalette, auditPlateVariety, stockPhotoQuery } from "./asset-catalog.js";
import { createFallbackIntentPlan } from "./intent.js";
import { getArchetype } from "../archetypes/index.js";
import { ARCHETYPE_MODES, MODE_NEIGHBORS } from "./lumen-assets.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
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
  // 3 lead plates + 6 dealt alternates (two adjacent materials per role) since the r13b slice —
  // authors CHOOSE what to bind, and only bound assets ever render to pixels.
  assert.equal(byProvider.get("lumen"), 9);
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

test("stock queries name the subject, never the deliverable — and an editorial title IS its subject", () => {
  // Round r3's consensus failure: "Worker interviews" searched literally returned daytime
  // job-interview office stock on a night-shift documentary brief.
  const nightShift = createFallbackIntentPlan("Publish an editorial journal for Night Shift with worker interviews, a documentary photo sequence, and one long-form profile.");
  const query = stockPhotoQuery(nightShift);
  assert.doesNotMatch(query, /interview|documentary|photo|sequence|profile/i, `deliverable words leaked: "${query}"`);
  assert.match(query, /Night Shift/, `the editorial title's subject is missing: "${query}"`);
  assert.match(query, /[Ww]orker/);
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

test("register plate recipes give sibling registers their own material and sibling roles their own framing", async () => {
  const decode = (code: string): unknown[] =>
    JSON.parse(Buffer.from(code.slice("LMN1.".length).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as unknown[];
  const modeOf = (code: string): number => decode(code)[1] as number;
  const fog = await deriveDeterministicAssets({ ...fixture(), registerId: "fog-observatory" });
  const mercury = await deriveDeterministicAssets({ ...fixture(), cellId: "mercury-atelier-marketing", registerId: "mercury-atelier" });
  const fogPlates = fog.filter((planned) => planned.source.provider === "lumen");
  const mercuryPlates = mercury.filter((planned) => planned.source.provider === "lumen");
  // Same family, different registers, different shader material: fog is silk, mercury is chrome.
  assert.notEqual(modeOf((fogPlates[0]!.source as { code: string }).code), modeOf((mercuryPlates[0]!.source as { code: string }).code));
  // Sibling roles inside one cell differ beyond the seed: ink order and composition tuning rotate.
  // Select by id — the plan now interleaves dealt alternates, so positional indexing lies.
  const plateById = (id: string) => decode((fogPlates.find((planned) => planned.asset.id === id)!.source as { code: string }).code);
  const field = plateById("asset_lumen_field");
  const panelA = plateById("asset_lumen_panel_a");
  assert.notDeepEqual(field.slice(3, 7), panelA.slice(3, 7), "gallery siblings must not lead with the same ink");
  // The manifest tells blind authors how bright the plate reads, in scrim terms.
  for (const planned of fogPlates) assert.match(planned.asset.description, /Reads (predominantly dark|mid-tone|very bright|bright)/);
  // A register without a recipe keeps the archetype mode — the table is opt-in.
  const plain = await deriveDeterministicAssets(fixture());
  assert.equal(modeOf((plain.find((planned) => planned.source.provider === "lumen")!.source as { code: string }).code), modeOf((mercuryPlates[0]!.source as { code: string }).code));
});

/**
 * A plate is made from the colours the page RENDERS. A register states its identity colours in the
 * stylesheet, but everything that generates art read `tokens.color` — so for 85 of 96 registers the
 * plates came out in a palette the page never shows. r6 caught it in the plainest form: an acid
 * yellow-green slab (#b6ff00, the dimensional-chrome TOKEN accent) sitting in the middle of
 * parallax-atrium's near-black navy, failed by both reviewers of that cell. It is also the most
 * likely cause of "the same recoloured asset across most pages", since every register of one
 * archetype used to resolve to that archetype's single token palette.
 */
test("plates are cut from the palette the page renders, not the archetype's token defaults", async () => {
  const inksOf = (code: string): string[] =>
    (JSON.parse(Buffer.from(code.slice("LMN1.".length).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as unknown[])
      .slice(3, 8).map((value) => String(value).toLowerCase());
  const platesFor = async (registerId: string): Promise<string[]> => {
    const assets = await deriveDeterministicAssets({ ...fixture(), cellId: `${registerId}-marketing`, registerId });
    return inksOf((assets.find((planned) => planned.source.provider === "lumen")!.source as { code: string }).code);
  };

  const tokens = fixture().designSystem.tokens.color;
  assert.equal(tokens.accent.hex, "#b6ff00", "the archetype token accent must still be the acid green for this test to bite");

  // parallax-atrium renders navy and cyan. Its plate may not carry the token accent it never shows.
  const atrium = await platesFor("parallax-atrium");
  assert.ok(!atrium.includes("b6ff00"), `the token accent leaked into the plate: ${atrium.join(", ")}`);
  assert.ok(atrium.includes("62f5ff"), `the register's own accent is missing from its plate: ${atrium.join(", ")}`);
  assert.ok(atrium.includes("04060d"), `the register's own ground is missing from its plate: ${atrium.join(", ")}`);

  // ...and four registers of one archetype now cut four different palettes rather than one.
  const foundry = await platesFor("chrome-foundry");
  const fog = await platesFor("fog-observatory");
  assert.ok(foundry.includes("ff8c3a"), `foundry's molten accent is missing: ${foundry.join(", ")}`);
  assert.ok(fog.includes("7fd8d0"), `fog's accent is missing: ${fog.join(", ")}`);
  const distinct = new Set([atrium, foundry, fog].map((inks) => [...inks].sort().join("|")));
  assert.equal(distinct.size, 3, "sibling registers must not share one palette");
});

test("dump-time annotation replaces the estimated brightness sentence with the measured one", async () => {
  const assets = await deriveDeterministicAssets({ ...fixture(), registerId: "fog-observatory" });
  const manifest: V7AssetManifest = { schemaVersion: 1, cellId: "fog-observatory-marketing", assets };
  const before = assets.filter((planned) => planned.source.provider === "lumen");
  assert.ok(before.every((planned) => /Reads /.test(planned.asset.description)), "plans must carry the heuristic sentence");
  await annotateLumenPlateLuminance(manifest, () => ({ measureLuminance: async () => 0.05 }) as never);
  for (const planned of before) {
    assert.match(planned.asset.description, /Reads predominantly dark/);
    assert.doesNotMatch(planned.asset.description, /Reads (mid-tone|bright)/);
  }
  // Non-lumen assets keep their descriptions untouched.
  assert.ok(manifest.assets.some((planned) => planned.source.provider === "bench-local" && !/Reads /.test(planned.asset.description)));
});

/**
 * The gate on the register-palette fix. Run against r7c's two arms it refused all eight cells cut
 * from the archetype token palette and none of the eight re-cut from the rendered palette; these
 * two stubs pin both ends of that behaviour without a browser.
 */
test("a plate that is not in the page's palette is refused before any author sees it", async () => {
  const assets = await deriveDeterministicAssets({ ...fixture(), registerId: "parallax-atrium" });
  const manifest: V7AssetManifest = { schemaVersion: 1, cellId: "parallax-atrium-marketing", assets };
  const args = {
    manifest,
    designSystem: fixture().designSystem,
    archetypeId: "dimensional-chrome",
    registerId: "parallax-atrium",
  };
  const platesOf = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
    return () => ({ samplePixels: async () => [r!, g!, b!, 255] }) as never;
  };

  // #b6ff00 is the archetype token accent every r6 plate was cut from. Atrium renders navy and cyan.
  const acid = await auditLumenPlatePalette({ ...args, lumenService: platesOf("#b6ff00") });
  assert.ok(acid.length > 0, "an ink from another palette must be refused");
  assert.match(acid[0]!.evidence, /not cut from the palette this page renders in/);
  assert.ok(acid[0]!.meanDistance > 25, `expected an unmistakable distance, got ${acid[0]!.meanDistance}`);

  // The page's own ground passes, and photography is never judged against the palette at all.
  const onPalette = await auditLumenPlatePalette({ ...args, lumenService: platesOf("#04060d") });
  assert.deepEqual(onPalette, []);
  assert.ok(manifest.assets.some((planned) => planned.source.provider !== "lumen"),
    "the manifest must carry a non-lumen asset for this to prove anything");
});

test("materialized lumen plates carry lumen provenance so the renderer can treat them as crop-safe", async () => {
  const assets = await deriveDeterministicAssets({ ...fixture(), registerId: "fog-observatory" });
  const lumen = assets.find((planned) => planned.source.provider === "lumen")!;
  const rendered = await materializeBoundAssets({
    manifest: { schemaVersion: 1, cellId: "fog-observatory-marketing", assets },
    boundIds: new Set([lumen.asset.id]),
    assetsDir: ".",
    lumenService: () => ({ render: async () => Buffer.from("fake-webp") }) as never,
  });
  assert.equal(rendered.length, 1);
  assert.equal(rendered[0]!.provenance?.origin, "lumen");
  assert.match(rendered[0]!.provenance?.sourceDigest ?? "", /^sha256:[0-9a-f]{64}$/);
});

/**
 * The r13b plate slice — the human pass failed pages on "weak abstract asset" and named cross-page
 * sameness from asset/color reuse. These pins are the generation half of the answer.
 */
test("every archetype declares its shader mode — the chrome fallback is a ratchet, not a default", () => {
  for (const profile of ARCHETYPE_PROFILES) {
    assert.ok(
      ARCHETYPE_MODES[profile.archetypeId],
      `${profile.archetypeId} has no ARCHETYPE_MODES row; seven silent chrome defaults were one third of the r13 sameness finding`,
    );
  }
  for (const [mode, neighbors] of Object.entries(MODE_NEIGHBORS)) {
    assert.equal(neighbors.length, 2, `${mode} does not deal two alternates`);
    for (const neighbor of neighbors) assert.notEqual(neighbor, mode, `${mode} deals itself as an alternate`);
  }
});

test("recipe-less sibling registers differ in composition, and pageKind moves framing not material", async () => {
  const decode = (code: string): unknown[] =>
    JSON.parse(Buffer.from(code.slice("LMN1.".length).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as unknown[];
  const lead = (assets: Awaited<ReturnType<typeof deriveDeterministicAssets>>) =>
    decode((assets.find((planned) => planned.asset.id === "asset_lumen_field")!.source as { code: string }).code);
  // Two dimensional-chrome registers with no hand recipe: same archetype mode, but the register
  // jitter must separate their tuning (the structural fix for batch-wide sameness).
  const first = lead(await deriveDeterministicAssets({ ...fixture(), registerId: "probe-register-one" }));
  const second = lead(await deriveDeterministicAssets({ ...fixture(), registerId: "probe-register-two" }));
  assert.equal(first[1], second[1], "jitter must not change the archetype's material");
  assert.notDeepEqual(first.slice(9), second.slice(9), "recipe-less siblings shipped identical composition tuning");
  // One register, two page kinds: same material and ink order, different framing.
  const marketing = lead(await deriveDeterministicAssets({ ...fixture(), cellId: "probe-marketing" }));
  const editorial = lead(await deriveDeterministicAssets({
    ...fixture(),
    cellId: "probe-editorial",
    intent: createFallbackIntentPlan("Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article."),
  }));
  assert.equal(marketing[1], editorial[1], "pageKind changed the material");
  assert.notDeepEqual(marketing.slice(9), editorial.slice(9), "marketing and editorial cells shipped identical framing");
});

test("dealt alternates offer adjacent materials in the same palette, honestly described", async () => {
  const decode = (code: string): unknown[] =>
    JSON.parse(Buffer.from(code.slice("LMN1.".length).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as unknown[];
  const assets = await deriveDeterministicAssets(fixture());
  const plates = assets.filter((planned) => planned.source.provider === "lumen");
  const lead = plates.find((planned) => planned.asset.id === "asset_lumen_field")!;
  const altA = plates.find((planned) => planned.asset.id === "asset_lumen_field_alt_a")!;
  const altB = plates.find((planned) => planned.asset.id === "asset_lumen_field_alt_b")!;
  const modeOf = (planned: typeof lead) => decode((planned.source as { code: string }).code)[1];
  const inksOf = (planned: typeof lead) => decode((planned.source as { code: string }).code).slice(3, 8);
  assert.notEqual(modeOf(altA), modeOf(lead), "alternate a shares the lead's material");
  assert.notEqual(modeOf(altB), modeOf(lead), "alternate b shares the lead's material");
  assert.notEqual(modeOf(altA), modeOf(altB), "the two alternates are the same material");
  assert.deepEqual(inksOf(altA), inksOf(lead), "an alternate left the page's palette");
  for (const alternate of [altA, altB]) {
    assert.match(alternate.asset.description, /Alternate abstract .* treatment/);
    assert.match(alternate.asset.description, /Reads (predominantly dark|mid-tone|very bright|bright)/);
    assert.doesNotMatch(alternate.asset.description, /generated|provider|lumen/i, "an alternate description narrates provenance");
  }
});

test("the variety audit sees the board: duplicates throw-tier, similarity report-tier", async () => {
  const base = await deriveDeterministicAssets(fixture());
  const plates = base.filter((planned) => planned.source.provider === "lumen");
  // Two different registers handed byte-identical lead material — the structural defect tier.
  const boards = auditPlateVariety([
    { cellId: "cell-one", registerId: "register-one", assets: plates },
    { cellId: "cell-two", registerId: "register-two", assets: plates },
  ]);
  assert.equal(boards.duplicates.length, 1);
  assert.deepEqual(boards.duplicates[0]!.cells, ["cell-one", "cell-two"]);
  // The same manifests under ONE register are the marketing/editorial pair sharing material —
  // legitimate, and neither tier may fire on it.
  const sameRegister = auditPlateVariety([
    { cellId: "cell-marketing", registerId: "register-one", assets: plates },
    { cellId: "cell-editorial", registerId: "register-one", assets: plates },
  ]);
  assert.equal(sameRegister.duplicates.length, 0);
  assert.equal(sameRegister.similar.length, 0);
  // Distinct registers with distinct palettes: quiet board, no findings.
  const other = await deriveDeterministicAssets({
    ...fixture(),
    cellId: "other-cell",
    archetypeId: "swiss-modernist",
    designSystem: resolveDesignSystem(getArchetype("swiss-modernist")!, { id: "ds_variety_other", prompt: BRIEF }),
  });
  const quiet = auditPlateVariety([
    { cellId: "cell-one", registerId: "register-one", assets: plates },
    { cellId: "cell-three", registerId: "register-three", assets: other.filter((planned) => planned.source.provider === "lumen") },
  ]);
  assert.equal(quiet.duplicates.length, 0);
});
