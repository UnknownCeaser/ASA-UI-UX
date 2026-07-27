import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  analyzeV7RegisterCanary,
  isV7HumanLabel,
  type V7HumanLabel,
} from "../src/core/v7/calibration-study.js";
import { loadV7RegisterCanaryManifest } from "../src/core/v7/review-packet.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

const root = resolve(option("root") ?? "output/v7-register-canary");
const requestedBatchId = option("batch") ?? "v7-register-canary";
const manifest = await loadV7RegisterCanaryManifest(root);
if (manifest.batchId !== requestedBatchId) throw new Error("Register canary batch identity mismatch.");

const labels: V7HumanLabel[] = [];
let carriedForwardReviews = 0;
for (const assignment of manifest.assignments) {
  for (const item of assignment.items) {
    try {
      const value = JSON.parse(await readFile(join(root, "labels", assignment.reviewerId, `${item.blindId}.json`), "utf8")) as unknown;
      if (!isV7HumanLabel(value) || value.batchId !== manifest.batchId || value.reviewerId !== assignment.reviewerId || value.blindId !== item.blindId) {
        throw new Error(`Invalid label for ${assignment.reviewerId}/${item.blindId}.`);
      }
      if (value.carriedForwardFrom) {
        const studyItem = manifest.items.find((candidate) => candidate.itemId === item.itemId);
        if (!studyItem?.visualDigest || studyItem.visualDigest !== value.carriedForwardFrom.visualDigest) {
          throw new Error(`Carried label visual digest mismatch for ${assignment.reviewerId}/${item.blindId}.`);
        }
        carriedForwardReviews += 1;
      }
      labels.push(value);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

const report = analyzeV7RegisterCanary(manifest.assignments, labels, manifest.items);
const result = {
  schemaVersion: 1,
  batchId: manifest.batchId,
  analyzedAt: new Date().toISOString(),
  receivedReviews: labels.length,
  requiredReviews: manifest.items.length * manifest.assignments.length,
  carriedForwardReviews,
  freshReviews: labels.length - carriedForwardReviews,
  ...report,
};
await mkdir(root, { recursive: true });
const target = join(root, "human-analysis.json");
const temporary = `${target}.tmp`;
await writeFile(temporary, `${JSON.stringify(result, null, 2)}\n`, "utf8");
await rename(temporary, target);
console.log(JSON.stringify(result, null, 2));
