import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToString } from "preact-render-to-string";
import { createDefaultArtistryIntent } from "./artistry.js";
import { compilePageDocument } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import {
  creativeCapabilitySemantics,
  inferV7MediaSemantics,
  mediaCompatibilityError,
  resolveRegisterMediaRecipe,
} from "./media-choreography.js";
import { getArchetypeProfile } from "./profiles.js";
import { resolveStyleCommitment } from "./registers.js";
import { createPageVNode, validateRenderableAssets, type RenderableV7Asset } from "./renderer-preact.js";

test("every register exposes bounded media choreography consistent with its axis vocabulary", () => {
  for (const archetypeId of ["swiss-modernist", "brutalist-maximalist", "art-deco-luxe", "technical-blueprint", "solarpunk", "living-poster"]) {
    const profile = getArchetypeProfile(archetypeId)!;
    for (const register of profile.registers) {
      assert.deepEqual(register.mediaRecipe.allowedModes, register.allowedAxes.mediaMode);
      assert.ok(register.mediaRecipe.allowedModes.includes(register.mediaRecipe.preferredMode));
      assert.ok(register.mediaRecipe.preferredForegroundRoles.includes("evidence"));
      assert.ok(register.mediaRecipe.preferredBackgroundRoles.includes("atmosphere"));
    }
  }
  assert.equal(getArchetypeProfile("brutalist-maximalist")!.registers.find((item) => item.id === "newsprint")!.mediaRecipe.treatment, "halftone");
  assert.equal(getArchetypeProfile("technical-blueprint")!.registers[0]!.mediaRecipe.treatment, "blueprint");
  assert.equal(getArchetypeProfile("solarpunk")!.registers[0]!.mediaRecipe.treatment, "botanical");
  const revival = getArchetypeProfile("swiss-modernist")!.registers.find((item) => item.id === "contemporary-revival")!;
  assert.equal(resolveRegisterMediaRecipe(revival.mediaRecipe, "photographic").foregroundFit, "cover");
});

test("provider-free semantic classification distinguishes subject role from visual mode", () => {
  assert.deepEqual(inferV7MediaSemantics("Product dashboard screenshot", "image"), { visualMode: "data", role: "product" });
  assert.deepEqual(inferV7MediaSemantics("Painted atmospheric background", "illustration"), { visualMode: "illustrative", role: "atmosphere" });
  assert.deepEqual(creativeCapabilitySemantics("generate_ascii_motion"), { visualMode: "typographic", role: "diagram" });
  assert.deepEqual(creativeCapabilitySemantics("add_screen_fx"), { visualMode: "geometric", role: "texture" });
});

test("register compatibility rejects the wrong media mode and semantic slot role", () => {
  const basel = getArchetypeProfile("swiss-modernist")!.registers.find((item) => item.id === "basel-severe")!;
  assert.equal(mediaCompatibilityError(basel.mediaRecipe, { visualMode: "photographic", role: "evidence" }, "media")?.code, "V7_ASSET_MODE_INVALID");
  const corporate = getArchetypeProfile("swiss-modernist")!.registers.find((item) => item.id === "corporate-international")!;
  assert.equal(mediaCompatibilityError(corporate.mediaRecipe, { visualMode: "photographic", role: "texture" }, "media")?.code, "V7_ASSET_ROLE_INVALID");
  assert.equal(mediaCompatibilityError(corporate.mediaRecipe, { visualMode: "photographic", role: "texture" }, "background"), undefined);
});

