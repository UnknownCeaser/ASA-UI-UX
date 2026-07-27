import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join, relative, resolve } from "node:path";
import { v7Sha256 } from "../src/core/v7/artifacts.js";
import { createV7BlindedAssignment, type V7StudyItem } from "../src/core/v7/calibration-study.js";
import { CANONICAL_REGISTER_BY_ARCHETYPE } from "../src/core/v7/registers.js";
import { computeV7VisualDigest } from "../src/core/v7/review-evidence.js";
import { loadV7ReviewPacket } from "../src/core/v7/review-packet.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

interface PanelRun {
  id: string;
  archetypeId: keyof typeof CANONICAL_REGISTER_BY_ARCHETYPE;
  registerId: string;
  pageKind: "marketing" | "editorial";
  status: "complete" | "failed";
  htmlDigest?: string;
}

interface PanelReport {
  decision: string;
  spentUsd: number;
  visionCalls: number;
  runs: PanelRun[];
}

const batchId = option("batch") ?? "asa-v7-agentic-visual-canary-v1";
if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(batchId)) throw new Error("Unsafe review batch id.");
const panelDirectory = resolve(option("panel") ?? "output/calibration/asa-v7-grok45-authoring-panel-v1");
const outputDirectory = resolve(option("output") ?? join("output", "calibration", batchId));
const assetsDirectory = join(outputDirectory, "items");
const captureDirectory = join(panelDirectory, "mechanical-smoke");
const panel = JSON.parse(await readFile(join(panelDirectory, "authoring-canary-report.json"), "utf8")) as PanelReport;
assert.equal(panel.decision, "pass", "The source authoring panel has not passed.");
assert.equal(panel.visionCalls, 0);

const canonical = panel.runs.filter((run) =>
  run.status === "complete" && CANONICAL_REGISTER_BY_ARCHETYPE[run.archetypeId] === run.registerId);
assert.equal(canonical.length, 6, `Expected six canonical runs, received ${canonical.length}.`);
assert.equal(new Set(canonical.map((run) => `${run.archetypeId}:${run.pageKind}`)).size, 6);
await mkdir(assetsDirectory, { recursive: true });

const items: V7StudyItem[] = [];
for (const run of canonical) {
  const itemId = `agentic-${run.registerId}-${run.pageKind}`;
  const sourceHtml = join(panelDirectory, "cells", run.id, "page.html");
  const previewPath = join("items", `${itemId}.html`);
  const html = await readFile(sourceHtml);
  assert.equal(v7Sha256(html), run.htmlDigest, `${itemId} source HTML digest mismatch.`);
  await copyFile(sourceHtml, join(outputDirectory, previewPath));
  const capturePaths: string[] = [];
  const captureBytes: Buffer[] = [];
  for (const viewport of ["narrow", "medium", "wide"] as const) {
    const source = join(captureDirectory, `${run.registerId}-${run.pageKind}-${viewport}.png`);
    const target = join(assetsDirectory, basename(source));
    const png = await readFile(source);
    assert.ok(png.length > 100, `${itemId}/${viewport} capture is invalid.`);
    await copyFile(source, target);
    capturePaths.push(relative(outputDirectory, target));
    captureBytes.push(png);
  }
  items.push({
    itemId,
    source: "v7-calibration",
    archetypeId: run.archetypeId,
    registerId: run.registerId,
    prompt: run.pageKind === "marketing"
      ? "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial."
      : "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.",
    previewPath,
    capturePaths,
    runId: run.id,
    caseId: `family-${run.pageKind}`,
    repeat: 1,
    digest: v7Sha256(html),
    visualDigest: computeV7VisualDigest(captureBytes),
  });
}

items.sort((left, right) => left.itemId.localeCompare(right.itemId));
const reviewers = ["reviewer-a", "reviewer-b"] as const;
const assignments = reviewers.map((reviewerId) => createV7BlindedAssignment(batchId, reviewerId, items, {
  includeControls: false,
  sequenceVersion: "agentic-visual-canary-rubric-v2",
}));
assert.ok(assignments.every((assignment) => assignment.items.length === 6));

const manifest = {
  schemaVersion: 1,
  batchId,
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
    sourcePanel: panelDirectory,
    sourcePanelReportDigest: v7Sha256(await readFile(join(panelDirectory, "authoring-canary-report.json"))),
    sourceMechanicalReportDigest: v7Sha256(await readFile(join(captureDirectory, "mechanical-smoke-report.json"))),
    author: { provider: "xai", modelId: "grok-4.5" },
    authoringSpendUsd: panel.spentUsd,
    visionCalls: 0,
    capturesReused: 18,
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
await mkdir(outputDirectory, { recursive: true });
const manifestPath = join(outputDirectory, "canary-manifest.json");
const temporary = `${manifestPath}.tmp`;
await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
await rename(temporary, manifestPath);

for (const reviewerId of reviewers) {
  const packet = await loadV7ReviewPacket(outputDirectory, batchId, reviewerId);
  assert.equal(packet.items.length, 6);
  assert.equal(packet.assignment.items.length, 6);
}

console.log(JSON.stringify({
  status: "ready",
  batchId,
  sourcePanel: panelDirectory,
  outputDirectory,
  items: items.length,
  captures: items.reduce((total, item) => total + item.capturePaths.length, 0),
  reviewers,
  externalApiCalls: 0,
}, null, 2));
