import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { loadV7Artifact, type LoadedV7Artifact } from "../src/core/v7/artifacts.js";
import {
  carryForwardV7HumanLabel,
  computeV7VisualDigest,
  orderedV7ReviewEvidencePaths,
} from "../src/core/v7/review-evidence.js";
import {
  createV7BlindedAssignment,
  isV7HumanLabel,
  type V7BlindedAssignment,
  type V7HumanLabel,
  type V7ReviewEvidenceView,
  type V7StudyItem,
} from "../src/core/v7/calibration-study.js";
import {
  orderV7RegisterCalibration,
  planV7RegisterCalibration,
  type V7RegisterCalibrationPlanItem,
} from "../src/core/v7/calibration-runner.js";
import { refreshLocalCreativeAssets } from "../src/core/v7/creative-assets.js";
import { getArchetypeRegister } from "../src/core/v7/profiles.js";
import { renderCompiledPage } from "../src/core/v7/renderer-preact.js";
import { loadV7RegisterCanaryManifest } from "../src/core/v7/review-packet.js";
import {
  captureVisualCandidatesOffline,
  type V7CapturedCandidate,
  type V7VisualCandidate,
} from "../src/core/v7/visual-evidence.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function sha256(value: string | Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

type Ledger = {
  schemaVersion: 2;
  batchId: string;
  runs: readonly { id: string; status: string }[];
  protocol: { id: string; maxArtistryRepairs: number };
  carriedForward?: readonly { id: string; sourceTenantId: string; sourceRunId: string }[];
};

type RepairSource = {
  plan: V7RegisterCalibrationPlanItem;
  artifact: LoadedV7Artifact;
  html: string;
  candidate: V7VisualCandidate;
};

const sourceBatchId = option("source-batch") ?? "asa-v7-complete-page-first-pass-v1";
const sourceTenantId = option("source-tenant") ?? "calibration_register_first_pass_v1";
const sourceReviewBatchId = option("source-review-batch") ?? `${sourceBatchId}-review`;
const repairBatchId = option("batch") ?? `${sourceBatchId}-repair-v1`;
const sourceRoot = resolve(option("source-root") ?? join("output", "calibration", sourceBatchId));
const sourceReviewRoot = resolve(option("source-review-root") ?? join(sourceRoot, "human-review-v1"));
const outputRoot = resolve(option("output") ?? join(sourceRoot, "human-review-v2-repair-v1"));
const chunkSize = Number(option("chunk-size") ?? 6);
if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(repairBatchId)) throw new Error("Unsafe repair batch id.");
if (!Number.isInteger(chunkSize) || chunkSize < 1 || chunkSize > 24) throw new Error("Chunk size must be 1..24.");

const ledger = JSON.parse(await readFile(join(sourceRoot, "register-spend-ledger.json"), "utf8")) as Ledger;
assert.equal(ledger.batchId, sourceBatchId);
assert.equal(ledger.schemaVersion, 2);
assert.equal(ledger.protocol.id, "first-pass-v1");
assert.equal(ledger.protocol.maxArtistryRepairs, 0);
const sourceManifest = await loadV7RegisterCanaryManifest(sourceReviewRoot);
assert.equal(sourceManifest.batchId, sourceReviewBatchId);
const plan = orderV7RegisterCalibration(planV7RegisterCalibration(sourceBatchId));
assert.equal(plan.length, 72);
assert.equal(sourceManifest.items.length, 72);

const carried = new Map((ledger.carriedForward ?? []).map((item) => [item.id, item]));
const judged = new Set(ledger.runs.filter((run) => run.status === "complete" || run.status === "rejected").map((run) => run.id));
const sources: RepairSource[] = [];
for (const item of plan) {
  const inherited = carried.get(item.legacyDesignId);
  assert.ok(inherited || judged.has(item.legacyDesignId), `Missing source cell ${item.legacyDesignId}.`);
  const tenantId = inherited?.sourceTenantId ?? sourceTenantId;
  const runId = inherited?.sourceRunId ?? `v7_${item.legacyDesignId}`;
  const loaded = await loadV7Artifact(runId, { tenantId });
  assert.ok(loaded.ok && loaded.artifact, `${tenantId}/${runId} failed integrity validation.`);
  const artifact = loaded.artifact;
  assert.equal(artifact.document.identity.archetypeId, item.archetypeId);
  assert.equal(artifact.document.style.registerId, item.registerId);
  assert.equal(artifact.artistry.repairs?.length ?? 0, 0);
  const archetype = getArchetype(item.archetypeId);
  assert.ok(archetype, `Unknown archetype ${item.archetypeId}.`);
  const designSystem = resolveDesignSystem(archetype, {
    id: `ds_${item.legacyDesignId}`,
    prompt: item.prompt,
    variantSeed: item.repeat - 1,
  });
  const assets = await refreshLocalCreativeAssets(designSystem, artifact.assets);
  const rendered = renderCompiledPage(artifact.compiled, designSystem, assets);
  const register = getArchetypeRegister(item.archetypeId, item.registerId);
  assert.ok(register);
  const oldCandidate = artifact.artistry.rendered?.candidates.find((candidate) => candidate.archetypeId === item.archetypeId);
  assert.ok(oldCandidate, `${runId} lacks authored candidate evidence.`);
  sources.push({
    plan: item,
    artifact,
    html: rendered.html,
    candidate: {
      candidateId: oldCandidate.candidateId,
      archetypeId: item.archetypeId,
      registerId: item.registerId,
      html: rendered.html,
      staticAssessment: artifact.compiled.distinctiveness,
      verifierRubric: register.verifierRubric,
    },
  });
}

