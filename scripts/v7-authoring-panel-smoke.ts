import assert from "node:assert/strict";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { canonicalV7Json, v7Sha256 } from "../src/core/v7/artifacts.js";
import {
  createV7BlindedAssignment,
  type V7ReviewEvidenceView,
  type V7StudyItem,
} from "../src/core/v7/calibration-study.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import type { PageDocument } from "../src/core/v7/contracts.js";
import { inspectCreativeAssetSvgGlyphBounds, refreshLocalCreativeAssets } from "../src/core/v7/creative-assets.js";
import { getArchetypeRegister } from "../src/core/v7/profiles.js";
import { renderCompiledPage, type RenderableV7Asset } from "../src/core/v7/renderer-preact.js";
import { computeV7VisualDigest, orderedV7ReviewEvidencePaths } from "../src/core/v7/review-evidence.js";
import { loadV7ReviewPacket } from "../src/core/v7/review-packet.js";
import {
  captureVisualCandidatesOffline,
  type V7VisualCandidate,
} from "../src/core/v7/visual-evidence.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

interface PanelRun {
  id: string;
  archetypeId: string;
  registerId: string;
  pageKind: "marketing" | "editorial";
  status: "complete" | "failed";
  documentDigest?: string;
  htmlDigest?: string;
  selectedAssetIds?: string[];
  mediaTreatment?: string;
}

interface PanelReport {
  decision: string;
  requiredCells: number;
  provider?: string;
  modelId?: string;
  spentUsd?: number;
  runs: PanelRun[];
}

const panelDirectory = resolve(option("panel") ?? "output/calibration/asa-v7-grok45-authoring-panel-v1");
const outputDirectory = resolve(option("output") ?? join(panelDirectory, "mechanical-smoke"));
const reviewBatchId = option("review-batch") ?? "v7-agent-authored-media-review-v1";
const refreshLocalAssets = option("refresh-local-assets") === "true";
if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(reviewBatchId)) throw new Error("Unsafe review batch id.");
const report = JSON.parse(await readFile(join(panelDirectory, "authoring-canary-report.json"), "utf8")) as PanelReport;
assert.equal(report.decision, "pass", "Authoring panel must pass before browser smoke evidence is accepted.");
assert.equal(report.runs.length, report.requiredCells);

