import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import {
  buildHistoricalEvidenceIndex,
  type HistoricalArtifactEvidence,
  type HistoricalHumanObservation,
  type HistoricalRegisterRunInput,
} from "../src/core/v7/historical-evidence.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

async function readJson<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

async function directories(path: string): Promise<string[]> {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(path, entry.name))
      .sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function jsonFilesRecursive(path: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(path, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  })) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) files.push(...await jsonFilesRecursive(child));
    else if (entry.isFile() && entry.name.endsWith(".json")) files.push(child);
  }
  return files.sort();
}

type Ledger = {
  batchId: string;
  runs: Array<{ id: string; status: string; costUsd: number; error?: string; reason?: string }>;
};

type DocumentArtifact = {
  kind?: string;
  identity?: { archetypeId?: string };
  style?: { registerId?: string };
  artistry?: { signatureMoveId?: string };
};

type CompiledArtifact = {
  distinctiveness?: { compositionFingerprint?: string; signatureMoveId?: string };
};

type ArtistryArtifact = {
  decision?: string;
  repairs?: unknown[];
  rendered?: {
    candidates?: Array<{
      archetypeId?: string;
      evidence?: {
        verifierScore?: number;
        signatureLegibilityScore?: number;
        genericityScore?: number;
      };
      assessment?: { minimumPairwiseDistance?: number };
      judgement?: {
        verifierScore?: number;
        signatureLegibilityScore?: number;
        genericityScore?: number;
        findings?: Array<{ category?: string; message?: string; viewports?: string[] }>;
        provenance?: { provider?: string; modelId?: string; rubricVersion?: number; promptDigest?: string };
      };
      captures?: Array<{ viewport?: string; width?: number; height?: number; fullPage?: { digest?: string } }>;
    }>;
  };
};

type ProvenanceArtifact = {
  outputs?: { captures?: string; compiled?: string };
};

function relativePath(path: string): string {
  return relative(process.cwd(), path).replaceAll("\\", "/");
}

async function loadArtifact(path: string): Promise<HistoricalArtifactEvidence | undefined> {
  const [document, compiled, artistry, provenance] = await Promise.all([
    readJson<DocumentArtifact>(join(path, "document.json")),
    readJson<CompiledArtifact>(join(path, "compiled.json")),
    readJson<ArtistryArtifact>(join(path, "artistry.json")),
    readJson<ProvenanceArtifact>(join(path, "provenance.json")),
  ]);
  const archetypeId = document?.identity?.archetypeId;
  const registerId = document?.style?.registerId;
  const pageKind = document?.kind;
  if (!document || !compiled || !artistry || !archetypeId || !registerId || (pageKind !== "marketing" && pageKind !== "editorial")) return undefined;
  const candidate = artistry.rendered?.candidates?.find((item) => item.archetypeId === archetypeId);
  const evidence = candidate?.evidence;
  const judgement = candidate?.judgement;
  const provenanceJudge = judgement?.provenance;
  const verifierScore = evidence?.verifierScore ?? judgement?.verifierScore;
  const signatureLegibilityScore = evidence?.signatureLegibilityScore ?? judgement?.signatureLegibilityScore;
  const genericityScore = evidence?.genericityScore ?? judgement?.genericityScore;
  const minimumPairwiseDistance = candidate?.assessment?.minimumPairwiseDistance;
  const hasJudge = provenanceJudge?.provider && provenanceJudge.modelId && Number.isFinite(verifierScore) &&
    Number.isFinite(signatureLegibilityScore) && Number.isFinite(genericityScore) && Number.isFinite(minimumPairwiseDistance);
  return {
    artifactPath: relativePath(path),
    archetypeId,
    registerId,
    pageKind,
    signatureMoveId: document.artistry?.signatureMoveId ?? compiled.distinctiveness?.signatureMoveId ?? "unknown",
    compositionFingerprint: compiled.distinctiveness?.compositionFingerprint ?? "unknown",
    ...(provenance?.outputs?.captures ? { captureDigest: provenance.outputs.captures } : {}),
    captures: (candidate?.captures ?? []).flatMap((capture) =>
      capture.viewport && Number.isFinite(capture.width) && Number.isFinite(capture.height) && capture.fullPage?.digest
        ? [{ viewport: capture.viewport, width: capture.width!, height: capture.height!, fullPageDigest: capture.fullPage.digest }]
        : []
    ),
    ...(provenance?.outputs?.compiled ? { documentDigest: provenance.outputs.compiled } : {}),
    repairCount: artistry.repairs?.length ?? 0,
    artistryDecision: artistry.decision === "accepted" ? "accepted" : artistry.decision === "rejected" ? "rejected" : "unassessed",
    ...(hasJudge ? {
      judge: {
        provider: provenanceJudge!.provider!,
        modelId: provenanceJudge!.modelId!,
        rubricVersion: provenanceJudge!.rubricVersion ?? 0,
        ...(provenanceJudge!.promptDigest ? { promptDigest: provenanceJudge!.promptDigest } : {}),
        verifierScore: verifierScore!,
        signatureLegibilityScore: signatureLegibilityScore!,
        genericityScore: genericityScore!,
        minimumPairwiseDistance: minimumPairwiseDistance!,
        findingCategories: [...new Set((judgement?.findings ?? []).map((item) => item.category).filter((item): item is string => !!item))].sort(),
        findingViewports: [...new Set((judgement?.findings ?? []).flatMap((item) => item.viewports ?? []))].sort(),
        findings: (judgement?.findings ?? []).map((item) => item.message).filter((item): item is string => !!item),
      },
    } : {}),
  };
}