test("release validation enforces semantic compatibility and SSR exposes the resolved register treatment", () => {
  const document = marketingFixture("brutalist-maximalist");
  const profile = getArchetypeProfile("brutalist-maximalist")!;
  const newsprint = profile.registers.find((item) => item.id === "newsprint")!;
  document.style = resolveStyleCommitment(newsprint);
  document.artistry = createDefaultArtistryIntent("brutalist-maximalist", document.nodes, newsprint.id);
  document.nodes.find((node) => node.component === "Hero")!.bindings = {
    assets: { media: { assetId: "asset_photo", alt: "A field report photograph" } },
  };
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const photo: RenderableV7Asset = {
    id: "asset_photo",
    kind: "image",
    src: "data:image/webp;base64,AAAA",
    semantics: { visualMode: "photographic", role: "evidence" },
  };
  assert.deepEqual(validateRenderableAssets(compiled.page!, [photo]).filter((item) => item.severity === "error"), []);
  const html = renderToString(createPageVNode(compiled.page!, [photo]));
  assert.match(html, /data-asa-media-treatment="halftone"/);
  assert.match(html, /--asa-register-media-foreground-fit:cover/);

  photo.semantics = { visualMode: "geometric", role: "evidence" };
  assert.ok(validateRenderableAssets(compiled.page!, [photo]).some((item) => item.code === "V7_ASSET_MODE_INVALID"));
});

test("a lumen material plate covers its frame even where the register recipe says contain", () => {
  const document = marketingFixture("dimensional-chrome");
  const profile = getArchetypeProfile("dimensional-chrome")!;
  const foundry = profile.registers.find((item) => item.id === "chrome-foundry")!;
  assert.equal(foundry.mediaRecipe.foregroundFit, "contain", "the fixture register must default to contain for this test to bite");
  document.style = resolveStyleCommitment(foundry);
  document.artistry = createDefaultArtistryIntent("dimensional-chrome", document.nodes, foundry.id);
  document.nodes.find((node) => node.component === "Hero")!.bindings = {
    assets: { media: { assetId: "asset_lumen_field", alt: "Molten poured metal in the page palette" } },
  };
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const plate: RenderableV7Asset = {
    id: "asset_lumen_field",
    kind: "image",
    src: "data:image/webp;base64,AAAA",
    provenance: { origin: "lumen", sourceDigest: `sha256:${"ab".repeat(32)}` },
  };
  assert.deepEqual(validateRenderableAssets(compiled.page!, [plate]).filter((item) => item.severity === "error"), [],
    "lumen provenance must pass the renderer's projection-provenance validator");
  const html = renderToString(createPageVNode(compiled.page!, [plate]));
  assert.match(html, /--asa-register-media-foreground-fit:contain/);
  assert.match(html, /object-fit:cover/, "the crop-safe plate must override the diagram default inline");

  // A diagram-grade asset keeps the register's contain: no inline fit appears.
  const diagram: RenderableV7Asset = { ...plate, provenance: { origin: "v7-local-creative", sourceDigest: "sha256:abc" } };
  assert.doesNotMatch(renderToString(createPageVNode(compiled.page!, [diagram])), /object-fit:cover/);
});

/**
 * Fit is a property of the asset, not of the page. The register recipe derives one fit for the whole
 * page from its media MODE, which is right for a page of diagrams and wrong for the photograph in its
 * hero — r6 named a letterboxed hero plate and, on another page, a badly cropped scene: the same
 * defect from both directions. What decides is whether a crop destroys information (a chart, a
 * blueprint, a typographic plate) or a letterbox invents dead bars (a photograph, an illustration, a
 * material field). The lumen carve-out above was the first case of this rule; these are the rest.
 */
