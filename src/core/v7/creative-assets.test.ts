import { test } from "node:test";
import assert from "node:assert/strict";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { authorPageDocument } from "./authoring-session.js";
import { compilePageDocument } from "./compiler.js";
import {
  compileLocalBenchSvg,
  createDavinciBenchAssetSurface,
  createLocalCreativeAssetSurface,
  inspectCreativeAssetSvgGlyphBounds,
  refreshLocalCreativeAssets,
} from "./creative-assets.js";
import { createFallbackIntentPlan } from "./intent.js";
import { marketingFixture } from "./fixtures.js";
import { renderPageDocument } from "./render-page-document.js";

function tool(tools: readonly AgentTool<any>[], name: string): AgentTool<any> {
  const found = tools.find((candidate) => candidate.name === name);
  assert.ok(found, `missing tool ${name}`);
  return found;
}

test("v7 author generates and binds governed local creative media without raw markup", async () => {
  const archetype = getArchetype("swiss-modernist");
  assert.ok(archetype);
  const designSystem = resolveDesignSystem(archetype, { id: "creative_test", prompt: "A research archive" });
  const surface = createLocalCreativeAssetSurface(designSystem);
  const intent = createFallbackIntentPlan("A marketing page for a research archive");
  const identity = { archetypeId: "swiss-modernist", designSystemId: "ds_creative_test", version: 1 as const };
  const result = await authorPageDocument({
    prompt: "Give the proposition a distinctive visual anchor",
    intent,
    identity,
    styleIntent: { registerId: "zurich-constructive" },
    creativeAssetGenerator: surface.generator,
  }, {
    runAgent: async (context) => {
      for (const name of [
        "generate_illustration", "generate_cinemagraph", "generate_ascii_motion", "generate_ascii_art",
        "add_screen_fx", "add_lens", "add_mirror_hero", "add_interactive_character",
      ]) assert.ok(context.tools.some((candidate) => candidate.name === name), `missing ${name}`);
      await tool(context.tools, "commitStyleChoice").execute("style-1", { registerId: "zurich-constructive" });
      const generated = await tool(context.tools, "generate_illustration").execute("generate-1", {
        subject: "indexed research landscape",
        alt: "An abstract indexed landscape representing linked research evidence",
      });
      const asset = (generated.details as { asset: { id: string } }).asset;
      assert.match(JSON.stringify(generated), new RegExp(asset.id));
      assert.doesNotMatch(JSON.stringify(generated), /<svg|data:image/);
      await tool(context.tools, "bindAsset").execute("bind-1", {
        nodeId: "hero_main",
        slot: "media",
        binding: { assetId: asset.id, alt: "An abstract indexed landscape representing linked research evidence" },
      });
      const backgroundResult = await tool(context.tools, "add_screen_fx").execute("generate-2", {
        subject: "research signal field",
        alt: "Decorative research signal field",
        effect: "scanlines",
      });
      const background = (backgroundResult.details as { asset: { id: string } }).asset;
      const backgroundBinding = await tool(context.tools, "bindAsset").execute("bind-2", {
        nodeId: "hero_main",
        slot: "background",
        binding: {
          assetId: background.id,
          presentation: { fit: "cover", focalPoint: { x: 64, y: 38 }, scrim: "strong", blendMode: "multiply" },
        },
      });
      assert.equal((backgroundBinding.details as { accepted?: boolean }).accepted, true, JSON.stringify(backgroundBinding));
      return { summary: "Created and bound a governed illustration.", toolCalls: [] };
    },
  });
  assert.equal(surface.assets.length, 2);
  assert.equal(result.document.nodes[1]?.bindings?.assets?.media?.assetId, surface.assets[0]?.id);
  assert.equal(result.document.nodes[1]?.bindings?.assets?.background?.assetId, surface.assets[1]?.id);
  const rendered = renderPageDocument(result.document, designSystem, { assets: surface.assets });
  assert.equal(rendered.ok, true, rendered.ok ? undefined : JSON.stringify(rendered.diagnostics));
  if (rendered.ok) {
    assert.match(rendered.rendered.html, /data:image\/svg\+xml;base64,/);
    assert.match(rendered.rendered.html, /class="asa-v7-background-media"/);
    assert.match(rendered.rendered.html, /data-asa-scrim="strong"/);
    assert.match(rendered.rendered.html, /--asa-media-x:64%/);
  }
  const pending = surface.assets.map((asset, index) => index === 0 ? { ...asset, lifecycle: "pending" as const } : asset);
  const rejected = renderPageDocument(result.document, designSystem, { assets: pending });
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.ok(rejected.diagnostics.some((item) => item.code === "V7_ASSET_UNAVAILABLE" && /pending/.test(item.message)));
});

