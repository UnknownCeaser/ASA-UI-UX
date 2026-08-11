import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { ARCHETYPE_PROFILES } from "../src/core/v7/profiles.js";
import { createFallbackIntentPlan } from "../src/core/v7/intent.js";
import { createPageSeedDocument } from "../src/core/v7/seed.js";
import { resolveStyleCommitment } from "../src/core/v7/registers.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import { renderCompiledPage, type RenderableV7Asset } from "../src/core/v7/renderer-preact.js";
import { compileRasterImage } from "../src/core/assets/raster-image.js";
import type { ArchetypeRegister, PageDocument, PageNode, V7MediaRole } from "../src/core/v7/contracts.js";
import { computeV7VisualDigest, orderedV7ReviewEvidencePaths } from "../src/core/v7/review-evidence.js";
import { captureVisualCandidatesOffline, inspectVisualCandidatesOffline, type V7VisualCandidate } from "../src/core/v7/visual-evidence.js";
import { createV7BlindedAssignment, type V7ReviewEvidenceView, type V7StudyItem } from "../src/core/v7/calibration-study.js";
import { deriveDeterministicAssets, materializeBoundAssets } from "../src/core/v7/asset-catalog.js";
import { LumenPictureService } from "../src/core/assets/lumen-picture-service.js";
import type { IntentPlan } from "../src/core/v7/contracts.js";
import type { DesignSystem } from "../src/core/design-system/types.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function digest(value: string | Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

const MEDIA_MATRIX_REGISTERS = [
  "1963-art-department",
  "zurich-constructive",
  "gray-lady",
  "agit-constructivist",
  "net-art",
  "a24-hushed",
  "patent-figure",
  "ghibli-pastoral",
  "gatsby-maximal",
  "street-neon",
] as const;

function mediaMatrixEnabled(): boolean {
  return ["true", "all"].includes(option("media-matrix") ?? "");
}

function exhaustiveMediaMatrixEnabled(): boolean {
  return option("media-matrix") === "all";
}

const mechanicalOnly = option("mechanical-only") === "true";