async function collectRegisterRuns(outputRoot: string): Promise<HistoricalRegisterRunInput[]> {
  const calibrationRoot = join(outputRoot, "calibration");
  const batches = (await directories(calibrationRoot)).filter((path) => /^asa-v7-register-calibration-v\d+$/.test(basename(path)));
  const runs: HistoricalRegisterRunInput[] = [];
  for (const batchPath of batches) {
    const ledgerPath = join(batchPath, "register-spend-ledger.json");
    const ledger = await readJson<Ledger>(ledgerPath);
    if (!ledger) continue;
    const version = basename(batchPath).match(/-v(\d+)$/)?.[1];
    const tenantRuns = version ? join(outputRoot, "tenants", `calibration_register_v${version}`, "v7", "runs") : "";
    for (const entry of ledger.runs) {
      const outcome = ["complete", "rejected", "failed", "skipped"].includes(entry.status)
        ? entry.status as HistoricalRegisterRunInput["outcome"]
        : "failed";
      // Failed attempts can share a deterministic id with a later retry. Only a judged ledger
      // outcome may join the final immutable artifact at that id; otherwise the retry's evidence
      // would be falsely attributed to the earlier failure.
      const artifactPath = join(tenantRuns, `v7_${entry.id}`);
      const artifact = tenantRuns && (outcome === "complete" || outcome === "rejected")
        ? await loadArtifact(artifactPath)
        : undefined;
      if (artifact && ((outcome === "complete" && artifact.artistryDecision !== "accepted") ||
        (outcome === "rejected" && artifact.artistryDecision !== "rejected"))) {
        throw new Error(`${ledger.batchId}/${entry.id}: ledger outcome ${outcome} conflicts with artifact decision ${artifact.artistryDecision}.`);
      }
      runs.push({
        batchId: ledger.batchId,
        ledgerPath: relativePath(ledgerPath),
        runId: entry.id,
        outcome,
        costUsd: Number.isFinite(entry.costUsd) ? entry.costUsd : 0,
        ...((entry.error ?? entry.reason) ? { reason: entry.error ?? entry.reason } : {}),
        ...(artifact ? { artifact } : {}),
      });
    }
  }
  return runs;
}

type ReviewItem = {
  itemId: string;
  source?: string;
  digest?: string;
  visualDigest?: string;
  archetypeId?: string;
  registerId?: string;
};

type Assignment = {
  reviewerId: string;
  items: Array<{ blindId: string; itemId: string; registerId?: string; archetypeId?: string }>;
};

type ReviewManifest = {
  batchId?: string;
  items?: ReviewItem[];
  assignments?: Assignment[];
};

type ReviewLabel = {
  batchId: string;
  reviewerId: string;
  blindId: string;
  rubricVersion: number;
  releaseWorthy: boolean;
  archetypeFidelity: number;
  signatureLegibility: number;
  genericity: number;
  hierarchyUsability: number;
  responsiveCoherence: number;
  confidence: number;
  defects?: string[];
  rationale?: string;
  judgedAt: string;
  carriedForwardFrom?: { batchId: string; blindId: string; visualDigest?: string };
};

