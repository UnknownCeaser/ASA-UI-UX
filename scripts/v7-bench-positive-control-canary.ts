import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { createDefaultArtistryIntent } from "../src/core/v7/artistry.js";
import {
  V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS,
  validateV7BenchPositiveControlEmbeddings,
} from "../src/core/v7/bench-positive-control-embedding.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import type { PageNode } from "../src/core/v7/contracts.js";
import { createFallbackIntentPlan } from "../src/core/v7/intent.js";
import { getArchetypeProfile } from "../src/core/v7/profiles.js";
import { resolveStyleCommitment } from "../src/core/v7/registers.js";
import { renderCompiledPage, type RenderableV7Asset } from "../src/core/v7/renderer-preact.js";
import { createPageSeedDocument } from "../src/core/v7/seed.js";
import {
  captureVisualCandidatesOffline,
  type V7VisualCandidate,
} from "../src/core/v7/visual-evidence.js";

interface BenchPositiveControlAuditItem {
  schemaVersion: number;
  controlId: string;
  familyId: string;
  registerId: string;
  accepted: boolean;
  svg: { sha256: string; width: number; height: number };
  projections: readonly {
    targetId: string;
    deterministic: boolean;
    cropSafeRegionVisible: boolean;
  }[];
}

interface BenchCapabilityAudit {
  summary: { acceptedPositiveControls: number; positiveControls: number };
  positiveControls: readonly BenchPositiveControlAuditItem[];
}

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

const embeddingIssues = validateV7BenchPositiveControlEmbeddings();
if (embeddingIssues.length > 0) throw new Error(`Invalid Bench/ASA embedding map:\n${embeddingIssues.join("\n")}`);

const benchRoot = resolve(option("bench-root") ?? "../../svg-agent");
const benchEvidenceRoot = join(benchRoot, "output/bench-art-families-v1");
const auditPath = join(benchEvidenceRoot, "capability-audit.json");
const audit = JSON.parse(await readFile(auditPath, "utf8")) as BenchCapabilityAudit;
assert.equal(audit.summary.positiveControls, 8, "Bench audit must contain all eight positive controls.");
assert.equal(audit.summary.acceptedPositiveControls, 8, "Every Bench positive control must be accepted before ASA embedding.");

const outputDirectory = resolve(option("output") ?? "output/v7-bench-positive-control-embedding-v1");
await mkdir(outputDirectory, { recursive: true });
const plan = createFallbackIntentPlan(
  "Create a marketing site for Field Atlas, a durable creative system that presents one governed illustration as hero identity and below-fold evidence.",
);
assert.equal(plan.pageKind, "marketing");

const candidates: V7VisualCandidate[] = [];
const candidateHtml = new Map<string, string>();
const manifestItems: Array<Record<string, unknown>> = [];

