import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { computeV7VisualDigest } from "./review-evidence.js";

const SHA256 = /^sha256:[a-f0-9]{64}$/;
const sha256 = (value: string | Buffer) => `sha256:${createHash("sha256").update(value).digest("hex")}`;

export interface AsaFrozenControlFile { path: string; bytes: number; digest: string }
export interface AsaFrozenControlItem {
  itemId: string;
  arm: "frozen-v5" | "governed-v7";
  prompt: string;
  artifactPath: string;
  artifactDigest: string;
  declaredSourceDigest: string;
  capturePaths: string[];
  visualDigest: string | null;
}
export interface AsaControlFreezeManifest {
  schemaVersion: 1;
  batchId: string;
  sourceTreeDigest: string;
  files: AsaFrozenControlFile[];
  items: AsaFrozenControlItem[];
  evidence: {
    authorModel: unknown;
    visualJudgeModel: unknown;
    latencyMs: unknown;
    costUsd: unknown;
    reviewerALabels: number;
    reviewerBLabels: number;
    authorshipMetricsPresent: boolean;
    escapeMetricsPresent: boolean;
  };
  complete: boolean;
  blockers: string[];
}

type StudyItem = { itemId?: unknown; source?: unknown; prompt?: unknown; previewPath?: unknown; digest?: unknown; capturePaths?: unknown };
type StudyManifest = { batchId?: unknown; items?: unknown; models?: { author?: unknown; visualJudge?: unknown } };
type CaptureIndexItem = { itemId?: unknown; artifactDigest?: unknown; capturePaths?: unknown };
type CaptureIndex = { schemaVersion?: unknown; items?: unknown };

async function readCaptureIndex(root: string): Promise<Map<string, CaptureIndexItem>> {
  let parsed: CaptureIndex;
  try { parsed = JSON.parse(await readFile(join(root, "mcp-control-captures.json"), "utf8")) as CaptureIndex; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Map();
    throw error;
  }
  if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.items)) throw new Error("Control capture index is malformed.");
  const entries = new Map<string, CaptureIndexItem>();
  for (const item of parsed.items as CaptureIndexItem[]) {
    if (typeof item.itemId !== "string" || typeof item.artifactDigest !== "string" || !SHA256.test(item.artifactDigest) ||
        !Array.isArray(item.capturePaths) || !item.capturePaths.every((path) => typeof path === "string") ||
        entries.has(item.itemId)) throw new Error("Control capture index is malformed.");
    entries.set(item.itemId, item);
  }
  return entries;
}

async function filesBelow(root: string): Promise<string[]> {
  const files: string[] = [];
  const visit = async (directory: string): Promise<void> => {
    for (const name of (await readdir(directory)).sort()) {
      const path = join(directory, name);
      const info = await stat(path);
      if (info.isDirectory()) await visit(path);
      else if (info.isFile() && name !== "mcp-control-freeze.json") files.push(path);
    }
  };
  await visit(root);
  return files;
}

const boundedRate = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

function containsValidMetric(value: unknown, kind: "authorship" | "escape", depth = 0): boolean {
  if (!value || typeof value !== "object" || depth > 12) return false;
  const record = value as Record<string, unknown>;
  if (kind === "authorship" && boundedRate(record.authoredRatio) && boundedRate(record.inheritedRatio) &&
      Math.abs(record.authoredRatio + record.inheritedRatio - 1) <= 0.000_001) return true;
  if (kind === "escape" && (boundedRate(record.escapeFrequency) || boundedRate(record.escapeRate))) return true;
  if (kind === "escape" && Number.isInteger(record.escapeCount) && (record.escapeCount as number) >= 0 &&
      Number.isInteger(record.nodeCount) && (record.nodeCount as number) > 0 && (record.escapeCount as number) <= (record.nodeCount as number)) return true;
  return Object.values(record).some((child) => containsValidMetric(child, kind, depth + 1));
}

async function labelCount(root: string, reviewer: string): Promise<number> {
  try { return (await readdir(join(root, "labels", reviewer))).filter((name) => name.endsWith(".json")).length; }
  catch { return 0; }
}