async function collectReviewDirectories(outputRoot: string): Promise<string[]> {
  const direct = (await directories(outputRoot)).filter((path) => basename(path).startsWith("v7-register-canary"));
  const calibration = (await directories(join(outputRoot, "calibration"))).filter((path) =>
    /^asa-v7-(?:calibration-v\d+-canary|agentic-visual-canary-v\d+|judge-art-deco-negative-v\d+)$/.test(basename(path)));
  return [...direct, ...calibration].sort();
}

async function collectAssignments(path: string, manifest: ReviewManifest): Promise<Assignment[]> {
  if (Array.isArray(manifest.assignments)) return manifest.assignments;
  const assignmentFiles = await jsonFilesRecursive(join(path, "assignments"));
  return (await Promise.all(assignmentFiles.map((file) => readJson<Assignment>(file)))).filter((item): item is Assignment => !!item);
}

function inferPageKind(itemId: string): "marketing" | "editorial" | undefined {
  if (itemId.endsWith("-marketing")) return "marketing";
  if (itemId.endsWith("-editorial")) return "editorial";
  return undefined;
}

async function collectHumanObservations(outputRoot: string): Promise<HistoricalHumanObservation[]> {
  const observations: HistoricalHumanObservation[] = [];
  for (const reviewPath of await collectReviewDirectories(outputRoot)) {
    const manifest = await readJson<ReviewManifest>(join(reviewPath, "canary-manifest.json"))
      ?? await readJson<ReviewManifest>(join(reviewPath, "manifest.json"));
    if (!manifest?.items) continue;
    const batchId = manifest.batchId ?? basename(reviewPath);
    const itemById = new Map(manifest.items.map((item) => [item.itemId, item]));
    const assignments = await collectAssignments(reviewPath, manifest);
    const itemByBlind = new Map<string, string>();
    for (const assignment of assignments) {
      for (const item of assignment.items) itemByBlind.set(`${assignment.reviewerId}:${item.blindId}`, item.itemId);
    }
    const modelDecisions = await readJson<Array<{ itemId: string; accepted: boolean }>>(join(reviewPath, "model-decisions.json")) ?? [];
    const modelByItem = new Map(modelDecisions.map((item) => [item.itemId, item.accepted]));
    for (const labelPath of await jsonFilesRecursive(join(reviewPath, "labels"))) {
      const label = await readJson<ReviewLabel>(labelPath);
      if (!label) continue;
      const itemId = itemByBlind.get(`${label.reviewerId}:${label.blindId}`);
      const item = itemId ? itemById.get(itemId) : undefined;
      if (!itemId || !item) continue;
      const evidenceDigest = item.visualDigest ?? item.digest;
      if (!evidenceDigest) continue;
      const pageKind = inferPageKind(itemId);
      observations.push({
        batchId,
        itemId,
        evidenceDigest,
        ...(item.archetypeId ? { archetypeId: item.archetypeId } : {}),
        ...(item.registerId ? { registerId: item.registerId } : {}),
        ...(pageKind ? { pageKind } : {}),
        source: item.source ?? "unknown",
        reviewerId: label.reviewerId,
        rubricVersion: label.rubricVersion,
        releaseWorthy: label.releaseWorthy,
        archetypeFidelity: label.archetypeFidelity,
        signatureLegibility: label.signatureLegibility,
        genericity: label.genericity,
        hierarchyUsability: label.hierarchyUsability,
        responsiveCoherence: label.responsiveCoherence,
        confidence: label.confidence,
        defects: label.defects ?? [],
        rationale: label.rationale ?? "",
        judgedAt: label.judgedAt,
        ...(modelByItem.has(itemId) ? { modelAccepted: modelByItem.get(itemId)! } : {}),
        ...(label.carriedForwardFrom ? { carriedForwardFrom: label.carriedForwardFrom } : {}),
      });
    }
  }
  return observations;
}

