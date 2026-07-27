import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import {
  isV7HumanLabel,
  type V7HumanLabel,
} from "../src/core/v7/calibration-study.js";
import {
  analyzeV7JudgeCalibration,
  V7_JUDGE_CALIBRATION_POLICY,
  type V7JudgeCalibrationDecision,
  type V7JudgeCalibrationFixture,
} from "../src/core/v7/judge-calibration.js";
import { computeV7VisualDigest } from "../src/core/v7/review-evidence.js";
import { loadV7RegisterCanaryManifest } from "../src/core/v7/review-packet.js";
import { getArchetypeRegister } from "../src/core/v7/profiles.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, child]) => child !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
    .join(",")}}`;
}

function sha256(value: string | Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${canonical(value)}\n`, "utf8");
  await rename(temporary, path);
}

async function jsonFiles(path: string): Promise<string[]> {
  const files: string[] = [];
  const entries = await readdir(path, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  for (const entry of entries) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) files.push(...await jsonFiles(child));
    else if (entry.isFile() && entry.name.endsWith(".json")) files.push(child);
  }
  return files.sort();
}

interface SourceSelection {
  root: string;
  expectedReleaseWorthy: boolean;
  itemIds: "all" | readonly string[];
  optionalUntilReviewed?: boolean;
}

const selections: SourceSelection[] = [
  {
    root: "output/calibration/asa-v7-agentic-visual-canary-v2",
    expectedReleaseWorthy: true,
    itemIds: "all",
  },
  {
    root: "output/calibration/asa-v7-agentic-visual-canary-v1",
    expectedReleaseWorthy: false,
    itemIds: ["agentic-swiss-gone-feral-marketing"],
  },
  {
    root: "output/v7-register-canary-v4-5-final",
    expectedReleaseWorthy: false,
    itemIds: ["contemporary-revival-marketing"],
  },
  {
    root: "output/v7-register-canary-v5-current",
    expectedReleaseWorthy: false,
    itemIds: ["zurich-constructive-editorial"],
  },
  {
    root: "output/calibration/asa-v7-judge-art-deco-negative-v1",
    expectedReleaseWorthy: false,
    itemIds: ["control-gatsby-maximal-marketing-clipped-display"],
    optionalUntilReviewed: true,
  },
];

const outputRoot = resolve(option("output") ?? "output/calibration/asa-v7-judge-rubric-v2-fixtures");
const fixtures: V7JudgeCalibrationFixture[] = [];
const sourceManifests: Array<{ batchId: string; root: string; digest: string }> = [];

for (const selection of selections) {
  const root = resolve(selection.root);
  const manifestBytes = await readFile(join(root, "canary-manifest.json"));
  const manifest = await loadV7RegisterCanaryManifest(root);
  sourceManifests.push({ batchId: manifest.batchId, root: relative(process.cwd(), root), digest: sha256(manifestBytes) });
  const assignedItemByBlind = new Map(manifest.assignments.flatMap((assignment) =>
    assignment.items.map((item) => [`${assignment.reviewerId}\u0000${item.blindId}`, item.itemId] as const)));
  const labelsByItem = new Map<string, V7HumanLabel[]>();
  for (const path of await jsonFiles(join(root, "labels"))) {
    const label = JSON.parse(await readFile(path, "utf8")) as unknown;
    if (!isV7HumanLabel(label) || label.rubricVersion !== 2) continue;
    const itemId = assignedItemByBlind.get(`${label.reviewerId}\u0000${label.blindId}`);
    if (!itemId) continue;
    labelsByItem.set(itemId, [...(labelsByItem.get(itemId) ?? []), label]);
  }
  const selected = selection.itemIds === "all"
    ? manifest.items
    : selection.itemIds.map((itemId) => {
        const item = manifest.items.find((candidate) => candidate.itemId === itemId);
        assert.ok(item, `${manifest.batchId} is missing selected item ${itemId}.`);
        return item;
      });
  for (const item of selected) {
    const labels = labelsByItem.get(item.itemId) ?? [];
    if (selection.optionalUntilReviewed && new Set(labels.map((label) => label.reviewerId)).size < 2) continue;
    assert.equal(new Set(labels.map((label) => label.reviewerId)).size, 2, `${manifest.batchId}/${item.itemId} requires two rubric-v2 reviewers.`);
    assert.ok(labels.every((label) => label.releaseWorthy === selection.expectedReleaseWorthy), `${manifest.batchId}/${item.itemId} lacks consensus human release evidence.`);
    assert.ok(item.registerId && item.visualDigest, `${manifest.batchId}/${item.itemId} lacks register or visual provenance.`);
    assert.equal(item.capturePaths.length, 3, `${manifest.batchId}/${item.itemId} must have three viewport captures.`);
    const captureFiles = item.capturePaths.map((path) => join(root, path));
    const captureBytes = await Promise.all(captureFiles.map((path) => readFile(path)));
    assert.equal(computeV7VisualDigest(captureBytes), item.visualDigest, `${manifest.batchId}/${item.itemId} visual digest mismatch.`);
    const pageKind = item.itemId.endsWith("-editorial") ? "editorial" as const : "marketing" as const;
    const register = getArchetypeRegister(item.archetypeId, item.registerId);
    assert.ok(register, `${manifest.batchId}/${item.itemId} has no governed register profile.`);
    const evidenceNodeIds = pageKind === "marketing"
      ? ["nav_main", "hero_main", "features_main"]
      : ["nav_main", "masthead_main", "stories_main"];
    const previewFile = join(root, item.previewPath);
    const html = await readFile(previewFile, "utf8");
    for (const nodeId of evidenceNodeIds) {
      assert.match(html, new RegExp(`data-asa-node=["']${nodeId}["']`), `${manifest.batchId}/${item.itemId} lacks evidence node ${nodeId}.`);
    }
    const mean = (select: (label: V7HumanLabel) => number): number =>
      Number((labels.reduce((sum, label) => sum + select(label), 0) / labels.length).toFixed(4));
    fixtures.push({
      fixtureId: `${selection.expectedReleaseWorthy ? "positive" : "negative"}-${item.itemId}-${item.visualDigest.slice(7, 15)}`,
      evidenceDigest: item.visualDigest,
      archetypeId: item.archetypeId,
      registerId: item.registerId,
      pageKind,
      expectedReleaseWorthy: selection.expectedReleaseWorthy,
      humanRubricVersion: 2,
      reviewerIds: labels.map((label) => label.reviewerId).sort(),
      sourceBatchId: manifest.batchId,
      sourceItemId: item.itemId,
      previewPath: relative(process.cwd(), previewFile),
      capturePaths: captureFiles.map((path) => relative(process.cwd(), path)),
      signatureMoveId: register.signatureMoveIds[pageKind],
      evidenceNodeIds,
      verifierRubric: register.verifierRubric,
      humanMeans: {
        archetypeFidelity: mean((label) => label.archetypeFidelity),
        signatureLegibility: mean((label) => label.signatureLegibility),
        genericity: mean((label) => label.genericity),
        hierarchyUsability: mean((label) => label.hierarchyUsability),
        responsiveCoherence: mean((label) => label.responsiveCoherence),
      },
      defects: [...new Set(labels.flatMap((label) => label.defects))].sort(),
    });
  }
}