for (const embedding of V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS) {
  const auditItem = audit.positiveControls.find((item) => item.controlId === embedding.controlId);
  assert.ok(auditItem, `Bench audit is missing ${embedding.controlId}.`);
  assert.equal(auditItem.accepted, true, `${embedding.controlId} is not mechanically accepted.`);
  assert.equal(auditItem.familyId, embedding.benchFamilyId);
  assert.equal(auditItem.registerId, embedding.benchRegisterId);
  assert.equal(auditItem.schemaVersion, 2);
  assert.equal(auditItem.projections.length, 4);
  assert.ok(auditItem.projections.every((projection) => projection.deterministic && projection.cropSafeRegionVisible));

  const svgPath = join(benchEvidenceRoot, "positive-controls", `${embedding.controlId}.svg`);
  const svg = await readFile(svgPath, "utf8");
  assert.equal(digest(svg), auditItem.svg.sha256, `${embedding.controlId} differs from its accepted Bench digest.`);
  const sourceDigest = `sha256:${auditItem.svg.sha256}`;
  const encoded = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const assetPrefix = `asset_bench_${embedding.benchFamilyId.replaceAll("-", "_")}`;
  const heroAsset: RenderableV7Asset = {
    id: `${assetPrefix}_hero`,
    kind: "illustration",
    src: encoded,
    mimeType: "image/svg+xml",
    width: auditItem.svg.width,
    height: auditItem.svg.height,
    lifecycle: "ready",
    semantics: { visualMode: embedding.visualMode, role: "hero" },
    provenance: { origin: "davinci-bench", sourceDigest, capability: "generate_illustration" },
  };
  const evidenceAsset: RenderableV7Asset = {
    ...heroAsset,
    id: `${assetPrefix}_evidence`,
    semantics: { visualMode: embedding.visualMode, role: "evidence" },
  };

  const profile = getArchetypeProfile(embedding.asaArchetypeId);
  const register = profile?.registers.find((candidate) => candidate.id === embedding.asaRegisterId);
  const archetype = getArchetype(embedding.asaArchetypeId);
  assert.ok(profile && register && archetype);
  const designSystem = resolveDesignSystem(archetype, {
    id: `ds_bench_control_${embedding.benchFamilyId.replaceAll("-", "_")}`,
    prompt: `${embedding.benchFamilyId} positive control embedded in ${embedding.asaRegisterId}`,
  });
  const document = createPageSeedDocument(plan, {
    archetypeId: embedding.asaArchetypeId,
    designSystemId: designSystem.meta.id,
    version: 1,
  }, resolveStyleCommitment(register));
  document.id = `page_bench_${embedding.benchFamilyId.replaceAll("-", "_")}`;
  document.title = `${embedding.benchFamilyId} — ASA media embedding canary`;

  const hero = document.nodes.find((node) => node.component === "Hero");
  assert.ok(hero, `${embedding.asaRegisterId} marketing seed has no Hero.`);
  hero.props = {
    ...hero.props,
    eyebrow: "BENCH / OWNED CONTROL",
    headline: "Form.",
    body: "One governed asset carries identity above the fold and remains complete as evidence below it.",
    metric: { value: "08", label: "owned art families" },
  };
  hero.bindings ??= {};
  hero.bindings.assets ??= {};
  hero.bindings.assets.media = {
    assetId: heroAsset.id,
    alt: `${embedding.benchRegisterId} illustration used as the primary ${embedding.benchFamilyId} identity`,
    presentation: { fit: "contain", focalPoint: { x: 50, y: 50 }, loading: "eager" },
  };
  const evidenceNode: PageNode = {
    id: "bench_control_evidence",
    component: "Image",
    componentVersion: 1,
    variant: "inline",
    props: {
      caption: `${embedding.benchFamilyId} / ${embedding.benchRegisterId}`,
      credit: "Davinci Bench positive control",
    },
    bindings: {
      assets: {
        media: {
          assetId: evidenceAsset.id,
          alt: `${embedding.benchRegisterId} construction shown as below-fold visual evidence`,
          presentation: { fit: "contain", focalPoint: { x: 50, y: 50 }, loading: "lazy" },
        },
      },
    },
  };
  document.nodes.splice(document.nodes.indexOf(hero) + 1, 0, evidenceNode);
  document.artistry = createDefaultArtistryIntent(embedding.asaArchetypeId, document.nodes, embedding.asaRegisterId);

  const compiled = compilePageDocument(document, {
    ...(designSystem.layout ? { layoutStructure: designSystem.layout } : {}),
  });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => `${item.code}: ${item.message}`).join("; "));
  assert.ok(compiled.page);
  const rendered = renderCompiledPage(compiled.page, designSystem, [heroAsset, evidenceAsset]);
  assert.match(rendered.body, new RegExp(`data-asa-register="${embedding.asaRegisterId}"`));
  assert.equal((rendered.body.match(/object-fit:contain/g) ?? []).length, 2);
  assert.doesNotMatch(rendered.html, /<script|javascript:/i);

  const candidateId = `bench-${embedding.benchFamilyId}`;
  candidates.push({
    candidateId,
    archetypeId: embedding.asaArchetypeId,
    registerId: embedding.asaRegisterId,
    html: rendered.html,
    staticAssessment: compiled.page.distinctiveness,
    verifierRubric: register.verifierRubric,
  });
  candidateHtml.set(candidateId, rendered.html);
  manifestItems.push({
    candidateId,
    ...embedding,
    sourceDigest,
    sourcePath: relative(outputDirectory, svgPath),
    heroNodeId: hero.id,
    evidenceNodeId: evidenceNode.id,
    fit: "contain",
  });
}

