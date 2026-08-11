import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const SHA256 = /^sha256:[a-f0-9]{64}$/;
const sha256 = (value: Uint8Array) => `sha256:${createHash("sha256").update(value).digest("hex")}`;
const safeRunId = /^[A-Za-z0-9._-]+$/;

interface StudyItem { itemId?: unknown; source?: unknown; runId?: unknown; digest?: unknown; previewPath?: unknown }
interface ArtifactRef { digest?: unknown }
interface RunManifest {
  schemaVersion?: unknown; status?: unknown; runId?: unknown; tenantId?: unknown;
  objects?: { document?: ArtifactRef; compiled?: ArtifactRef; provenance?: ArtifactRef; html?: ArtifactRef };
}
interface SourceNode { id?: unknown; variant?: unknown; slots?: Record<string, SourceNode[]> }
interface SourceDocument { nodes?: SourceNode[]; artistry?: { escapeHatch?: unknown } }
interface CompiledNode { id?: unknown; slots?: Record<string, CompiledNode[]> }
interface CompiledDocument { nodes?: CompiledNode[] }

export interface AsaControlProvenanceItem {
  itemId: string; runId: string; runManifestDigest: string; documentDigest: string; compiledDigest: string;
  provenanceDigest: string; consideredNodes: number; authoredNodes: number; inheritedNodes: number; escapeCount: number;
}
export interface AsaControlProvenance {
  schemaVersion: 1;
  sourceTenantId: string;
  items: AsaControlProvenanceItem[];
  aggregate: { nodeCount: number; authoredNodes: number; inheritedNodes: number; authoredRatio: number; inheritedRatio: number;
    documents: number; escapeCount: number; escapeFrequency: number };
}

function flatten<T extends { slots?: Record<string, T[]> }>(nodes: readonly T[]): T[] {
  const flattened: T[] = [];
  const visit = (node: T): void => { flattened.push(node); Object.values(node.slots ?? {}).flat().forEach(visit); };
  nodes.forEach(visit);
  return flattened;
}

async function verifiedObject<T>(path: string, expected: unknown, label: string): Promise<{ value: T; digest: string }> {
  if (typeof expected !== "string" || !SHA256.test(expected)) throw new Error(`${label} has no valid immutable digest.`);
  const bytes = await readFile(path);
  const digest = sha256(bytes);
  if (digest !== expected) throw new Error(`${label} digest mismatch.`);
  return { value: JSON.parse(bytes.toString("utf8")) as T, digest };
}

export async function recoverAsaControlProvenance(studyRoot: string, runsRoot: string, sourceTenantId: string): Promise<AsaControlProvenance> {
  const study = JSON.parse(await readFile(join(studyRoot, "manifest.json"), "utf8")) as { items?: StudyItem[] };
  if (!Array.isArray(study.items)) throw new Error("Control study manifest is malformed.");
  const governed = study.items.filter((item) => item.source !== "v5-control");
  if (governed.length === 0) throw new Error("Control study has no governed V7 items.");
  const items: AsaControlProvenanceItem[] = [];
  for (const item of governed) {
    if (typeof item.itemId !== "string" || typeof item.runId !== "string" || !safeRunId.test(item.runId) ||
        typeof item.digest !== "string" || !SHA256.test(item.digest) || typeof item.previewPath !== "string") {
      throw new Error("Governed control item is malformed.");
    }
    const runRoot = join(runsRoot, item.runId);
    const manifestBytes = await readFile(join(runRoot, "manifest.json"));
    const runManifestDigest = sha256(manifestBytes);
    if (runManifestDigest !== item.digest) throw new Error(`${item.itemId} does not match its immutable source run manifest.`);
    const manifest = JSON.parse(manifestBytes.toString("utf8")) as RunManifest;
    if (manifest.schemaVersion !== 3 || manifest.status !== "complete" || manifest.runId !== item.runId || manifest.tenantId !== sourceTenantId) {
      throw new Error(`${item.itemId} source run identity/status is invalid.`);
    }
    const document = await verifiedObject<SourceDocument>(join(runRoot, "document.json"), manifest.objects?.document?.digest, `${item.itemId} document`);
    const compiled = await verifiedObject<CompiledDocument>(join(runRoot, "compiled.json"), manifest.objects?.compiled?.digest, `${item.itemId} compiled page`);
    const provenance = await verifiedObject<unknown>(join(runRoot, "provenance.json"), manifest.objects?.provenance?.digest, `${item.itemId} provenance`);
    const previewBytes = await readFile(join(studyRoot, item.previewPath));
    if (sha256(previewBytes) !== manifest.objects?.html?.digest) throw new Error(`${item.itemId} study HTML does not match its source run.`);
    if (!Array.isArray(document.value.nodes) || !Array.isArray(compiled.value.nodes)) throw new Error(`${item.itemId} node evidence is malformed.`);
    const sourceNodes = flatten(document.value.nodes);
    const compiledNodes = flatten(compiled.value.nodes);
    const sourceIds = sourceNodes.map((node) => node.id);
    const compiledIds = compiledNodes.map((node) => node.id);
    if (sourceIds.some((id) => typeof id !== "string") || new Set(sourceIds).size !== sourceIds.length ||
        JSON.stringify([...sourceIds].sort()) !== JSON.stringify([...compiledIds].sort())) throw new Error(`${item.itemId} source/compiled node lineage mismatch.`);
    const authoredNodes = sourceNodes.filter((node) => Object.hasOwn(node, "variant")).length;
    const inheritedNodes = sourceNodes.length - authoredNodes;
    items.push({ itemId: item.itemId, runId: item.runId, runManifestDigest, documentDigest: document.digest,
      compiledDigest: compiled.digest, provenanceDigest: provenance.digest, consideredNodes: sourceNodes.length,
      authoredNodes, inheritedNodes, escapeCount: document.value.artistry?.escapeHatch ? 1 : 0 });
  }
  const nodeCount = items.reduce((sum, item) => sum + item.consideredNodes, 0);
  const authoredNodes = items.reduce((sum, item) => sum + item.authoredNodes, 0);
  const inheritedNodes = items.reduce((sum, item) => sum + item.inheritedNodes, 0);
  const escapeCount = items.reduce((sum, item) => sum + item.escapeCount, 0);
  if (nodeCount === 0 || authoredNodes + inheritedNodes !== nodeCount) throw new Error("Recovered control provenance has no valid node denominator.");
  return { schemaVersion: 1, sourceTenantId, items, aggregate: { nodeCount, authoredNodes, inheritedNodes,
    authoredRatio: authoredNodes / nodeCount, inheritedRatio: inheritedNodes / nodeCount,
    documents: items.length, escapeCount, escapeFrequency: escapeCount / items.length } };
}