await mkdir(outputRoot, { recursive: true });
const items: V7StudyItem[] = [];

async function materialize(source: RepairSource, captured: V7CapturedCandidate): Promise<V7StudyItem> {
  const sourceItem = sourceManifest.items[plan.indexOf(source.plan)]!;
  const base = sourceItem.itemId;
  const htmlPath = join(outputRoot, `${base}.html`);
  await writeFile(htmlPath, source.html, "utf8");
  const capturePaths: string[] = [];
  const reviewEvidence: V7ReviewEvidenceView[] = [];
  const evidenceBytes = new Map<string, Buffer>();
  for (const capture of captured.captures) {
    const path = `${base}-${capture.viewport.id}.png`;
    await writeFile(join(outputRoot, path), capture.png);
    evidenceBytes.set(path, capture.png);
    capturePaths.push(path);
    reviewEvidence.push({
      id: `viewport:${capture.viewport.id}`,
      label: `${capture.viewport.id[0]!.toUpperCase()}${capture.viewport.id.slice(1)} viewport`,
      kind: "viewport",
      images: [{ path, viewport: capture.viewport.id }],
    });
  }
  const narrow = captured.captures.find((capture) => capture.viewport.id === "narrow");
  const wide = captured.captures.find((capture) => capture.viewport.id === "wide");
  assert.ok(narrow?.reviewSections && wide?.reviewSections && wide.fullPagePng, `${source.plan.legacyDesignId} lacks repair review evidence.`);
  const fullPath = `${base}-wide-full-page.png`;
  await writeFile(join(outputRoot, fullPath), wide.fullPagePng);
  evidenceBytes.set(fullPath, wide.fullPagePng);
  reviewEvidence.push({ id: "full-page:wide", label: "Wide full page", kind: "full-page", images: [{ path: fullPath, viewport: "wide" }] });
  const expectedNodeIds = source.artifact.document.nodes.map((node) => node.id);
  assert.deepEqual(narrow.reviewSections.map((section) => section.nodeId), expectedNodeIds);
  assert.deepEqual(wide.reviewSections.map((section) => section.nodeId), expectedNodeIds);
  const wideByNode = new Map(wide.reviewSections.map((section) => [section.nodeId, section]));
  for (const narrowSection of narrow.reviewSections) {
    const wideSection = wideByNode.get(narrowSection.nodeId);
    assert.ok(wideSection);
    const narrowPath = `${base}-section-${narrowSection.nodeId}-narrow.png`;
    const widePath = `${base}-section-${narrowSection.nodeId}-wide.png`;
    await Promise.all([
      writeFile(join(outputRoot, narrowPath), narrowSection.png),
      writeFile(join(outputRoot, widePath), wideSection.png),
    ]);
    evidenceBytes.set(narrowPath, narrowSection.png);
    evidenceBytes.set(widePath, wideSection.png);
    reviewEvidence.push({
      id: `section:${narrowSection.nodeId}`,
      label: `Section · ${narrowSection.nodeId}`,
      kind: "section",
      nodeId: narrowSection.nodeId,
      images: [
        { path: narrowPath, viewport: "narrow" },
        { path: widePath, viewport: "wide" },
      ],
    });
  }
  const item: V7StudyItem = {
    itemId: sourceItem.itemId,
    source: "v7-calibration",
    archetypeId: source.plan.archetypeId,
    registerId: source.plan.registerId,
    prompt: source.plan.prompt,
    previewPath: relative(outputRoot, htmlPath),
    capturePaths,
    reviewEvidence,
    digest: sha256(source.html),
  };
  item.visualDigest = computeV7VisualDigest(orderedV7ReviewEvidencePaths(item).map((path) => {
    const bytes = evidenceBytes.get(path);
    assert.ok(bytes);
    return bytes;
  }));
  return item;
}