test("object-fit follows the asset's own semantics, and an authored fit still outranks both", () => {
  const document = marketingFixture("dimensional-chrome");
  const profile = getArchetypeProfile("dimensional-chrome")!;
  const foundry = profile.registers.find((item) => item.id === "chrome-foundry")!;
  assert.equal(foundry.mediaRecipe.foregroundFit, "contain", "the fixture register must default to contain for this test to bite");
  document.style = resolveStyleCommitment(foundry);
  document.artistry = createDefaultArtistryIntent("dimensional-chrome", document.nodes, foundry.id);
  const hero = document.nodes.find((node) => node.component === "Hero")!;
  hero.bindings = { assets: { media: { assetId: "asset_media", alt: "Poured metal cooling on the floor" } } };
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));

  const base: RenderableV7Asset = { id: "asset_media", kind: "image", src: "data:image/webp;base64,AAAA" };
  const fitOf = (asset: RenderableV7Asset): string | undefined =>
    /object-fit:(\w+)/.exec(renderToString(createPageVNode(compiled.page!, [asset])))?.[1];

  // A continuous field must never be barred inside its frame.
  for (const visualMode of ["photographic", "illustrative", "geometric"] as const) {
    assert.equal(fitOf({ ...base, semantics: { visualMode, role: "hero" } }), "cover", `${visualMode} must cover`);
  }
  // Something that carries its own bounds must never be cropped, whatever the page mode says.
  assert.equal(fitOf({ ...base, semantics: { visualMode: "data", role: "evidence" } }), "contain", "a chart is contained");
  assert.equal(fitOf({ ...base, semantics: { visualMode: "photographic", role: "diagram" } }), "contain", "a diagram is contained even when it is a photograph of one");
  // Nothing is derived for an asset the engine cannot classify — the register still decides those.
  assert.equal(fitOf({ ...base, provenance: { origin: "v7-local-creative", sourceDigest: "sha256:abc" } }), undefined);
  // Stock photography is photographic by provenance even before anything classifies it.
  assert.equal(fitOf({ ...base, provenance: { origin: "pexels", sourceDigest: "sha256:abc" } }), "cover");
  // An author who states a fit has decided; nothing derived may overrule it.
  hero.bindings = { assets: { media: { assetId: "asset_media", alt: "Poured metal", presentation: { fit: "contain" } } } };
  const authored = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(authored.ok, true, JSON.stringify(authored.diagnostics));
  assert.match(
    renderToString(createPageVNode(authored.page!, [{ ...base, semantics: { visualMode: "photographic", role: "hero" } }])),
    /object-fit:contain/,
  );
});

/**
 * The other half of the same defect: a frame whose shape is fixed and whose asset's shape was never
 * consulted. The height floors (18rem on a media frame, 8rem on an image frame) exist to give an
 * unbound placeholder presence; against a real asset shorter than the floor they open a band of
 * frame background under the picture, which reads as a letterbox no matter what object-fit says.
 * A frame carrying its asset's own proportion cannot do that — and outside the proportion band it
 * declines, because a hairline panorama would deform the section instead of fitting into it.
 */
test("a media frame takes its asset's proportion, inside a band, and nothing else", () => {
  const document = marketingFixture("swiss-modernist");
  document.nodes.find((node) => node.component === "Hero")!.bindings = {
    assets: { media: { assetId: "asset_media", alt: "A field photograph" } },
  };
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const frame = (asset: Partial<RenderableV7Asset>): string | undefined => {
    const html = renderToString(createPageVNode(compiled.page!, [{
      id: "asset_media", kind: "image", src: "data:image/webp;base64,AAAA",
      semantics: { visualMode: "photographic", role: "hero" }, ...asset,
    }]));
    return /data-asa-media-ratio="([\d.]+)"/.exec(html)?.[1];
  };

  assert.equal(frame({ width: 1600, height: 900 }), "1.778", "a 16:9 plate shapes its frame");
  assert.equal(frame({ width: 1000, height: 1500 }), "0.667", "a 2:3 portrait is still a section-sized shape");
  assert.equal(frame({ width: 900, height: 1600 }), undefined, "9:16 is outside the band — the frame keeps its own shape");
  assert.equal(frame({ width: 2400, height: 600 }), undefined, "4:1 is outside the band");
  assert.equal(frame({ width: 1000, height: 1000 }), "1", "a square is inside the band");
  assert.equal(frame({}), undefined, "an asset with no intrinsic size cannot shape anything");
  assert.equal(frame({ width: 1600, height: 0 }), undefined, "a degenerate size is not a proportion");

  // The ratio must reach CSS as a custom property, or the attribute is decoration.
  const html = renderToString(createPageVNode(compiled.page!, [{
    id: "asset_media", kind: "image", src: "data:image/webp;base64,AAAA", width: 1600, height: 900,
    semantics: { visualMode: "photographic", role: "hero" },
  }]));
  assert.match(html, /--asa-v7-media-ratio:1\.778/);
});