fixtures.sort((left, right) => Number(right.expectedReleaseWorthy) - Number(left.expectedReleaseWorthy) || left.fixtureId.localeCompare(right.fixtureId));
assert.ok(fixtures.length === 9 || fixtures.length === 10, `Expected nine reviewed fixtures plus at most one pending Art Deco control; received ${fixtures.length}.`);
assert.equal(new Set(fixtures.map((fixture) => fixture.evidenceDigest)).size, fixtures.length);

const priorReportPath = resolve("output/calibration/asa-v7-agentic-visual-canary-v2/vision-judge-grok45-v1/vision-judge-report.json");
const priorReport = JSON.parse(await readFile(priorReportPath, "utf8")) as {
  rubricComparison?: { modelRubricVersion?: number };
  comparisons?: Array<{ itemId: string; model: { releaseWorthy: boolean } }>;
};
const positiveFixtureByItem = new Map(fixtures.filter((fixture) => fixture.expectedReleaseWorthy).map((fixture) => [fixture.sourceItemId, fixture]));
const legacyDecisions: V7JudgeCalibrationDecision[] = (priorReport.comparisons ?? []).flatMap((comparison) => {
  const fixture = positiveFixtureByItem.get(comparison.itemId);
  return fixture ? [{
    fixtureId: fixture.fixtureId,
    releaseRecommendation: comparison.model.releaseWorthy,
    modelRubricVersion: priorReport.rubricComparison?.modelRubricVersion ?? 1,
  }] : [];
});
const baseline = analyzeV7JudgeCalibration(fixtures, legacyDecisions);
assert.equal(baseline.eligible, false, "Rubric-v1 partial evidence must not become promotion authority.");

const coverage = {
  archetypes: [...new Set(fixtures.map((fixture) => fixture.archetypeId))].sort(),
  negativeArchetypes: [...new Set(fixtures.filter((fixture) => !fixture.expectedReleaseWorthy).map((fixture) => fixture.archetypeId))].sort(),
};
const negativeCoverageGaps = coverage.archetypes.filter((archetype) => !coverage.negativeArchetypes.includes(archetype));
const manifest = {
  schemaVersion: 1,
  fixtureSetId: "asa-v7-judge-rubric-v2-fixtures",
  state: coverage.archetypes.every((archetype) => coverage.negativeArchetypes.includes(archetype))
    ? "ready-for-rubric-v2-canary"
    : "blocked-on-negative-coverage",
  generatedAt: new Date().toISOString(),
  externalApiCalls: 0,
  sources: sourceManifests,
  fixtures,
  coverage: {
    ...coverage,
    negativeCoverageGaps,
  },
  governance: {
    humanRubricVersion: 2,
    requiredModelRubricVersion: 2,
    thresholdsUnchanged: true,
    modelOnlyRejectionsExcluded: true,
    copiedLabelsDeduplicatedByEvidenceDigest: true,
    limitation: negativeCoverageGaps.length > 0
      ? `Consensus human-negative coverage is still missing for: ${negativeCoverageGaps.join(", ")}.`
      : "Human consensus is complete; rubric-v2 model decisions are still required before judge promotion.",
  },
  canaryPolicy: V7_JUDGE_CALIBRATION_POLICY,
};
await Promise.all([
  writeJson(join(outputRoot, "fixture-manifest.json"), manifest),
  writeJson(join(outputRoot, "provider-free-baseline.json"), {
    schemaVersion: 1,
    fixtureSetId: manifest.fixtureSetId,
    externalApiCalls: 0,
    sourceJudgeReport: relative(process.cwd(), priorReportPath),
    description: "Partial rubric-v1 replay over the six positive fixtures. It is deliberately ineligible for rubric-v2 promotion.",
    decisions: legacyDecisions,
    analysis: baseline,
  }),
]);
console.log(JSON.stringify({
  status: manifest.state,
  outputRoot,
  fixtures: { total: fixtures.length, positive: fixtures.filter((fixture) => fixture.expectedReleaseWorthy).length, negative: fixtures.filter((fixture) => !fixture.expectedReleaseWorthy).length },
  coverage: manifest.coverage,
  providerFreeBaseline: baseline,
  externalApiCalls: 0,
}, null, 2));