function markdown(index: ReturnType<typeof buildHistoricalEvidenceIndex>): string {
  const rows = index.batches.map((batch) =>
    `| ${batch.batchId} | ${batch.runs} | ${batch.outcomes.complete} | ${batch.outcomes.rejected} | ${batch.outcomes.failed} | $${batch.spendUsd.toFixed(4)} |`
  ).join("\n");
  const authorityRows = Object.entries(index.summary.authorityClasses).map(([authority, count]) => `| ${authority} | ${count} |`).join("\n");
  const failures = index.summary.failureCategories.map(({ category, runs }) => `| ${category} | ${runs} |`).join("\n");
  const judgeModels = index.summary.judgeModels.map((judge) => `| ${judge.provider} | ${judge.modelId} | ${judge.rubricVersion} | ${judge.runs} |`).join("\n");
  const humanByRegister = new Map<string, { benchmarks: number; judgements: number; accepted: number; rejected: number; disputed: number }>();
  for (const benchmark of index.humanBenchmarks) {
    for (const registerId of benchmark.registerIds) {
      const value = humanByRegister.get(registerId) ?? { benchmarks: 0, judgements: 0, accepted: 0, rejected: 0, disputed: 0 };
      value.benchmarks += 1;
      value.judgements += benchmark.judgements.length;
      if (benchmark.consensusReleaseWorthy === true) value.accepted += 1;
      else if (benchmark.consensusReleaseWorthy === false) value.rejected += 1;
      else value.disputed += 1;
      humanByRegister.set(registerId, value);
    }
  }
  const humanRegisters = [...humanByRegister.entries()].sort(([left], [right]) => left.localeCompare(right))
    .map(([registerId, value]) => `| ${registerId} | ${value.benchmarks} | ${value.judgements} | ${value.accepted} | ${value.rejected} | ${value.disputed} |`).join("\n");
  return `# ASA V7 historical evidence index

Source digest: \`${index.sourceDigest}\`

This report is generated locally. It made no browser, database, storage, or external API calls.

## Register-run inventory

| Batch | Runs | Complete | Rejected | Failed | Spend |
|---|---:|---:|---:|---:|---:|
${rows}

Total: ${index.summary.registerRuns} attempts and $${index.summary.totalSpendUsd.toFixed(6)} measured spend. Median cost was $${index.summary.costUsd.median?.toFixed(4) ?? "n/a"}; P90 was $${index.summary.costUsd.p90?.toFixed(4) ?? "n/a"}.

## Evidence authority

| Authority class | Records |
|---|---:|
${authorityRows}

Human carry-forwards are deduplicated by exact evidence digest and reviewer judgement: ${index.summary.rawHumanObservations} label files become ${index.summary.uniqueHumanJudgements} unique judgements across ${index.summary.humanBenchmarks} visual benchmarks.

- Human consensus release-worthy: ${index.summary.humanReleaseWorthy}
- Human consensus rejected: ${index.summary.humanRejected}
- Human disputed: ${index.summary.humanDisputed}
- Model/human paired: ${index.summary.pairedModelHumanItems}
- Model false accepts: ${index.summary.modelFalseAccepts}
- Model false rejects: ${index.summary.modelFalseRejects}

### Human evidence by register

| Register | Visual benchmarks | Unique judgments | Accepted | Rejected | Disputed |
|---|---:|---:|---:|---:|---:|
${humanRegisters}

## Judge provenance

${index.summary.artifacts} immutable register artifacts were found; ${index.summary.judgedArtifacts} contain structured judge evidence.

| Provider | Model | Rubric | Runs |
|---|---|---:|---:|
${judgeModels}

## Failure taxonomy

| Category | Runs |
|---|---:|
${failures}

## Governance limits

${index.limits.map((item) => `- ${item}`).join("\n")}
`;
}

const outputRoot = resolve(option("root") ?? "output");
const target = resolve(option("output") ?? "output/historical-evidence/asa-v7-history-v1");
const [runs, observations] = await Promise.all([
  collectRegisterRuns(outputRoot),
  collectHumanObservations(outputRoot),
]);
const index = buildHistoricalEvidenceIndex(runs, observations);
await mkdir(target, { recursive: true });
await Promise.all([
  writeFile(join(target, "historical-evidence-index.json"), `${JSON.stringify(index, null, 2)}\n`, "utf8"),
  writeFile(join(target, "report.md"), markdown(index), "utf8"),
]);
console.log(JSON.stringify({
  status: "indexed",
  externalApiCalls: 0,
  outputDirectory: target,
  sourceDigest: index.sourceDigest,
  summary: index.summary,
}, null, 2));
