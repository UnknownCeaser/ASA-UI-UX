import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { v7Sha256 } from "../src/core/v7/artifacts.js";
import { createV7BlindedAssignment, type V7StudyItem } from "../src/core/v7/calibration-study.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import type { PageDocument } from "../src/core/v7/contracts.js";
import { getArchetypeRegister } from "../src/core/v7/profiles.js";
import { renderCompiledPage } from "../src/core/v7/renderer-preact.js";
import { computeV7VisualDigest } from "../src/core/v7/review-evidence.js";
import { loadV7RegisterCanaryManifest, loadV7ReviewPacket } from "../src/core/v7/review-packet.js";
import { captureVisualCandidatesOffline } from "../src/core/v7/visual-evidence.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

const changedItemId = "agentic-swiss-gone-feral-marketing";
const sourceRoot = resolve(option("from-root") ?? "output/calibration/asa-v7-agentic-visual-canary-v1");
const panelRoot = resolve(option("panel") ?? "output/calibration/asa-v7-grok45-authoring-panel-v1");
const batchId = option("batch") ?? "asa-v7-agentic-visual-canary-v2";
if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(batchId)) throw new Error("Unsafe review batch id.");
const targetRoot = resolve(option("output") ?? join("output", "calibration", batchId));
if (sourceRoot === targetRoot) throw new Error("Repair output must not replace its source packet.");
const source = await loadV7RegisterCanaryManifest(sourceRoot);
assert.equal(source.state, "awaiting-human-review");
assert.equal(source.items.length, 6);
const changedSource = source.items.find((item) => item.itemId === changedItemId);
assert.ok(changedSource?.runId, `Missing ${changedItemId} source run.`);

const targetAssets = join(targetRoot, "items");
await mkdir(targetAssets, { recursive: true });
const items: V7StudyItem[] = [];
for (const item of source.items) {
  if (item.itemId !== changedItemId) {
    const previewTarget = join(targetAssets, basename(item.previewPath));
    await copyFile(join(sourceRoot, item.previewPath), previewTarget);
    const capturePaths: string[] = [];
    const captures: Buffer[] = [];
    for (const sourcePath of item.capturePaths) {
      const target = join(targetAssets, basename(sourcePath));
      const png = await readFile(join(sourceRoot, sourcePath));
      await copyFile(join(sourceRoot, sourcePath), target);
      capturePaths.push(join("items", basename(target)));
      captures.push(png);
    }
    assert.equal(computeV7VisualDigest(captures), item.visualDigest, `${item.itemId} visual evidence drifted.`);
    items.push({ ...item, previewPath: join("items", basename(previewTarget)), capturePaths });
    continue;
  }

  const document = JSON.parse(await readFile(join(panelRoot, "cells", item.runId!, "document.json"), "utf8")) as PageDocument;
  const archetype = getArchetype(item.archetypeId);
  const register = item.registerId ? getArchetypeRegister(item.archetypeId, item.registerId) : undefined;
  assert.ok(archetype && register, `Missing governed identity for ${item.itemId}.`);
  const designSystem = resolveDesignSystem(archetype, {
    id: document.identity.designSystemId,
    prompt: item.prompt,
    variantSeed: 0,
  });
  const compiled = compilePageDocument(document, { layoutStructure: designSystem.layout });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((diagnostic) => diagnostic.message).join("; "));
  assert.ok(compiled.page);
  const rendered = renderCompiledPage(compiled.page, designSystem);
  const previewPath = join("items", `${item.itemId}.html`);
  await writeFile(join(targetRoot, previewPath), rendered.html, "utf8");
  const [captured] = await captureVisualCandidatesOffline([{
    candidateId: item.itemId,
    archetypeId: item.archetypeId,
    registerId: item.registerId,
    html: rendered.html,
    staticAssessment: compiled.page.distinctiveness,
    verifierRubric: register.verifierRubric,
  }]);
  assert.ok(captured && captured.captures.length === 3);
  const capturePaths: string[] = [];
  const captureBytes: Buffer[] = [];
  for (const capture of captured.captures) {
    const filename = `${item.registerId}-${document.kind}-${capture.viewport.id}.png`;
    await writeFile(join(targetAssets, filename), capture.png);
    capturePaths.push(join("items", filename));
    captureBytes.push(capture.png);
  }
  items.push({
    ...item,
    previewPath,
    capturePaths,
    digest: v7Sha256(rendered.html),
    visualDigest: computeV7VisualDigest(captureBytes),
  });
}

items.sort((left, right) => left.itemId.localeCompare(right.itemId));
const reviewers = source.assignments.map((assignment) => assignment.reviewerId);
const sequenceVersion = source.assignments[0]?.sequenceVersion ?? "agentic-visual-canary-rubric-v2";
const assignments = reviewers.map((reviewerId) => createV7BlindedAssignment(batchId, reviewerId, items, {
  includeControls: false,
  sequenceVersion,
}));
const sourceManifestBytes = await readFile(join(sourceRoot, "canary-manifest.json"));
const manifest = {
  schemaVersion: 1,
  batchId,
  state: "awaiting-human-review",
  mechanicalGate: "passed",
  externalApiCalls: 0,
  policy: source.policy,
  provenance: {
    parentBatchId: source.batchId,
    parentManifestDigest: v7Sha256(sourceManifestBytes),
    changedItemIds: [changedItemId],
    repair: "Bound Swiss-gone-feral TRACE metric and add metric text to critical clipping checks.",
    capturesRegenerated: 3,
    capturesReused: 15,
    visionCalls: 0,
  },
  protocol: {
    modelScoresHiddenFromHumans: true,
    randomizedOrder: true,
    bothReviewersCoverEveryItem: true,
    rubricVersion: 2,
  },
  items,
  assignments,
};
await mkdir(targetRoot, { recursive: true });
const manifestPath = join(targetRoot, "canary-manifest.json");
const temporary = `${manifestPath}.tmp`;
await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
await rename(temporary, manifestPath);
for (const reviewerId of reviewers) {
  const packet = await loadV7ReviewPacket(targetRoot, batchId, reviewerId);
  assert.equal(packet.items.length, 6);
  assert.equal(packet.assignment.items.length, 6);
}
console.log(JSON.stringify({
  status: "ready-for-carry-forward",
  batchId,
  targetRoot,
  changedItemId,
  capturesRegenerated: 3,
  capturesReused: 15,
  externalApiCalls: 0,
}, null, 2));