test("long local illustration labels wrap inside the immutable SVG field and refresh stably", async () => {
  const archetype = getArchetype("art-deco-luxe");
  assert.ok(archetype);
  const designSystem = resolveDesignSystem(archetype, { id: "creative_long_label", prompt: "Ceremonial public records" });
  const surface = createLocalCreativeAssetSurface(designSystem);
  const declared = await surface.generator.generate({
    capability: "generate_illustration",
    subject: "Ceremonial gold filigree frame around a civic ledger and street lamp",
    alt: "A ceremonial civic ledger",
  });
  const generated = surface.assets.find((asset) => asset.id === declared.id);
  assert.ok(generated);
  const svg = Buffer.from(generated.src.split(",")[1]!, "base64").toString("utf8");
  assert.equal((svg.match(/<text /g) ?? []).length, 2);
  assert.match(svg, /font-size="30"/);
  const refreshed = await refreshLocalCreativeAssets(designSystem, [generated]);
  assert.equal(refreshed[0]?.id, generated.id);
  assert.equal(refreshed[0]?.src, generated.src);
  assert.equal(refreshed[0]?.provenance?.sourceDigest, generated.provenance?.sourceDigest);
});

test("provider-free Bench workspace implements all eight bounded capabilities", async () => {
  const archetype = getArchetype("swiss-modernist");
  assert.ok(archetype);
  const designSystem = resolveDesignSystem(archetype, { id: "bench_eight", prompt: "Bench coverage" });
  const surface = createLocalCreativeAssetSurface(designSystem, 8);
  const capabilities = [
    "generate_illustration", "generate_cinemagraph", "generate_ascii_motion", "generate_ascii_art",
    "add_screen_fx", "add_lens", "add_mirror_hero", "add_interactive_character",
  ] as const;
  for (const capability of capabilities) {
    const result = await surface.generator.generate({ capability, subject: `${capability} subject`, alt: `${capability} alternative` });
    assert.equal(result.lifecycle, "authored-fallback");
  }
  assert.equal(surface.assets.length, 8);
  assert.equal(new Set(surface.assets.map((asset) => asset.id)).size, 8);
  assert.ok(surface.assets.every((asset) => asset.provenance?.capability && capabilities.includes(asset.provenance.capability as typeof capabilities[number])));
  assert.ok(surface.assets.every((asset) => !/<script|<iframe/i.test(Buffer.from(asset.src.split(",")[1]!, "base64").toString("utf8"))));
});

test("every provider-free capability carries deterministic asset-internal glyph bounds", () => {
  const archetype = getArchetype("brutalist-maximalist");
  assert.ok(archetype);
  const designSystem = resolveDesignSystem(archetype, { id: "bench_glyph_bounds", prompt: "Long-form asset labels" });
  const capabilities = [
    "generate_illustration", "generate_cinemagraph", "generate_ascii_motion", "generate_ascii_art",
    "add_screen_fx", "add_lens", "add_mirror_hero", "add_interactive_character",
  ] as const;
  for (const capability of capabilities) {
    const compiled = compileLocalBenchSvg(designSystem, {
      capability,
      subject: "An intentionally long documentary description of distributed trace paths crossing a civic square beneath reflected signal light",
      alt: "Bounded test media",
      ...(capability === "add_screen_fx" ? { effect: "scanlines" as const } : {}),
    });
    const report = inspectCreativeAssetSvgGlyphBounds(compiled.svg);
    assert.deepEqual(report.findings, [], `${capability}: ${JSON.stringify(report.findings)}`);
    assert.equal((compiled.svg.match(/<text\b/g) ?? []).length, (compiled.svg.match(/\btextLength=/g) ?? []).length);
  }
});

