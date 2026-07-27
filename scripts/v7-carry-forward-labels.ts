import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { isV7HumanLabel } from "../src/core/v7/calibration-study.js";
import { carryForwardV7HumanLabel, computeV7VisualDigest, orderedV7ReviewEvidencePaths } from "../src/core/v7/review-evidence.js";
import { loadV7RegisterCanaryManifest } from "../src/core/v7/review-packet.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

async function visualDigest(root: string, item: Parameters<typeof orderedV7ReviewEvidencePaths>[0] & { visualDigest?: string }): Promise<string> {
  const captures = await Promise.all(orderedV7ReviewEvidencePaths(item).map((path) => readFile(join(root, path))));
  const actual = computeV7VisualDigest(captures);
  if (item.visualDigest && item.visualDigest !== actual) throw new Error(`Manifest visual digest does not match captures under ${root}.`);
  return actual;
}

const sourceRootValues = (option("from-roots") ?? option("from-root") ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const sourceRoots = sourceRootValues.map((value) => resolve(value));
const targetRoot = resolve(option("to-root") ?? "");
if (sourceRoots.length === 0 || !option("to-root")) {
  throw new Error("Use --from-root=<reviewed packet> or --from-roots=<packet-a,packet-b> with --to-root=<fresh packet>.");
}
if (new Set(sourceRoots).size !== sourceRoots.length) throw new Error("Carry-forward source packets must be unique.");
if (sourceRoots.includes(targetRoot)) throw new Error("Source and target review packets must differ.");

const sources = await Promise.all(sourceRoots.map(async (root) => ({
  root,
  manifest: await loadV7RegisterCanaryManifest(root),
})));
const target = await loadV7RegisterCanaryManifest(targetRoot);
const targetItems = new Map(target.items.map((item) => [item.itemId, item]));
const carriedItemIds = new Set<string>();
const changedItemIds = new Set<string>();
const usedSourceBatchIds = new Set<string>();
const reviewerCounts: Record<string, number> = {};
let carriedForwardReviews = 0;

for (const targetAssignment of target.assignments) {
  const labelRoot = join(targetRoot, "labels", targetAssignment.reviewerId);
  await mkdir(labelRoot, { recursive: true });
  let reviewerCount = 0;
  for (const targetAssigned of targetAssignment.items) {
    const targetItem = targetItems.get(targetAssigned.itemId);
    if (!targetItem) {
      changedItemIds.add(targetAssigned.itemId);
      continue;
    }
    const targetVisualDigest = await visualDigest(targetRoot, targetItem);
    let carried = false;
    for (const source of sources) {
      const sourceItem = source.manifest.items.find((item) => item.itemId === targetAssigned.itemId);
      const sourceAssignment = source.manifest.assignments.find((assignment) =>
        assignment.reviewerId === targetAssignment.reviewerId
      );
      const sourceAssigned = sourceAssignment?.items.find((item) => item.itemId === targetAssigned.itemId);
      if (!sourceItem || !sourceAssignment || !sourceAssigned) continue;
      const sourceVisualDigest = await visualDigest(source.root, sourceItem);
      if (sourceVisualDigest !== targetVisualDigest) continue;
      const sourceLabelPath = join(source.root, "labels", sourceAssignment.reviewerId, `${sourceAssigned.blindId}.json`);
      const value = JSON.parse(await readFile(sourceLabelPath, "utf8")) as unknown;
      if (!isV7HumanLabel(value)) throw new Error(`Invalid source label ${sourceAssignment.reviewerId}/${sourceAssigned.blindId}.`);
      const carriedLabel = carryForwardV7HumanLabel({
        label: value,
        sourceAssignment,
        targetAssignment,
        itemId: targetAssigned.itemId,
        sourceVisualDigest,
        targetVisualDigest,
      });
      const output = join(labelRoot, `${targetAssigned.blindId}.json`);
      const temporary = `${output}.tmp`;
      await writeFile(temporary, `${JSON.stringify(carriedLabel, null, 2)}\n`, "utf8");
      await rename(temporary, output);
      carriedItemIds.add(targetAssigned.itemId);
      usedSourceBatchIds.add(source.manifest.batchId);
      carriedForwardReviews += 1;
      reviewerCount += 1;
      carried = true;
      break;
    }
    if (!carried) {
      changedItemIds.add(targetAssigned.itemId);
    }
  }
  reviewerCounts[targetAssignment.reviewerId] = reviewerCount;
}

const report = {
  schemaVersion: 2,
  sourceBatchIds: [...usedSourceBatchIds].sort(),
  sourceRoots: sourceRoots.map((root) => relative(targetRoot, root)),
  targetBatchId: target.batchId,
  rubricVersions: [...new Set(target.assignments.map((assignment) => assignment.rubricVersion))],
  carriedForwardReviews,
  requiredReviews: target.assignments.reduce((total, assignment) => total + assignment.items.length, 0),
  reviewerCounts,
  carriedItemIds: [...carriedItemIds].sort(),
  changedItemIds: [...changedItemIds].sort(),
};
const reportPath = join(targetRoot, "carry-forward-report.json");
const reportTemporary = `${reportPath}.tmp`;
await writeFile(reportTemporary, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await rename(reportTemporary, reportPath);
console.log(JSON.stringify(report, null, 2));
