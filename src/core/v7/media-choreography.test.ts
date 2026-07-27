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