function drawMediaFixture(register: ArchetypeRegister, pageKind: "marketing" | "editorial", variant: "hero" | "evidence"): Buffer {
  const width = 1600;
  const height = 1000;
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  const palettes: Record<string, [string, string, string, string]> = {
    neutral: ["#e9dfcc", "#17202a", "#cb4937", "#76939b"],
    geometric: ["#f0eadc", "#101820", "#df1b12", "#2763a8"],
    halftone: ["#e8e0cf", "#171513", "#a71919", "#81796c"],
    duotone: ["#ead8bb", "#18100d", "#dc2b1f", "#c7a632"],
    dither: ["#d7d7d7", "#111111", "#0057ff", "#df2ad0"],
    cinematic: ["#13171d", "#eee6d4", "#b66a32", "#344967"],
    blueprint: ["#0c3152", "#e9f4f2", "#65a6bd", "#163f62"],
    botanical: ["#e8ead8", "#193b2c", "#e39a39", "#76a568"],
    ornamental: ["#17130f", "#e8d5a8", "#b78b36", "#49362b"],
    signal: ["#080a12", "#edf8ff", "#ff1f8f", "#00d9ff"],
  };
  const [background, foreground, accent, muted] = palettes[register.mediaRecipe.treatment] ?? palettes.neutral!;
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  context.fillStyle = muted;
  context.fillRect(0, variant === "hero" ? 620 : 700, width, height);
  context.strokeStyle = foreground;
  context.lineWidth = 6;
  for (let index = 0; index <= 12; index += 1) {
    const x = index * (width / 12);
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let index = 0; index <= 8; index += 1) {
    const y = index * (height / 8);
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  if (register.mediaRecipe.treatment === "botanical") {
    context.lineWidth = 22;
    for (let index = 0; index < 7; index += 1) {
      const x = 170 + index * 215;
      context.strokeStyle = index % 2 ? accent : foreground;
      context.beginPath();
      context.moveTo(x, 880);
      context.bezierCurveTo(x - 120, 680, x + 140, 420, x + (index % 2 ? -70 : 80), 120);
      context.stroke();
      context.fillStyle = index % 2 ? accent : muted;
      context.beginPath();
      context.ellipse(x - 45, 480, 100, 48, -.5, 0, Math.PI * 2);
      context.fill();
    }
  } else {
    context.fillStyle = accent;
    context.beginPath();
    context.arc(variant === "hero" ? 1130 : 480, pageKind === "marketing" ? 320 : 410, variant === "hero" ? 230 : 180, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = foreground;
    context.fillRect(variant === "hero" ? 120 : 760, variant === "hero" ? 120 : 160, variant === "hero" ? 610 : 690, variant === "hero" ? 360 : 430);
    context.fillStyle = background;
    context.fillRect(variant === "hero" ? 170 : 810, variant === "hero" ? 170 : 210, variant === "hero" ? 510 : 590, variant === "hero" ? 260 : 330);
  }
  return canvas.encodeSync("png");
}

async function mediaFixtureAsset(
  register: ArchetypeRegister,
  pageKind: "marketing" | "editorial",
  variant: "hero" | "evidence",
  candidateId: string,
): Promise<RenderableV7Asset> {
  const compiled = await compileRasterImage(drawMediaFixture(register, pageKind, variant), { declaredMimeType: "image/png" });
  const derivative = compiled.derivatives.at(-1)!;
  const role: V7MediaRole = variant === "hero" ? "hero" : "evidence";
  return {
    id: `asset_${candidateId.replace(/[^A-Za-z0-9_-]/g, "_")}_${variant}`.slice(0, 128),
    kind: "image",
    src: `data:image/webp;base64,${derivative.bytes.toString("base64")}`,
    mimeType: "image/webp",
    width: derivative.width,
    height: derivative.height,
    lifecycle: "ready",
    semantics: { visualMode: register.mediaRecipe.preferredMode, role },
    provenance: { origin: "v7-raster-ingest", sourceDigest: compiled.sourceDigest },
  };
}

/**
 * Every unbound media slot on a review board reads as a hatched placeholder — round v3 scored every
 * page down for it ("no visual in a visual essay"). Provider-free packets bind the deterministic
 * bench-local illustrations instead: brief-derived, digest-stable, zero API, and graded for exactly
 * these evidence sections.
 */
let lumenSingleton: LumenPictureService | undefined;
const lumenService = () => (lumenSingleton ??= new LumenPictureService());

async function bindPacketEvidence(document: PageDocument, plan: IntentPlan, ds: DesignSystem, cellId: string, registerId: string): Promise<RenderableV7Asset[]> {
  const targets: PageNode[] = [];
  for (const node of document.nodes) {
    if (node.component === "MediaSection" && !node.bindings?.assets?.media) targets.push(node);
    if (node.component === "Gallery") for (const child of node.slots?.items ?? []) {
      if (child.component === "MediaSection" && !child.bindings?.assets?.media) targets.push(child);
    }
  }
  if (targets.length === 0) return [];
  const planned = await deriveDeterministicAssets({ cellId, archetypeId: document.identity.archetypeId, registerId, designSystem: ds, intent: plan });
  // Lumen plates lead: seeded per cell, so every page carries its own generative material. Bench
  // illustrations are the degrade path (the catalog discipline: shrink, never fail).
  const preferred = [...planned].sort((a, b) => Number(b.source.provider === "lumen") - Number(a.source.provider === "lumen"));
  let materialized: RenderableV7Asset[];
  try {
    materialized = await materializeBoundAssets({
      manifest: { schemaVersion: 1, cellId, assets: preferred },
      boundIds: new Set(preferred.map((entry) => entry.asset.id)),
      assetsDir: ".",
      lumenService,
    });
  } catch {
    materialized = preferred.flatMap((entry) => entry.source.provider === "bench-local" ? [entry.source.renderable] : []);
  }
  const altById = new Map(preferred.map((entry) => [entry.asset.id, entry.asset.description.split(" — ")[0]!.slice(0, 480)]));
  const pool = materialized.filter((asset) => altById.has(asset.id));
  if (pool.length === 0) return [];
  const used = new Map<string, RenderableV7Asset>();
  targets.forEach((node, index) => {
    const asset = pool[index % pool.length]!;
    node.bindings ??= {};
    node.bindings.assets ??= {};
    node.bindings.assets.media = { assetId: asset.id, alt: altById.get(asset.id)! };
    used.set(asset.id, asset);
  });
  return [...used.values()];
}

function bindMediaMatrix(document: PageDocument, hero: RenderableV7Asset, evidence: RenderableV7Asset): void {
  const opening = document.nodes.find((node) => node.component === (document.kind === "marketing" ? "Hero" : "EditorialMasthead"));
  assert.ok(opening, `${document.id} lacks its opening media target.`);
  opening.bindings ??= {};
  opening.bindings.assets ??= {};
  if (document.kind === "marketing") {
    opening.bindings.assets.media = { assetId: hero.id, alt: "A governed visual field composed for the selected register" };
  } else {
    opening.bindings.assets.background = {
      assetId: hero.id,
      presentation: { fit: "cover", scrim: "strong", loading: "eager" },
    };
  }
  const openingIndex = document.nodes.indexOf(opening);
  const evidenceNode: PageNode = {
    id: "media_evidence",
    component: "Image",
    componentVersion: 1,
    variant: document.style.axes.mediaMode === "photographic" ? "full-bleed" : "inline",
    props: { caption: "Material evidence / register projection", credit: "ASA local media matrix" },
    bindings: { assets: { media: {
      assetId: evidence.id,
      alt: "A second governed visual field testing below-fold media treatment",
      presentation: { loading: "lazy" },
    } } },
  };
  document.nodes.splice(openingIndex + 1, 0, evidenceNode);
}

const SHARED_PLANS = [
  createFallbackIntentPlan("Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial."),
  createFallbackIntentPlan("Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article."),
] as const;

/**
 * Distinct briefs, one pair per register, for `--briefs=per-register`.
 *
 * The default corpus renders EVERY register against the same two prompts, so every marketing page in
 * a family board carries identical headlines and identical feature copy by construction. Two blinded
 * reviewers independently read that repetition as genericity ("reused the skeleton and feature-card
 * copy almost verbatim"), which means the metric may be measuring the harness rather than the engine.
 * This pool exists to test that.
 *
 * Deliberately NOT matched to register themes: briefs are assigned by a stable hash of the register
 * id, because hand-pairing a foundry brief to the foundry register would smuggle "content tailored to
 * identity" into a test that is only supposed to vary "content distinct from siblings".
 */
const BRIEF_POOL: readonly (readonly [string, string])[] = [
  ["Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.",
   "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article."],
  ["Create a marketing site for Kiln & Ash, a small-batch ceramics studio selling tableware, running weekend workshops, and taking commissions.",
   "Publish an editorial journal for The Slow Harvest with seasonal growers' notes, a photo essay, and one long feature on soil recovery."],
  ["Create a marketing site for Meridian Transit, a regional rail operator showing routes, live service status, and season ticket options.",
   "Publish an editorial publication for Harbour Quarterly with shipping histories, an archival photo feature, and a lead essay on port towns."],
  ["Create a marketing site for Foldspace, a desk-booking tool with floor maps, team schedules, and a free pilot.",
   "Publish an editorial journal for Night Shift with worker interviews, a documentary photo sequence, and one long-form profile."],
  ["Create a marketing site for Verdant Labs, a soil-testing service offering mail-in kits, nutrient reports, and agronomist consultations.",
   "Publish an editorial magazine for Fathom with deep-sea station reports, an instrument catalogue, and a lead survey feature."],
  ["Create a marketing site for Paper Router, a print-on-demand bindery for zines, offering paper stocks, run sizes, and instant quotes.",
   "Publish an editorial publication for The Standard Measure with metrology histories, a diagram portfolio, and a feature on calibration labs."],
  ["Create a marketing site for Halcyon Audio, a repair shop restoring vintage amplifiers, with service tiers, turnaround times, and booking.",
   "Publish an editorial journal for Common Hours with public-library essays, a reading-room photo series, and a lead investigation."],
  ["Create a marketing site for Ridgeline Supply, an outfitter renting alpine gear, with kit lists, seasonal availability, and route guides.",
   "Publish an editorial magazine for The Long Count with census field notes, a data-figure portfolio, and one feature on undercounted communities."],
];

function briefIndexFor(registerId: string): number {
  // Stable, arbitrary, reproducible — never thematic.
  let hash = 0;
  for (const char of registerId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % BRIEF_POOL.length;
}

const perRegisterBriefs = option("briefs") === "per-register";
const plansFor = (registerId: string) => perRegisterBriefs
  ? BRIEF_POOL[briefIndexFor(registerId)]!.map((prompt) => createFallbackIntentPlan(prompt))
  : SHARED_PLANS;

const requestedArchetypes = option("archetypes")?.split(",").map((item) => item.trim()).filter(Boolean);
const selectedProfiles = requestedArchetypes
  ? requestedArchetypes.map((archetypeId) => {
      const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.archetypeId === archetypeId);
      if (!profile) throw new Error(`Unknown --archetypes value: ${archetypeId}`);
      return profile;
    })
  : [...ARCHETYPE_PROFILES];
if (selectedProfiles.length === 0) throw new Error("--archetypes must select at least one family.");
const requestedRegisters = new Set((option("registers")?.split(",").map((item) => item.trim()).filter(Boolean)
  ?? (mediaMatrixEnabled() && !exhaustiveMediaMatrixEnabled() ? [...MEDIA_MATRIX_REGISTERS] : [])));
const registersFor = (profile: (typeof ARCHETYPE_PROFILES)[number]) => requestedRegisters.size > 0
  ? profile.registers.filter((register) => requestedRegisters.has(register.id))
  : profile.registers;
const selectedRegisterIds = new Set(selectedProfiles.flatMap((profile) => registersFor(profile).map((register) => register.id)));
for (const registerId of requestedRegisters) {
  if (!selectedRegisterIds.has(registerId)) throw new Error(`Unknown or archetype-filtered --registers value: ${registerId}`);
}
const activeProfiles = selectedProfiles.filter((profile) => registersFor(profile).length > 0);
const expectedDocuments = activeProfiles.reduce((total, profile) => total + registersFor(profile).length * SHARED_PLANS.length, 0);
if (mediaMatrixEnabled() && !option("registers") && !option("archetypes")) {
  const treatments = activeProfiles.flatMap((profile) => registersFor(profile).map((register) => register.mediaRecipe.treatment));
  assert.deepEqual([...new Set(treatments)].sort(), ["blueprint", "botanical", "cinematic", "dither", "duotone", "geometric", "halftone", "neutral", "ornamental", "signal"]);
}

const candidates: V7VisualCandidate[] = [];
const candidateHtml = new Map<string, string>();
const studyItems: V7StudyItem[] = [];
const compileReport: Array<Record<string, unknown>> = [];
for (const profile of activeProfiles) {
  const archetype = getArchetype(profile.archetypeId);
  assert.ok(archetype, `${profile.archetypeId} archetype is unavailable`);
  for (const register of registersFor(profile)) {
    for (const plan of plansFor(register.id)) {
      assert.ok(plan.pageKind === "marketing" || plan.pageKind === "editorial");
      const id = `${register.id}-${plan.pageKind}`;
      const ds = resolveDesignSystem(archetype, { id: `ds_smoke_${id}`, prompt: register.description });
      const document = createPageSeedDocument(plan, { archetypeId: profile.archetypeId, designSystemId: ds.meta.id, version: 1 }, resolveStyleCommitment(register));
      const assets = mediaMatrixEnabled()
        ? await Promise.all([
            mediaFixtureAsset(register, plan.pageKind, "hero", id),
            mediaFixtureAsset(register, plan.pageKind, "evidence", id),
          ])
        : [];
      if (assets.length === 2) bindMediaMatrix(document, assets[0]!, assets[1]!);
      const benchAssets = await bindPacketEvidence(document, plan, ds, id, register.id);
      const compiled = compilePageDocument(document, { ...(ds.layout ? { layoutStructure: ds.layout } : {}) });
      assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("; "));
      assert.ok(compiled.page);
      const rendered = renderCompiledPage(compiled.page, ds, [...assets, ...benchAssets]);
      assert.match(rendered.body, new RegExp(`data-asa-register="${register.id}"`));
      assert.doesNotMatch(rendered.html, /javascript:|<script/i);
      candidates.push({
        candidateId: id,
        archetypeId: profile.archetypeId,
        registerId: register.id,
        html: rendered.html,
        staticAssessment: compiled.page.distinctiveness,
        verifierRubric: register.verifierRubric,
      });
      candidateHtml.set(id, rendered.html);
      compileReport.push({
        id,
        archetypeId: profile.archetypeId,
        registerId: register.id,
        pageKind: plan.pageKind,
        compositionFingerprint: compiled.page.distinctiveness.compositionFingerprint,
        ...(mediaMatrixEnabled() ? {
          mediaTreatment: compiled.page.registerMedia.treatment,
          mediaMode: compiled.page.registerMedia.preferredMode,
          mediaAssetIds: assets.map((asset) => asset.id),
        } : {}),
      });
    }
  }
}

await lumenSingleton?.dispose();

assert.equal(candidates.length, expectedDocuments);
const captured = mechanicalOnly
  ? await inspectVisualCandidatesOffline(candidates)
  : await captureVisualCandidatesOffline(candidates);
assert.equal(captured.length, expectedDocuments);
assert.ok(captured.every((candidate) => candidate.captures.length === 3));

const outputDirectory = resolve(option("output") ?? (exhaustiveMediaMatrixEnabled()
  ? "output/v7-media-choreography-projection-all-v1"
  : mediaMatrixEnabled()
  ? "output/v7-media-choreography-canary-v1"
  : "output/v7-register-canary"));
await mkdir(outputDirectory, { recursive: true });
const batchId = option("batch") ?? (exhaustiveMediaMatrixEnabled()
  ? "v7-media-choreography-projection-all-v1"
  : mediaMatrixEnabled()
  ? "v7-media-choreography-canary-v1"
  : "v7-register-canary");
if (!mechanicalOnly) {
for (const candidate of captured) {
  const html = candidateHtml.get(candidate.candidateId)!;
  const htmlPath = join(outputDirectory, `${candidate.candidateId}.html`);
  await writeFile(htmlPath, html, "utf8");
  const capturePaths: string[] = [];
  const reviewEvidence: V7ReviewEvidenceView[] = [];
  for (const capture of candidate.captures) {
    const path = join(outputDirectory, `${candidate.candidateId}-${capture.viewport.id}.png`);
    await writeFile(path, capture.png);
    capturePaths.push(relative(outputDirectory, path));
    reviewEvidence.push({
      id: `viewport:${capture.viewport.id}`,
      label: `${capture.viewport.id[0]!.toUpperCase()}${capture.viewport.id.slice(1)} viewport`,
      kind: "viewport",
      images: [{ path: relative(outputDirectory, path), viewport: capture.viewport.id }],
    });
  }
  const wide = candidate.captures.find((capture) => capture.viewport.id === "wide");
  assert.ok(wide?.fullPagePng, `${candidate.candidateId} lacks wide full-page evidence.`);
  const fullPagePath = join(outputDirectory, `${candidate.candidateId}-wide-full-page.png`);
  await writeFile(fullPagePath, wide.fullPagePng);
  reviewEvidence.push({
    id: "full-page:wide",
    label: "Wide full page",
    kind: "full-page",
    images: [{ path: relative(outputDirectory, fullPagePath), viewport: "wide" }],
  });
  const narrow = candidate.captures.find((capture) => capture.viewport.id === "narrow");
  assert.ok(narrow?.reviewSections && wide.reviewSections, `${candidate.candidateId} lacks section evidence.`);
  const wideSections = new Map(wide.reviewSections.map((section) => [section.nodeId, section]));
  for (const narrowSection of narrow.reviewSections) {
    const wideSection = wideSections.get(narrowSection.nodeId);
    assert.ok(wideSection, `${candidate.candidateId}/${narrowSection.nodeId} lacks a wide section crop.`);
    const narrowPath = join(outputDirectory, `${candidate.candidateId}-section-${narrowSection.nodeId}-narrow.png`);
    const widePath = join(outputDirectory, `${candidate.candidateId}-section-${narrowSection.nodeId}-wide.png`);
    await Promise.all([writeFile(narrowPath, narrowSection.png), writeFile(widePath, wideSection.png)]);
    reviewEvidence.push({
      id: `section:${narrowSection.nodeId}`,
      label: `Section · ${narrowSection.nodeId}`,
      kind: "section",
      nodeId: narrowSection.nodeId,
      images: [
        { path: relative(outputDirectory, narrowPath), viewport: "narrow" },
        { path: relative(outputDirectory, widePath), viewport: "wide" },
      ],
    });
  }
  const item: V7StudyItem = {
    itemId: candidate.candidateId,
    source: "v7-calibration",
    archetypeId: candidate.archetypeId,
    ...(candidate.registerId ? { registerId: candidate.registerId } : {}),
    prompt: plansFor(candidate.registerId ?? "").find((plan) => candidate.candidateId.endsWith(`-${plan.pageKind}`))?.primaryGoal ?? candidate.candidateId,
    previewPath: relative(outputDirectory, htmlPath),
    capturePaths,
    reviewEvidence,
    digest: digest(html),
  };
  const evidenceByPath = new Map<string, Buffer>();
  for (const capture of candidate.captures) {
    evidenceByPath.set(`${candidate.candidateId}-${capture.viewport.id}.png`, capture.png);
  }
  evidenceByPath.set(`${candidate.candidateId}-wide-full-page.png`, wide.fullPagePng);
  for (const capture of [narrow, wide]) {
    for (const section of capture.reviewSections ?? []) {
      evidenceByPath.set(`${candidate.candidateId}-section-${section.nodeId}-${capture.viewport.id}.png`, section.png);
    }
  }
  item.visualDigest = computeV7VisualDigest(orderedV7ReviewEvidencePaths(item).map((path) => {
    const bytes = evidenceByPath.get(path);
    assert.ok(bytes, `Missing in-memory evidence bytes for ${path}.`);
    return bytes;
  }));
  studyItems.push(item);
}
const assignments = ["reviewer-a", "reviewer-b"].map((reviewerId) => createV7BlindedAssignment(batchId, reviewerId, studyItems, {
  includeControls: false,
  sequenceVersion: "register-canary-whole-page-rubric-v3",
}));
await writeFile(join(outputDirectory, "canary-manifest.json"), `${JSON.stringify({
  schemaVersion: 1,
  batchId,
  state: "awaiting-human-review",
  mechanicalGate: "passed",
  externalApiCalls: 0,
  ...(mediaMatrixEnabled() ? { scope: exhaustiveMediaMatrixEnabled() ? "register-media-choreography-exhaustive" : "register-media-choreography", treatments: [...new Set(compileReport.map((item) => item.mediaTreatment).filter(Boolean))] } : {}),
  policy: { releaseWorthyRate: 0.75, archetypeFidelity: 4, signatureLegibility: 4, hierarchyUsability: 3.5, responsiveCoherence: 3.5, maximumGenericity: 2 },
  items: studyItems,
  assignments,
}, null, 2)}\n`, "utf8");
}
await writeFile(join(outputDirectory, "report.json"), `${JSON.stringify({
  batchId,
  status: "passed",
  authority: exhaustiveMediaMatrixEnabled()
    ? "provider-free-exhaustive-register-media-projection"
    : mediaMatrixEnabled()
    ? "provider-free-register-media-choreography-smoke"
    : "provider-free-register-render-smoke",
  scope: mechanicalOnly ? "mechanical-only" : "review-packet",
  externalApiCalls: 0,
  documentCount: candidates.length,
  captureCount: captured.reduce((total, candidate) => total + candidate.captures.length, 0),
  archetypeCount: activeProfiles.length,
  registerCount: [...new Set(compileReport.map((item) => item.registerId))].length,
  ...(mediaMatrixEnabled() ? { mediaTreatments: [...new Set(compileReport.map((item) => item.mediaTreatment).filter(Boolean))] } : {}),
  mechanicalChecks: ["glyph-bounds-v2", "layout-alignment-v1", "overflow", "contrast", "reduced-motion", ...(!mechanicalOnly ? ["whole-page-evidence"] : []), ...(mediaMatrixEnabled() ? ["register-media-choreography"] : [])],
  compileReport,
  captures: captured.flatMap((candidate) => candidate.captures.map((capture) => ({
    candidateId: candidate.candidateId,
    viewport: capture.viewport.id,
    width: capture.viewport.width,
    height: capture.viewport.height,
    glyphBounds: capture.glyphBounds,
    layoutAlignment: capture.layoutAlignment,
  }))),
}, null, 2)}\n`, "utf8");

console.log(JSON.stringify({
  status: "passed",
  authority: exhaustiveMediaMatrixEnabled()
    ? "provider-free-exhaustive-register-media-projection"
    : mediaMatrixEnabled()
    ? "provider-free-register-media-choreography-smoke"
    : "provider-free-register-render-smoke",
  externalApiCalls: 0,
  scope: mechanicalOnly ? "mechanical-only" : "review-packet",
  archetypes: activeProfiles.map((profile) => profile.archetypeId),
  ...(mediaMatrixEnabled() ? { mediaTreatments: [...new Set(compileReport.map((item) => item.mediaTreatment).filter(Boolean))] } : {}),
  documents: candidates.length,
  captures: captured.reduce((total, candidate) => total + candidate.captures.length, 0),
  outputDirectory,
}, null, 2));