const candidates: V7VisualCandidate[] = [];
const renderEvidence: Array<{
  candidateId: string;
  sourceHtmlDigest?: string;
  renderedHtmlDigest: string;
  rendererDrift: boolean;
  selectedAssetIds: string[];
}> = [];
const assetGlyphEvidence: Array<{
  candidateId: string;
  assetId: string;
  glyphCount: number;
  findings: number;
}> = [];
await mkdir(outputDirectory, { recursive: true });
for (const run of report.runs) {
  assert.equal(run.status, "complete", `${run.registerId}/${run.pageKind} is not complete.`);
  const document = JSON.parse(await readFile(join(panelDirectory, "cells", run.id, "document.json"), "utf8")) as PageDocument;
  assert.equal(v7Sha256(canonicalV7Json(document)), run.documentDigest, `${run.registerId}/${run.pageKind} document digest mismatch.`);
  const archetype = getArchetype(run.archetypeId);
  assert.ok(archetype, `Missing archetype ${run.archetypeId}.`);
  const register = getArchetypeRegister(run.archetypeId, run.registerId);
  assert.ok(register, `Missing register ${run.registerId}.`);
  const prompt = run.pageKind === "marketing"
    ? "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial."
    : "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.";
  const designSystem = resolveDesignSystem(archetype, {
    id: document.identity.designSystemId,
    prompt,
    variantSeed: 0,
  });
  const compiled = compilePageDocument(document, { layoutStructure: designSystem.layout });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("; "));
  assert.ok(compiled.page);
  let selectedAssets: RenderableV7Asset[] = [];
  try {
    selectedAssets = JSON.parse(await readFile(join(panelDirectory, "cells", run.id, "selected-assets.json"), "utf8")) as RenderableV7Asset[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (refreshLocalAssets) {
    selectedAssets = await refreshLocalCreativeAssets(designSystem, selectedAssets);
    await writeFile(join(panelDirectory, "cells", run.id, "selected-assets.json"), `${JSON.stringify(selectedAssets, null, 2)}\n`, "utf8");
  }
  assert.deepEqual(selectedAssets.map((asset) => asset.id).sort(), [...(run.selectedAssetIds ?? [])].sort(), `${run.registerId}/${run.pageKind} selected asset set drifted.`);
  for (const asset of selectedAssets) {
    if (asset.mimeType !== "image/svg+xml" || !asset.src.startsWith("data:image/svg+xml;base64,")) continue;
    const svg = Buffer.from(asset.src.slice("data:image/svg+xml;base64,".length), "base64").toString("utf8");
    const glyphReport = inspectCreativeAssetSvgGlyphBounds(svg);
    assert.deepEqual(glyphReport.findings, [], `${run.registerId}/${asset.id} has asset-internal clipped text: ${JSON.stringify(glyphReport.findings)}`);
    assetGlyphEvidence.push({
      candidateId: `${run.registerId}-${run.pageKind}`,
      assetId: asset.id,
      glyphCount: glyphReport.glyphCount,
      findings: glyphReport.findings.length,
    });
  }
  const rendered = renderCompiledPage(compiled.page, designSystem, selectedAssets);
  const renderedHtmlDigest = v7Sha256(rendered.html);
  const candidateId = `${run.registerId}-${run.pageKind}`;
  await writeFile(join(outputDirectory, `${candidateId}.html`), rendered.html, "utf8");
  renderEvidence.push({
    candidateId,
    sourceHtmlDigest: run.htmlDigest,
    renderedHtmlDigest,
    rendererDrift: renderedHtmlDigest !== run.htmlDigest,
    selectedAssetIds: selectedAssets.map((asset) => asset.id).sort(),
  });
  candidates.push({
    candidateId,
    archetypeId: run.archetypeId,
    registerId: run.registerId,
    html: rendered.html,
    staticAssessment: compiled.page.distinctiveness,
    verifierRubric: register.verifierRubric,
  });
}

const captured = await captureVisualCandidatesOffline(candidates);
assert.equal(captured.length, report.requiredCells);
assert.ok(captured.every((candidate) => candidate.captures.length === 3));
const evidence = [];
const studyItems: V7StudyItem[] = [];
for (const candidate of captured) {
  const run = report.runs.find((item) => `${item.registerId}-${item.pageKind}` === candidate.candidateId);
  assert.ok(run, `Missing authored run for ${candidate.candidateId}.`);
  const capturePaths: string[] = [];
  const reviewEvidence: V7ReviewEvidenceView[] = [];
  const evidenceBytes = new Map<string, Buffer>();
  for (const capture of candidate.captures) {
    const filename = `${candidate.candidateId}-${capture.viewport.id}.png`;
    await writeFile(join(outputDirectory, filename), capture.png);
    capturePaths.push(filename);
    evidenceBytes.set(filename, capture.png);
    reviewEvidence.push({
      id: `viewport:${capture.viewport.id}`,
      label: `${capture.viewport.id[0]!.toUpperCase()}${capture.viewport.id.slice(1)} viewport`,
      kind: "viewport",
      images: [{ path: filename, viewport: capture.viewport.id }],
    });
    evidence.push({
      candidateId: candidate.candidateId,
      viewport: capture.viewport,
      filename,
      bytes: capture.png.length,
      digest: v7Sha256(capture.png),
      fullPageBytes: capture.fullPagePng?.length ?? 0,
      evidenceNodes: capture.evidenceNodes?.map((node) => node.nodeId) ?? [],
    });
  }
  const narrow = candidate.captures.find((capture) => capture.viewport.id === "narrow");
  const wide = candidate.captures.find((capture) => capture.viewport.id === "wide");
  assert.ok(narrow?.reviewSections && wide?.reviewSections && wide.fullPagePng, `${candidate.candidateId} lacks whole-page review evidence.`);
  const fullPageFilename = `${candidate.candidateId}-wide-full-page.png`;
  await writeFile(join(outputDirectory, fullPageFilename), wide.fullPagePng);
  evidenceBytes.set(fullPageFilename, wide.fullPagePng);
  reviewEvidence.push({
    id: "full-page:wide",
    label: "Wide full page",
    kind: "full-page",
    images: [{ path: fullPageFilename, viewport: "wide" }],
  });
  const wideSections = new Map(wide.reviewSections.map((section) => [section.nodeId, section]));
  for (const narrowSection of narrow.reviewSections) {
    const wideSection = wideSections.get(narrowSection.nodeId);
    assert.ok(wideSection, `${candidate.candidateId}/${narrowSection.nodeId} lacks wide section evidence.`);
    const narrowFilename = `${candidate.candidateId}-section-${narrowSection.nodeId}-narrow.png`;
    const wideFilename = `${candidate.candidateId}-section-${narrowSection.nodeId}-wide.png`;
    await writeFile(join(outputDirectory, narrowFilename), narrowSection.png);
    await writeFile(join(outputDirectory, wideFilename), wideSection.png);
    evidenceBytes.set(narrowFilename, narrowSection.png);
    evidenceBytes.set(wideFilename, wideSection.png);
    reviewEvidence.push({
      id: `section:${narrowSection.nodeId}`,
      label: `Section · ${narrowSection.nodeId}`,
      kind: "section",
      nodeId: narrowSection.nodeId,
      images: [
        { path: narrowFilename, viewport: "narrow" },
        { path: wideFilename, viewport: "wide" },
      ],
    });
  }
  const prompt = run.pageKind === "marketing"
    ? "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial."
    : "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.";
  const render = renderEvidence.find((item) => item.candidateId === candidate.candidateId);
  assert.ok(render, `Missing render evidence for ${candidate.candidateId}.`);
  const studyItem: V7StudyItem = {
    itemId: `media-${candidate.candidateId}`,
    source: "v7-calibration",
    archetypeId: candidate.archetypeId,
    ...(candidate.registerId ? { registerId: candidate.registerId } : {}),
    prompt,
    previewPath: `${candidate.candidateId}.html`,
    capturePaths,
    reviewEvidence,
    runId: run.id,
    caseId: `media-${run.mediaTreatment ?? candidate.registerId ?? "unknown"}`,
    repeat: 1,
    digest: render.renderedHtmlDigest,
  };
  studyItem.visualDigest = computeV7VisualDigest(orderedV7ReviewEvidencePaths(studyItem).map((path) => {
    const bytes = evidenceBytes.get(path);
    assert.ok(bytes, `Missing in-memory review bytes for ${candidate.candidateId}/${path}.`);
    return bytes;
  }));
  studyItems.push(studyItem);
}

const mechanicalReport = {
  schemaVersion: 1,
  authority: "grok45-agent-authored-offline-browser-smoke",
  decision: "pass",
  sourcePanel: panelDirectory,
  documents: candidates.length,
  captures: evidence.length,
  externalApiCalls: 0,
  checks: [
    "offline-network-isolation",
    "glyph-bounds-v2",
    "creative-asset-glyph-bounds-v1",
    "layout-alignment-v1",
    "page-errors",
    "horizontal-overflow-and-clipping",
    "critical-text-contrast",
    "display-line-collision",
    "component-copy-collision",
    "artistry-evidence-node-visibility",
    "reduced-motion-rendering",
    "whole-page-evidence",
  ],
  renders: renderEvidence,
  assetGlyphEvidence,
  evidence,
};
await writeFile(join(outputDirectory, "mechanical-smoke-report.json"), `${JSON.stringify(mechanicalReport, null, 2)}\n`, "utf8");
studyItems.sort((left, right) => left.itemId.localeCompare(right.itemId));
const reviewers = ["reviewer-a", "reviewer-b"] as const;
const assignments = reviewers.map((reviewerId) => createV7BlindedAssignment(reviewBatchId, reviewerId, studyItems, {
  includeControls: false,
  sequenceVersion: "agent-authored-media-whole-page-rubric-v3",
}));
const manifest = {
  schemaVersion: 1,
  batchId: reviewBatchId,
  state: "awaiting-human-review",
  mechanicalGate: "passed",
  externalApiCalls: 0,
  policy: {
    releaseWorthyRate: 0.75,
    archetypeFidelity: 4,
    signatureLegibility: 4,
    hierarchyUsability: 3.5,
    responsiveCoherence: 3.5,
    maximumGenericity: 2,
  },
  provenance: {
    sourcePanel: relative(outputDirectory, panelDirectory),
    sourceAuthoringReportDigest: v7Sha256(await readFile(join(panelDirectory, "authoring-canary-report.json"))),
    sourceMechanicalReportDigest: v7Sha256(await readFile(join(outputDirectory, "mechanical-smoke-report.json"))),
    author: { provider: report.provider ?? "unknown", modelId: report.modelId ?? "unknown" },
    authoringSpendUsd: report.spentUsd ?? 0,
    capturesGenerated: evidence.length,
    wholePageCapturesGenerated: captured.length,
    visionCalls: 0,
  },
  protocol: {
    modelScoresHiddenFromHumans: true,
    randomizedOrder: true,
    bothReviewersCoverEveryItem: true,
    rubricVersion: 3,
  },
  items: studyItems,
  assignments,
};
const manifestPath = join(outputDirectory, "canary-manifest.json");
const temporaryManifestPath = `${manifestPath}.tmp`;
await writeFile(temporaryManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
await rename(temporaryManifestPath, manifestPath);
for (const reviewerId of reviewers) {
  const packet = await loadV7ReviewPacket(outputDirectory, reviewBatchId, reviewerId);
  assert.equal(packet.items.length, report.requiredCells);
  assert.equal(packet.assignment.items.length, report.requiredCells);
}
console.log(JSON.stringify({
  decision: mechanicalReport.decision,
  documents: mechanicalReport.documents,
  captures: mechanicalReport.captures,
  fullPageCaptures: captured.length,
  reviewItems: studyItems.length,
  reviewBatchId,
  reviewers,
  externalApiCalls: mechanicalReport.externalApiCalls,
  reportPath: join(outputDirectory, "mechanical-smoke-report.json"),
  manifestPath,
}, null, 2));