const captured = await captureVisualCandidatesOffline(candidates);
assert.equal(captured.length, V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS.length);
assert.ok(captured.every((candidate) => candidate.captures.length === 3));

for (const candidate of captured) {
  await writeFile(join(outputDirectory, `${candidate.candidateId}.html`), candidateHtml.get(candidate.candidateId)!, "utf8");
  for (const capture of candidate.captures) {
    await writeFile(join(outputDirectory, `${candidate.candidateId}-${capture.viewport.id}.png`), capture.png);
    assert.ok(capture.fullPagePng);
    await writeFile(join(outputDirectory, `${candidate.candidateId}-${capture.viewport.id}-full-page.png`), capture.fullPagePng);
    const sections = new Map(capture.reviewSections?.map((section) => [section.nodeId, section.png]));
    const hero = [...sections.entries()].find(([nodeId]) => nodeId.includes("hero"));
    assert.ok(hero, `${candidate.candidateId}/${capture.viewport.id} has no hero evidence crop.`);
    const evidence = sections.get("bench_control_evidence");
    assert.ok(evidence, `${candidate.candidateId}/${capture.viewport.id} has no below-fold image evidence crop.`);
    await writeFile(join(outputDirectory, `${candidate.candidateId}-${capture.viewport.id}-hero.png`), hero[1]);
    await writeFile(join(outputDirectory, `${candidate.candidateId}-${capture.viewport.id}-evidence.png`), evidence);
  }
}

const report = {
  schemaVersion: 1,
  batchId: "v7-bench-positive-control-embedding-v1",
  status: "passed",
  authority: "provider-free-bench-positive-control-asa-embedding",
  externalApiCalls: 0,
  sourceAudit: relative(outputDirectory, auditPath),
  controls: manifestItems,
  summary: {
    controlCount: candidates.length,
    viewportCount: captured.reduce((total, candidate) => total + candidate.captures.length, 0),
    fullPageCaptureCount: captured.reduce((total, candidate) =>
      total + candidate.captures.filter((capture) => !!capture.fullPagePng).length, 0),
    heroCropCount: captured.reduce((total, candidate) =>
      total + candidate.captures.filter((capture) => capture.reviewSections?.some((section) => section.nodeId.includes("hero"))).length, 0),
    belowFoldCropCount: captured.reduce((total, candidate) =>
      total + candidate.captures.filter((capture) => capture.reviewSections?.some((section) => section.nodeId === "bench_control_evidence")).length, 0),
  },
  mechanicalChecks: [
    "offline-network-block",
    "glyph-bounds-v2",
    "layout-alignment-v1",
    "horizontal-overflow",
    "full-page-reachability",
    "foreground-media-decode",
    "governed-media-frame-containment",
    "meaningful-image-alt",
    "accessible-control-name",
    "duplicate-dom-id",
    "contrast",
    "reduced-motion",
  ],
  cropPolicy: {
    foregroundFit: "contain",
    focalPoint: { x: 50, y: 50 },
    claim: "Complete square control remains visible; this canary does not claim responsive non-square recomposition.",
  },
  captures: captured.flatMap((candidate) => candidate.captures.map((capture) => ({
    candidateId: candidate.candidateId,
    viewport: capture.viewport,
    glyphBounds: capture.glyphBounds,
    layoutAlignment: capture.layoutAlignment,
    fullPage: !!capture.fullPagePng,
  }))),
};
await writeFile(join(outputDirectory, "report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  status: report.status,
  authority: report.authority,
  externalApiCalls: report.externalApiCalls,
  controls: report.summary.controlCount,
  viewports: report.summary.viewportCount,
  outputDirectory,
}, null, 2));