export async function freezeAsaControlStudy(root: string, expected = { v5: 12, governedV7: 5 }): Promise<AsaControlFreezeManifest> {
  const manifest = JSON.parse(await readFile(join(root, "manifest.json"), "utf8")) as StudyManifest;
  const report = JSON.parse(await readFile(join(root, "canary-report.json"), "utf8")) as Record<string, unknown>;
  let recoveredProvenance: unknown = null;
  try { recoveredProvenance = JSON.parse(await readFile(join(root, "mcp-control-provenance.json"), "utf8")); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  if (typeof manifest.batchId !== "string" || !Array.isArray(manifest.items)) throw new Error("Control study manifest is malformed.");
  const paths = await filesBelow(root);
  const files: AsaFrozenControlFile[] = [];
  const tree = createHash("sha256");
  for (const path of paths) {
    const bytes = await readFile(path);
    const relativePath = relative(root, path);
    files.push({ path: relativePath, bytes: bytes.byteLength, digest: sha256(bytes) });
    tree.update(relativePath).update("\0").update(bytes).update("\0");
  }
  const fileByPath = new Map(files.map((file) => [file.path, file]));
  const captureIndex = await readCaptureIndex(root);
  const blockers = new Set<string>();
  const items: AsaFrozenControlItem[] = [];
  for (const raw of manifest.items as StudyItem[]) {
    if (typeof raw.itemId !== "string" || typeof raw.prompt !== "string" || typeof raw.previewPath !== "string" ||
        typeof raw.digest !== "string" || !SHA256.test(raw.digest) || !Array.isArray(raw.capturePaths) ||
        !raw.capturePaths.every((path) => typeof path === "string")) throw new Error("Control study item is malformed.");
    const arm = raw.source === "v5-control" ? "frozen-v5" : "governed-v7";
    const artifact = fileByPath.get(raw.previewPath);
    if (!artifact) blockers.add(`MISSING_ARTIFACT:${raw.itemId}`);
    else if (arm === "frozen-v5" && artifact.digest !== raw.digest) blockers.add(`ARTIFACT_DIGEST_MISMATCH:${raw.itemId}`);
    const indexed = captureIndex.get(raw.itemId);
    const capturePaths = (raw.capturePaths as string[]).length > 0
      ? [...raw.capturePaths] as string[]
      : indexed?.capturePaths as string[] | undefined ?? [];
    if (indexed && indexed.artifactDigest !== (artifact?.digest ?? raw.digest)) blockers.add(`CAPTURE_ARTIFACT_DIGEST_MISMATCH:${raw.itemId}`);
    const captures = capturePaths.map((path) => fileByPath.get(path));
    if (captures.length === 0 || captures.some((capture) => !capture)) blockers.add(`VISUAL_EVIDENCE_MISSING:${raw.itemId}`);
    const captureBytes = captures.every(Boolean) ? await Promise.all(capturePaths.map((path) => readFile(join(root, path)))) : [];
    items.push({ itemId: raw.itemId, arm, prompt: raw.prompt, artifactPath: raw.previewPath,
      artifactDigest: artifact?.digest ?? raw.digest, declaredSourceDigest: raw.digest,
      capturePaths,
      visualDigest: captureBytes.length ? computeV7VisualDigest(captureBytes) : null });
  }
  const v5Count = items.filter((item) => item.arm === "frozen-v5").length;
  const governedCount = items.filter((item) => item.arm === "governed-v7").length;
  if (v5Count !== expected.v5) blockers.add(`V5_CONTROL_COUNT:${v5Count}/${expected.v5}`);
  if (governedCount !== expected.governedV7) blockers.add(`GOVERNED_V7_CONTROL_COUNT:${governedCount}/${expected.governedV7}`);
  const reviewerALabels = await labelCount(root, "reviewer-a");
  const reviewerBLabels = await labelCount(root, "reviewer-b");
  if (reviewerALabels < v5Count + governedCount) blockers.add("PRIMARY_REVIEWER_LABELS_INCOMPLETE");
  if (reviewerBLabels < governedCount) blockers.add("SECONDARY_REVIEWER_LABELS_INCOMPLETE");
  const distributions = report["authoredCandidateDistributions"] as Record<string, unknown> | undefined;
  if (!manifest.models?.author || !manifest.models.visualJudge) blockers.add("MODEL_CONFIGURATION_MISSING");
  if (!distributions?.["latencyMs"]) blockers.add("LATENCY_EVIDENCE_MISSING");
  if (!distributions?.["costUsd"]) blockers.add("COST_EVIDENCE_MISSING");
  const metricEvidence = { report, recoveredProvenance };
  const authorshipMetricsPresent = containsValidMetric(metricEvidence, "authorship");
  const escapeMetricsPresent = containsValidMetric(metricEvidence, "escape");
  if (!authorshipMetricsPresent) blockers.add("AUTHORSHIP_RATIO_EVIDENCE_MISSING");
  if (!escapeMetricsPresent) blockers.add("ESCAPE_FREQUENCY_EVIDENCE_MISSING");
  const blockerList = [...blockers].sort();
  return { schemaVersion: 1, batchId: manifest.batchId, sourceTreeDigest: `sha256:${tree.digest("hex")}`,
    files, items, evidence: { authorModel: manifest.models?.author ?? null, visualJudgeModel: manifest.models?.visualJudge ?? null,
      latencyMs: distributions?.["latencyMs"] ?? null, costUsd: distributions?.["costUsd"] ?? null,
      reviewerALabels, reviewerBLabels, authorshipMetricsPresent, escapeMetricsPresent },
    complete: blockerList.length === 0, blockers: blockerList };
}