for (let offset = 0; offset < sources.length; offset += chunkSize) {
  const chunk = sources.slice(offset, offset + chunkSize);
  const captured = await captureVisualCandidatesOffline(chunk.map((source) => source.candidate));
  for (const source of chunk) {
    const evidence = captured.find((candidate) => candidate.candidateId === source.candidate.candidateId);
    assert.ok(evidence);
    items.push(await materialize(source, evidence));
  }
  console.error(`[asa:v7:first-pass-repair] replayed ${Math.min(offset + chunkSize, sources.length)}/${sources.length}`);
}

assert.equal(items.length, 72);
const sequenceVersion = "complete-page-first-pass-human-v1";
const assignments = ["reviewer-a", "reviewer-b"].map((reviewerId) => createV7BlindedAssignment(repairBatchId, reviewerId, items, {
  includeControls: false,
  sequenceVersion,
}));
const sourceItemById = new Map(sourceManifest.items.map((item) => [item.itemId, item]));
const targetItemById = new Map(items.map((item) => [item.itemId, item]));
const sourceAssignments = new Map(sourceManifest.assignments.map((assignment) => [assignment.reviewerId, assignment]));
const changedIds = items.filter((item) => item.visualDigest !== sourceItemById.get(item.itemId)?.visualDigest).map((item) => item.itemId);
const changedSet = new Set(changedIds);
let carriedLabels = 0;
for (const targetAssignment of assignments) {
  const sourceAssignment = sourceAssignments.get(targetAssignment.reviewerId);
  assert.ok(sourceAssignment);
  const labelRoot = join(outputRoot, "labels", targetAssignment.reviewerId);
  await mkdir(labelRoot, { recursive: true });
  for (const targetAssigned of targetAssignment.items) {
    if (changedSet.has(targetAssigned.itemId)) continue;
    const sourceAssigned = sourceAssignment.items.find((item) => item.itemId === targetAssigned.itemId);
    const sourceItem = sourceItemById.get(targetAssigned.itemId);
    const targetItem = targetItemById.get(targetAssigned.itemId);
    assert.ok(sourceAssigned && sourceItem?.visualDigest && targetItem?.visualDigest);
    const path = join(sourceReviewRoot, "labels", sourceAssignment.reviewerId, `${sourceAssigned.blindId}.json`);
    const label = JSON.parse(await readFile(path, "utf8")) as unknown;
    assert.ok(isV7HumanLabel(label));
    const carriedLabel = carryForwardV7HumanLabel({
      label,
      sourceAssignment,
      targetAssignment,
      itemId: targetAssigned.itemId,
      sourceVisualDigest: sourceItem.visualDigest,
      targetVisualDigest: targetItem.visualDigest,
    });
    await writeFile(join(labelRoot, `${targetAssigned.blindId}.json`), `${JSON.stringify(carriedLabel, null, 2)}\n`, "utf8");
    carriedLabels += 1;
  }
}

const manifest = {
  schemaVersion: 1,
  batchId: repairBatchId,
  state: "awaiting-human-review",
  mechanicalGate: "passed",
  externalApiCalls: 0,
  policy: sourceManifest.policy,
  items,
  assignments,
};
await writeFile(join(outputRoot, "canary-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
const changedCells = changedIds.map((itemId) => {
  const index = items.findIndex((item) => item.itemId === itemId);
  const item = plan[index]!;
  return { itemId, registerId: item.registerId, archetypeId: item.archetypeId, pageKind: item.pageKind, repeat: item.repeat };
});
await writeFile(join(outputRoot, "repair-audit.json"), `${JSON.stringify({
  schemaVersion: 1,
  sourceBatchId: sourceReviewBatchId,
  repairBatchId,
  createdAt: new Date().toISOString(),
  documents: items.length,
  changedDocuments: changedIds.length,
  unchangedDocuments: items.length - changedIds.length,
  carriedLabels,
  requiredFreshLabels: changedIds.length * assignments.length,
  externalApiCalls: 0,
  changedCells,
}, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  status: "prepared",
  repairBatchId,
  outputRoot,
  documents: items.length,
  changedDocuments: changedIds.length,
  unchangedDocuments: items.length - changedIds.length,
  carriedLabels,
  requiredFreshLabels: changedIds.length * assignments.length,
  externalApiCalls: 0,
}, null, 2));
