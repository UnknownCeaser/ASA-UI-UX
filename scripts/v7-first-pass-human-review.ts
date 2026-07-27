import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { getObjectStore } from "../src/storage/index.js";
import { loadV7Artifact, v7Sha256, type LoadedV7Artifact } from "../src/core/v7/artifacts.js";
import {
  createV7BlindedAssignment,
  type V7ReviewEvidenceView,
  type V7StudyItem,
} from "../src/core/v7/calibration-study.js";
import {
  orderV7RegisterCalibration,
  planV7RegisterCalibration,
  type V7RegisterCalibrationPlanItem,
} from "../src/core/v7/calibration-runner.js";
import { computeV7VisualDigest, orderedV7ReviewEvidencePaths } from "../src/core/v7/review-evidence.js";
import { getArchetypeRegister } from "../src/core/v7/profiles.js";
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

type LedgerRun = {
  id: string;
  status: string;
};

type CarriedForwardRun = {
  id: string;
  status: "complete";
  sourceTenantId: string;
  sourceRunId: string;
};

type Ledger = {
  schemaVersion: 1 | 2;
  batchId: string;
  runs: LedgerRun[];
  protocol?: {
    id: string;
    maxArtistryRepairs: number;
  };
  carriedForward?: CarriedForwardRun[];
};

type ReviewSource = {
  plan: V7RegisterCalibrationPlanItem;
  tenantId: string;
  runId: string;
  artifact: LoadedV7Artifact;
  candidate: V7VisualCandidate;
};

const sourceBatchId = option("source-batch") ?? "asa-v7-complete-page-first-pass-v1";
const sourceTenantId = option("source-tenant") ?? "calibration_register_first_pass_v1";
const reviewBatchId = option("batch") ?? `${sourceBatchId}-review`;
const sourceRoot = resolve(option("source-root") ?? join("output", "calibration", sourceBatchId));
const outputRoot = resolve(option("output") ?? join(sourceRoot, "human-review-v1"));
const chunkSize = Number(option("chunk-size") ?? 6);
if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(reviewBatchId)) throw new Error("Unsafe review batch id.");
if (!Number.isInteger(chunkSize) || chunkSize < 1 || chunkSize > 24) throw new Error("Chunk size must be 1..24.");

const ledger = JSON.parse(await readFile(join(sourceRoot, "register-spend-ledger.json"), "utf8")) as Ledger;
if (ledger.batchId !== sourceBatchId || ledger.schemaVersion !== 2 || ledger.protocol?.id !== "first-pass-v1" || ledger.protocol.maxArtistryRepairs !== 0) {
  throw new Error("Human review requires the immutable zero-repair first-pass ledger.");
}

const plan = orderV7RegisterCalibration(planV7RegisterCalibration(sourceBatchId));
const carried = new Map((ledger.carriedForward ?? []).map((item) => [item.id, item]));
const judged = new Map<string, LedgerRun>();
for (const run of ledger.runs) {
  if (run.status === "complete" || run.status === "rejected") judged.set(run.id, run);
}
assert.equal(plan.length, 72, "The decision-grade register plan must contain 72 cells.");
assert.equal(new Set([...judged.keys(), ...carried.keys()]).size, 72, "The ledger must resolve exactly 72 judged or carried cells.");

const sources: ReviewSource[] = [];
for (const item of plan) {
  const carriedRun = carried.get(item.legacyDesignId);
  const currentRun = judged.get(item.legacyDesignId);
  assert.ok(carriedRun || currentRun, `Missing judged calibration cell ${item.legacyDesignId}.`);
  assert.ok(!(carriedRun && currentRun), `Calibration cell ${item.legacyDesignId} is both carried and rerun.`);
  const tenantId = carriedRun?.sourceTenantId ?? sourceTenantId;
  const runId = carriedRun?.sourceRunId ?? `v7_${item.legacyDesignId}`;
  const loaded = await loadV7Artifact(runId, { tenantId });
  assert.ok(loaded.ok && loaded.artifact, `Artifact ${tenantId}/${runId} failed integrity validation.`);
  const artifact = loaded.artifact;
  assert.equal(artifact.artistry.repairs?.length ?? 0, 0, `${runId} is not a first-pass artifact.`);
  assert.equal(artifact.document.identity.archetypeId, item.archetypeId);
  assert.equal(artifact.document.style.registerId, item.registerId);
  assert.ok(artifact.captures, `${runId} lacks immutable complete-page captures.`);
  const renderedCandidate = artifact.artistry.rendered?.candidates.find((candidate) => candidate.archetypeId === item.archetypeId);
  assert.ok(renderedCandidate, `${runId} lacks its authored rendered candidate.`);
  const register = getArchetypeRegister(item.archetypeId, item.registerId);
  assert.ok(register, `Unknown register ${item.registerId}.`);
  sources.push({
    plan: item,
    tenantId,
    runId,
    artifact,
    candidate: {
      candidateId: renderedCandidate.candidateId,
      archetypeId: item.archetypeId,
      registerId: item.registerId,
      html: artifact.html,
      staticAssessment: renderedCandidate.staticAssessment,
      verifierRubric: register.verifierRubric,
    },
  });
}