test("asset-internal glyph inspector rejects clipped SVG text independent of the page DOM", () => {
  const report = inspectCreativeAssetSvgGlyphBounds(
    '<svg viewBox="0 0 1200 720"><text x="60" y="680" font-size="32" textLength="1500">CLIPPED CAPTION</text></svg>',
  );
  assert.equal(report.findings.length, 1);
  assert.equal(report.findings[0]?.reason, "horizontal-escape");
  const missingContract = inspectCreativeAssetSvgGlyphBounds(
    '<svg viewBox="0 0 1200 720"><text x="60" y="680" font-size="32">UNMEASURED CAPTION</text></svg>',
  );
  assert.equal(missingContract.findings[0]?.reason, "missing-metrics");
});

test("local visual fallbacks express scene and register-specific subject signals", () => {
  const archetype = getArchetype("swiss-modernist");
  assert.ok(archetype);
  const designSystem = resolveDesignSystem(archetype, { id: "bench_scene_semantics", prompt: "Scene semantics" });
  const compile = (capability: "generate_cinemagraph" | "add_lens" | "add_interactive_character", subject: string) =>
    compileLocalBenchSvg(designSystem, { capability, subject, alt: subject }).svg;
  assert.match(compile("generate_cinemagraph", "server room cable traces"), /id="dots"/);
  assert.match(compile("generate_cinemagraph", "distributed causal trace map"), /id="pixels"/);
  assert.match(compile("generate_cinemagraph", "wet neon night street"), /id="sky"/);
  assert.match(compile("generate_cinemagraph", "public square assembly at dusk"), /id="civic-plaza"/);
  assert.match(compile("add_lens", "patent figure with numbered claim callouts"), /id="grid"/);
  assert.match(compile("add_interactive_character", "field guide in a brass conservatory orchard"), /M70 570V90/);
  assert.match(compile("add_interactive_character", "ceremonial guide on a golden noir system map"), /id="deco"/);
});

test("Davinci Bench adapter rejects executable widget output before it enters the workspace", async () => {
  const surface = createDavinciBenchAssetSurface({
    async execute() {
      return {
        kind: "illustration" as const,
        src: "<section><script>unsafe()</script></section>",
        mimeType: "text/html",
        lifecycle: "ready" as const,
        sourceDigest: `sha256:${"a".repeat(64)}`,
      };
    },
  }, "unsafe_widget_test");
  await assert.rejects(
    surface.generator.generate({ capability: "add_interactive_character", subject: "guide", alt: "A guide" }),
    /executable or raw markup/,
  );
  assert.equal(surface.assets.length, 0);
});

