/**
 * Emits the bounded repair brief for a reviewed calibration batch. Provider-free and read-only: it
 * makes no API calls, writes only its own brief, and proposes no edits. The brief is what a repair
 * agent reads; the edit surface it declares is the boundary that agent may not cross.
 *
 *   npm run v7:family-repair -- --root=output/<batch> --batch=<batch>
 */
import { readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildFamilyRepairBrief } from "../src/core/v7/family-repair.js";
import { isV7HumanLabel, type V7HumanLabel } from "../src/core/v7/calibration-study.js";
import { loadV7RegisterCanaryManifest } from "../src/core/v7/review-packet.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

const root = resolve(option("root") ?? "output/v7-register-canary");
const manifest = await loadV7RegisterCanaryManifest(root);
const batchId = option("batch") ?? manifest.batchId;
if (manifest.batchId !== batchId) throw new Error("Batch identity mismatch between manifest and --batch.");

const labels: V7HumanLabel[] = [];
for (const assignment of manifest.assignments) {
  for (const item of assignment.items) {
    try {
      const value = JSON.parse(await readFile(join(root, "labels", assignment.reviewerId, `${item.blindId}.json`), "utf8")) as unknown;
      if (isV7HumanLabel(value)) labels.push(value);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

const brief = buildFamilyRepairBrief({ batchId, assignments: manifest.assignments, labels, items: manifest.items });
const target = join(root, "family-repair-brief.json");
const temporary = `${target}.tmp`;
await writeFile(temporary, `${JSON.stringify(brief, null, 2)}\n`, "utf8");
await rename(temporary, target);

// A brief with nothing in it is the good outcome, and must read as one rather than as a broken run.
if (!brief.complete) {
  console.error(`[asa:v7:family-repair] WARNING: ${batchId} is not fully reviewed; the brief is provisional.`);
}
console.log(JSON.stringify({
  batchId,
  archetypeId: brief.archetypeId,
  complete: brief.complete,
  reviews: labels.length,
  familyShortfalls: brief.familyShortfalls,
  patterns: brief.patterns,
  registers: brief.registers.map((register) => ({
    registerId: register.registerId,
    totalDeficit: register.totalDeficit,
    shortfalls: register.shortfalls.map((item) => `${item.axis} ${item.value} vs ${item.threshold}${item.unanimous ? " (unanimous)" : ""}`),
    consensusBlockingDefects: register.consensusBlockingDefects,
    distinctivenessDefects: register.distinctivenessDefects,
  })),
  verdict: brief.familyShortfalls.length === 0 && brief.registers.length === 0
    ? "no repair indicated — this family passes its axes with no consensus defects"
    : "repair indicated — see family-repair-brief.json for evidence and the bounded edit surface",
  briefPath: target,
}, null, 2));