await mkdir(outputRoot, { recursive: true });
const store = getObjectStore();
const studyItems: V7StudyItem[] = [];

async function archivedBytes(source: ReviewSource, candidateId: string, viewport: string, kind: string, nodeId?: string): Promise<Buffer> {
  const entry = source.artifact.captures?.entries.find((item) =>
    item.candidateId === candidateId && item.viewport === viewport && item.kind === kind && item.nodeId === nodeId
  );
  assert.ok(entry, `${source.runId} lacks archived ${candidateId}/${viewport}/${kind}/${nodeId ?? ""}.`);
  const bytes = await store.get(entry.object.key);
  assert.ok(bytes, `Archived evidence ${entry.object.key} is missing.`);
  assert.equal(v7Sha256(bytes), entry.object.digest, `Archived evidence ${entry.object.key} failed its digest check.`);
  return bytes;
}

async function materialize(source: ReviewSource, captured: V7CapturedCandidate): Promise<V7StudyItem> {
  const itemHash = createHash("sha256").update(`${sourceBatchId}\u0000${source.plan.legacyDesignId}`).digest("hex").slice(0, 20);
  const itemId = `review_${itemHash}`;
  const base = itemId;
  const htmlPath = join(outputRoot, `${base}.html`);
  await writeFile(htmlPath, source.artifact.html, "utf8");
  const capturePaths: string[] = [];
  const reviewEvidence: V7ReviewEvidenceView[] = [];
  const evidenceBytes = new Map<string, Buffer>();

  for (const capture of captured.captures) {
    const archivedViewport = await archivedBytes(source, captured.candidateId, capture.viewport.id, "viewport");
    const archivedFullPage = await archivedBytes(source, captured.candidateId, capture.viewport.id, "full-page");
    assert.equal(v7Sha256(capture.png), v7Sha256(archivedViewport), `${source.runId}/${capture.viewport.id} viewport replay drifted.`);
    assert.ok(capture.fullPagePng, `${source.runId}/${capture.viewport.id} lacks replayed full-page evidence.`);
    assert.equal(v7Sha256(capture.fullPagePng), v7Sha256(archivedFullPage), `${source.runId}/${capture.viewport.id} full-page replay drifted.`);
    for (const node of capture.evidenceNodes ?? []) {
      const archivedNode = await archivedBytes(source, captured.candidateId, capture.viewport.id, "evidence-node", node.nodeId);
      assert.equal(v7Sha256(node.png), v7Sha256(archivedNode), `${source.runId}/${capture.viewport.id}/${node.nodeId} replay drifted.`);
    }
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

  const wide = captured.captures.find((capture) => capture.viewport.id === "wide");
  const narrow = captured.captures.find((capture) => capture.viewport.id === "narrow");
  assert.ok(wide?.fullPagePng && narrow?.reviewSections && wide.reviewSections, `${source.runId} lacks whole-page review evidence.`);
  const fullPath = `${base}-wide-full-page.png`;
  await writeFile(join(outputRoot, fullPath), wide.fullPagePng);
  evidenceBytes.set(fullPath, wide.fullPagePng);
  reviewEvidence.push({
    id: "full-page:wide",
    label: "Wide full page",
    kind: "full-page",
    images: [{ path: fullPath, viewport: "wide" }],
  });

  const expectedNodeIds = source.artifact.document.nodes.map((node) => node.id);
  assert.deepEqual(narrow.reviewSections.map((section) => section.nodeId), expectedNodeIds, `${source.runId} narrow section topology drifted.`);
  assert.deepEqual(wide.reviewSections.map((section) => section.nodeId), expectedNodeIds, `${source.runId} wide section topology drifted.`);
  const wideSections = new Map(wide.reviewSections.map((section) => [section.nodeId, section]));
  for (const narrowSection of narrow.reviewSections) {
    const wideSection = wideSections.get(narrowSection.nodeId);
    assert.ok(wideSection, `${source.runId}/${narrowSection.nodeId} lacks a wide section crop.`);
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

  const studyItem: V7StudyItem = {
    itemId,
    source: "v7-calibration",
    archetypeId: source.plan.archetypeId,
    registerId: source.plan.registerId,
    prompt: source.plan.prompt,
    previewPath: relative(outputRoot, htmlPath),
    capturePaths,
    reviewEvidence,
    digest: sha256(source.artifact.html),
  };
  studyItem.visualDigest = computeV7VisualDigest(orderedV7ReviewEvidencePaths(studyItem).map((path) => {
    const bytes = evidenceBytes.get(path);
    assert.ok(bytes, `Missing review evidence bytes for ${itemId}/${path}.`);
    return bytes;
  }));
  return studyItem;
}

for (let offset = 0; offset < sources.length; offset += chunkSize) {
  const sourceChunk = sources.slice(offset, offset + chunkSize);
  const captured = await captureVisualCandidatesOffline(sourceChunk.map((source) => source.candidate));
  assert.equal(captured.length, sourceChunk.length);
  for (const source of sourceChunk) {
    const replay = captured.find((candidate) => candidate.candidateId === source.candidate.candidateId);
    assert.ok(replay, `Missing replay for ${source.runId}.`);
    studyItems.push(await materialize(source, replay));
  }
  console.error(`[asa:v7:first-pass-review] materialized ${Math.min(offset + chunkSize, sources.length)}/${sources.length}`);
}

assert.equal(studyItems.length, 72);
assert.equal(new Set(studyItems.map((item) => item.itemId)).size, 72);
assert.ok(studyItems.every((item) => item.reviewEvidence?.filter((view) => view.kind === "section").length === sources.find((source) =>
  source.plan.archetypeId === item.archetypeId && source.plan.registerId === item.registerId && source.plan.prompt === item.prompt
)?.artifact.document.nodes.length));

const sequenceVersion = "complete-page-first-pass-human-v1";
const assignments = ["reviewer-a", "reviewer-b"].map((reviewerId) => createV7BlindedAssignment(reviewBatchId, reviewerId, studyItems, {
  includeControls: false,
  sequenceVersion,
}));
assert.ok(assignments.every((assignment) => assignment.rubricVersion === 3 && assignment.items.length === 72));
assert.notDeepEqual(assignments[0]!.items.map((item) => item.itemId), assignments[1]!.items.map((item) => item.itemId));
assert.deepEqual(
  [...assignments[0]!.items.map((item) => item.itemId)].sort(),
  [...assignments[1]!.items.map((item) => item.itemId)].sort(),
);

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
  items: studyItems,
  assignments,
};
const serialized = JSON.stringify(manifest);
assert.doesNotMatch(serialized, /"accepted"|"rejected"|"complete"|costUsd|modelDecision|releaseRecommendation/);
await writeFile(join(outputRoot, "canary-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
await writeFile(join(outputRoot, "review-package-audit.json"), `${JSON.stringify({
  schemaVersion: 1,
  reviewBatchId,
  sourceBatchId,
  createdAt: new Date().toISOString(),
  items: studyItems.length,
  reviewers: assignments.map((assignment) => ({ reviewerId: assignment.reviewerId, assignments: assignment.items.length })),
  rubricVersion: 3,
  evidencePolicy: "fixed narrow/medium/wide + wide full page + paired narrow/wide crops for every top-level PageDocument node",
  immutableReplay: "every fixed viewport, full-page capture, and archived artistry-node crop matched the source artifact byte-for-byte",
  externalApiCalls: 0,
  machineOutcomesIncluded: false,
}, null, 2)}\n`, "utf8");

console.log(JSON.stringify({
  status: "prepared",
  reviewBatchId,
  sourceBatchId,
  outputRoot,
  items: studyItems.length,
  requiredHumanLabels: studyItems.length * assignments.length,
  externalApiCalls: 0,
}, null, 2));