test("Davinci Bench registers governed dotLottie animation with a durable poster", async () => {
  const surface = createDavinciBenchAssetSurface({
    async execute() {
      return {
        kind: "animation" as const,
        src: "/v7/assets/orbit-field.lottie",
        mimeType: "application/zip+dotlottie" as const,
        width: 1200,
        height: 720,
        lifecycle: "ready" as const,
        sourceDigest: `sha256:${"b".repeat(64)}`,
        playback: { autoplay: true, loop: true, stateMachineId: "orbit_field" },
        poster: {
          kind: "illustration" as const,
          src: "/v7/assets/orbit-field-poster.webp",
          mimeType: "image/webp",
          width: 1200,
          height: 720,
          sourceDigest: `sha256:${"c".repeat(64)}`,
        },
      };
    },
  }, "dotlottie_workspace", 1);
  const generated = await surface.generator.generate({
    capability: "generate_cinemagraph",
    subject: "orbital research field",
    alt: "Signals orbit a research archive",
  });
  assert.equal(generated.kind, "animation");
  assert.equal(surface.assets.length, 2, "poster is a companion manifest asset, not a second generation");
  const animation = surface.assets.find((asset) => asset.kind === "animation");
  const poster = surface.assets.find((asset) => asset.id === animation?.animation?.posterAssetId);
  assert.ok(animation);
  assert.ok(poster);
  assert.deepEqual(animation.animation, {
    format: "dotlottie",
    posterAssetId: poster.id,
    autoplay: true,
    loop: true,
    reducedMotion: "poster",
    stateMachineId: "orbit_field",
  });

  const document = marketingFixture("swiss-modernist");
  const hero = document.nodes.find((node) => node.component === "Hero")!;
  hero.bindings = { assets: { media: { assetId: animation.id, alt: "Signals orbit a research archive" } } };
  const archetype = getArchetype("swiss-modernist");
  assert.ok(archetype);
  const ds = resolveDesignSystem(archetype, { id: "dotlottie_test", prompt: "Orbital research field" });
  const rendered = renderPageDocument(document, ds, { assets: surface.assets });
  assert.equal(rendered.ok, true, rendered.ok ? undefined : JSON.stringify(rendered.diagnostics));
  if (rendered.ok) {
    assert.match(rendered.rendered.body, /class="asa-v7-bound-media asa-v7-lottie"/);
    assert.match(rendered.rendered.body, /orbit-field-poster\.webp/);
    assert.match(rendered.rendered.body, /<canvas class="asa-v7-lottie-canvas"/);
    assert.doesNotMatch(rendered.rendered.body, /<script/);
  }

  const missingPoster = renderPageDocument(document, ds, { assets: [animation] });
  assert.equal(missingPoster.ok, false);
  if (!missingPoster.ok) assert.ok(missingPoster.diagnostics.some((item) => item.code === "V7_ASSET_UNAVAILABLE"));
  const remoteAnimation = renderPageDocument(document, ds, {
    assets: surface.assets.map((asset) => asset.kind === "animation" ? { ...asset, src: "https://cdn.example/orbit.lottie" } : asset),
  });
  assert.equal(remoteAnimation.ok, false);
  if (!remoteAnimation.ok) assert.ok(remoteAnimation.diagnostics.some((item) => /animation metadata/.test(item.message)));

  await assert.rejects(
    surface.generator.generate({ capability: "generate_cinemagraph", subject: "second field", alt: "Second field" }),
    /asset budget of 1/,
  );

  const remote = createDavinciBenchAssetSurface({
    async execute() {
      return {
        kind: "animation" as const,
        src: "https://cdn.example/orbit.lottie",
        mimeType: "application/zip+dotlottie" as const,
        width: 1200,
        height: 720,
        lifecycle: "ready" as const,
        sourceDigest: `sha256:${"d".repeat(64)}`,
        playback: { autoplay: true, loop: true },
        poster: {
          kind: "image" as const,
          src: "/v7/assets/orbit-poster.webp",
          mimeType: "image/webp",
          width: 1200,
          height: 720,
          sourceDigest: `sha256:${"e".repeat(64)}`,
        },
      };
    },
  }, "remote_dotlottie_workspace");
  await assert.rejects(
    remote.generator.generate({ capability: "generate_cinemagraph", subject: "remote field", alt: "Remote field" }),
    /governed dotLottie contract/,
  );
  assert.equal(remote.assets.length, 0);
});

test("Image is a semantic foreground primitive and fails closed without its required asset", () => {
  const document = marketingFixture("swiss-modernist");
  document.nodes.push({
    id: "image_required_test",
    component: "Image",
    componentVersion: 1,
    variant: "portrait",
    props: { caption: "Evidence portrait" },
  });
  const missing = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(missing.ok, false);
  assert.ok(missing.diagnostics.some((item) => item.code === "V7_ASSET_SLOT_REQUIRED"));
  document.nodes.at(-1)!.bindings = { assets: { media: {
    assetId: "asset_portrait",
    alt: "Portrait evidence",
    presentation: { fit: "contain", focalPoint: { x: 50, y: 24 }, loading: "lazy" },
  } } };
  const bound = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(bound.ok, true, JSON.stringify(bound.diagnostics));
});
