import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { V7_COMPONENT_CATALOG } from "../src/core/v7/catalog.js";
import {
  V7_MARKETING_CALIBRATION_CORPUS,
  v7CalibrationCorpusDigest,
} from "../src/core/v7/calibration-corpus.js";
import { planV7Calibration } from "../src/core/v7/calibration-runner.js";
import {
  analyzeV7HumanCalibration,
  createV7BlindedAssignment,
  isV7HumanLabel,
  type V7BlindedAssignment,
  type V7CalibrationStudyManifest,
  type V7HumanLabel,
  type V7ModelDecision,
  type V7StudyItem,
} from "../src/core/v7/calibration-study.js";
import { V7_RENDERED_ARTISTRY_POLICY } from "../src/core/v7/artistry-policy.js";
import { getAsaModel } from "../src/core/generation/model-config.js";

const CONTROL_STYLES = [
  "swiss-modernist",
  "brutalist-maximalist",
  "art-deco-luxe",
  "editorial-kinetic",
  "collage-motion",
  "webgl-experience",
  "cyberpunk-hud",
  "glitch-broken",
  "terminal-interactive",
  "y2k-vaporwave",
  "soft-organic",
  "neubrutalism-pop",
] as const;

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(3).find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function safeId(value: string, label: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value)) throw new Error(`Unsafe ${label}.`);
  return value;
}

function sha256(value: string | Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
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

async function filesBelow(root: string): Promise<string[]> {
  const found: string[] = [];
  const visit = async (directory: string): Promise<void> => {
    for (const name of (await readdir(directory)).sort()) {
      const path = join(directory, name);
      const info = await stat(path);
      if (info.isDirectory()) await visit(path);
      else if (info.isFile()) found.push(path);
    }
  };
  await visit(root);
  return found;
}

async function digestFiles(root: string, files: readonly string[]): Promise<string> {
  const hash = createHash("sha256");
  for (const file of [...files].sort()) {
    hash.update(relative(root, file));
    hash.update("\u0000");
    hash.update(await readFile(file));
    hash.update("\u0000");
  }
  return `sha256:${hash.digest("hex")}`;
}

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function titleFromHtml(html: string, fallback: string): string {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1]?.replace(/\s+/g, " ").trim().slice(0, 240) || fallback;
}

function studyDirectory(batchId: string): string {
  return resolve(option("output") ?? join(process.cwd(), "output", "calibration", batchId));
}

async function readManifest(directory: string): Promise<V7CalibrationStudyManifest> {
  return JSON.parse(await readFile(join(directory, "manifest.json"), "utf8")) as V7CalibrationStudyManifest;
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${canonical(value)}\n`, "utf8");
}

async function prepare(batchId: string): Promise<void> {
  const directory = studyDirectory(batchId);
  const controlRoot = resolve(option("controls") ?? join(process.cwd(), "..", "..", "ASA_V5_Outputs"));
  const designRoot = join(controlRoot, "designs");
  const allControlFiles = (await filesBelow(designRoot)).filter((path) => path.endsWith(".html"));
  if (allControlFiles.length === 0) throw new Error(`No HTML controls found in ${designRoot}.`);
  const selected = CONTROL_STYLES.map((style) => {
    const matches = allControlFiles.filter((path) => basename(path).startsWith(`${style}-`)).sort((left, right) =>
      sha256(basename(left)).localeCompare(sha256(basename(right))),
    );
    if (!matches[0]) throw new Error(`ASA_V5_Outputs has no ${style} control.`);
    return { style, path: matches[0] };
  });
  const controlItems: V7StudyItem[] = [];
  for (const [index, control] of selected.entries()) {
    const html = await readFile(control.path);
    const itemId = `control-${String(index + 1).padStart(2, "0")}`;
    const outputPath = join(directory, "controls", `${itemId}.html`);
    await mkdir(dirname(outputPath), { recursive: true });
    await copyFile(control.path, outputPath);
    controlItems.push({
      itemId,
      source: "v5-control",
      archetypeId: control.style,
      prompt: titleFromHtml(html.toString("utf8"), control.style),
      previewPath: relative(directory, outputPath),
      capturePaths: [],
      digest: sha256(html),
    });
  }
  const relevantFiles = [
    ...(await filesBelow(resolve(process.cwd(), "src", "core", "v7"))),
    resolve(process.cwd(), "scripts", "v7-calibration.ts"),
    resolve(process.cwd(), "scripts", "v7-calibration-study.ts"),
    resolve(process.cwd(), "scripts", "v7-review-server.ts"),
    resolve(process.cwd(), "package.json"),
  ];
  const statusText = git("status", "--short");
  const author = getAsaModel("generation");
  const judge = getAsaModel("visual-judge");
  const ceilingUsd = Number(option("max-cost-usd") ?? 20);
  const reservePerRunUsd = Number(option("reserve-per-run-usd") ?? 2);
  if (!Number.isFinite(ceilingUsd) || ceilingUsd <= 0 || !Number.isFinite(reservePerRunUsd) || reservePerRunUsd <= 0 || reservePerRunUsd > ceilingUsd) {
    throw new Error("Invalid study budget or per-run reserve.");
  }
  const manifest: V7CalibrationStudyManifest = {
    schemaVersion: 1,
    batchId,
    createdAt: new Date().toISOString(),
    state: "prepared",
    repository: {
      commit: git("rev-parse", "HEAD"),
      dirty: statusText.length > 0,
      treeDigest: await digestFiles(process.cwd(), relevantFiles),
    },
    corpus: {
      id: V7_MARKETING_CALIBRATION_CORPUS.id,
      digest: v7CalibrationCorpusDigest(V7_MARKETING_CALIBRATION_CORPUS),
      requiredRuns: V7_MARKETING_CALIBRATION_CORPUS.cases.length * 3 * V7_MARKETING_CALIBRATION_CORPUS.minimumRepeats,
    },
    catalogDigest: V7_COMPONENT_CATALOG.lockfile().digest,
    policy: {
      version: V7_RENDERED_ARTISTRY_POLICY.version,
      digest: sha256(canonical(V7_RENDERED_ARTISTRY_POLICY)),
      thresholds: { ...V7_RENDERED_ARTISTRY_POLICY },
    },
    models: {
      author: { provider: String(author.provider), modelId: author.id, api: String(author.api) },
      visualJudge: {
        provider: String(judge.provider),
        modelId: judge.id,
        api: String(judge.api),
        imageInput: (judge.input ?? []).includes("image"),
      },
    },
    budget: { ceilingUsd, reservePerRunUsd, spentUsd: 0, unpricedModels: [] },
    controls: {
      sourceDirectory: controlRoot,
      sourceDigest: await digestFiles(controlRoot, await filesBelow(controlRoot)),
      selectionKind: "unpaired-diversity-panel",
      limitation: "The V5 controls use historical prompts, so they benchmark reference quality and diversity but are not same-prompt causal A/B controls.",
      itemIds: controlItems.map((item) => item.itemId),
    },
    protocol: {
      modelScoresHiddenFromHumans: true,
      randomizedOrder: true,
      primaryReviewerCoversEveryV7Run: true,
      overlapReviewCount: 24,
      earlySuccessAllowed: false,
      earlyFailureAllowed: true,
    },
    items: controlItems,
  };
  if (!manifest.models.visualJudge.imageInput) throw new Error("The configured visual judge does not declare image input.");
  await writeJson(join(directory, "manifest.json"), manifest);
  console.log(JSON.stringify({ prepared: true, directory, controls: controlItems.length, manifest }, null, 2));
}

async function refresh(batchId: string): Promise<void> {
  const directory = studyDirectory(batchId);
  const manifest = await readManifest(directory);
  const tenant = safeId(option("tenant") ?? "calibration_v1", "tenant id");
  const storageRoot = resolve(option("storage-root") ?? join(process.cwd(), "output"));
  const plan = planV7Calibration(V7_MARKETING_CALIBRATION_CORPUS, { batchId });
  const caseById = new Map(V7_MARKETING_CALIBRATION_CORPUS.cases.map((item) => [item.id, item]));
  const v7Items: V7StudyItem[] = [];
  const modelDecisions: V7ModelDecision[] = [];
  let spentUsd = 0;
  for (const planned of plan) {
    const runId = `v7_${planned.legacyDesignId}`;
    const runRoot = join(storageRoot, "tenants", tenant, "v7", "runs", runId);
    try {
      const artifactManifest = JSON.parse(await readFile(join(runRoot, "manifest.json"), "utf8")) as {
        objects?: { html?: { key?: string }; artistry?: { key?: string }; captures?: { key?: string } };
      };
      const document = JSON.parse(await readFile(join(runRoot, "document.json"), "utf8")) as { identity?: { archetypeId?: string } };
      const artistry = JSON.parse(await readFile(join(runRoot, "artistry.json"), "utf8")) as {
        rendered?: { candidates?: Array<{ candidateId: string; archetypeId: string; status: string }> };
      };
      const captures = JSON.parse(await readFile(join(runRoot, "visual-captures.json"), "utf8")) as {
        entries?: Array<{ candidateId: string; archetypeId: string; kind: string; object: { key: string } }>;
      };
      const archetypeId = document.identity?.archetypeId ?? planned.archetypeId;
      const candidate = artistry.rendered?.candidates?.find((item) => item.archetypeId === archetypeId);
      if (!candidate || !captures.entries) continue;
      const itemId = `v7-${planned.caseId}-${planned.archetypeId}-r${planned.repeat}`;
      const itemRoot = join(directory, "v7", itemId);
      await mkdir(join(itemRoot, "captures"), { recursive: true });
      const pageOutput = join(itemRoot, "page.html");
      await copyFile(join(runRoot, "page.html"), pageOutput);
      const capturePaths: string[] = [];
      const authoredCaptures = captures.entries.filter((entry) => entry.candidateId === candidate.candidateId && entry.kind !== "evidence-node");
      for (const [index, entry] of authoredCaptures.entries()) {
        const source = join(storageRoot, entry.object.key);
        const output = join(itemRoot, "captures", `${String(index + 1).padStart(2, "0")}-${basename(source)}`);
        await copyFile(source, output);
        capturePaths.push(relative(directory, output));
      }
      v7Items.push({
        itemId,
        source: "v7-calibration",
        archetypeId,
        prompt: caseById.get(planned.caseId)?.prompt ?? planned.prompt,
        previewPath: relative(directory, pageOutput),
        capturePaths,
        runId,
        caseId: planned.caseId,
        repeat: planned.repeat,
        digest: sha256(await readFile(join(runRoot, "manifest.json"))),
      });
      modelDecisions.push({ itemId, accepted: candidate.status === "accepted" });
      void artifactManifest;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const ledgerPath = join(directory, "spend-ledger.json");
  try {
    const ledger = JSON.parse(await readFile(ledgerPath, "utf8")) as { spentUsd?: number; unpricedModels?: string[] };
    spentUsd = Number(ledger.spentUsd ?? 0);
    manifest.budget = { ...manifest.budget, spentUsd, unpricedModels: ledger.unpricedModels ?? [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  manifest.items = [...manifest.items.filter((item) => item.source === "v5-control"), ...v7Items];
  manifest.state = v7Items.length === manifest.corpus.requiredRuns ? "review" : v7Items.length > 0 ? "collecting" : manifest.state;
  await writeJson(join(directory, "manifest.json"), manifest);
  await writeJson(join(directory, "model-decisions.json"), modelDecisions);
  console.log(JSON.stringify({ refreshed: true, directory, availableV7Runs: v7Items.length, requiredV7Runs: manifest.corpus.requiredRuns, spentUsd }, null, 2));
}

async function assign(batchId: string): Promise<void> {
  const directory = studyDirectory(batchId);
  const manifest = await readManifest(directory);
  const primary = safeId(option("reviewer") ?? "reviewer-a", "reviewer id");
  const overlap = safeId(option("overlap-reviewer") ?? "reviewer-b", "overlap reviewer id");
  const primaryAssignment = createV7BlindedAssignment(batchId, primary, manifest.items);
  const overlapAssignment = createV7BlindedAssignment(batchId, overlap, manifest.items, {
    v7Limit: manifest.protocol.overlapReviewCount,
    includeControls: false,
  });
  await writeJson(join(directory, "assignments", `${primary}.json`), primaryAssignment);
  await writeJson(join(directory, "assignments", `${overlap}.json`), overlapAssignment);
  console.log(JSON.stringify({ assigned: true, primary: { id: primary, items: primaryAssignment.items.length }, overlap: { id: overlap, items: overlapAssignment.items.length } }, null, 2));
}

async function analyze(batchId: string): Promise<void> {
  const directory = studyDirectory(batchId);
  const assignmentFiles = (await readdir(join(directory, "assignments"))).filter((name) => name.endsWith(".json"));
  const assignments: V7BlindedAssignment[] = await Promise.all(assignmentFiles.map(async (name) =>
    JSON.parse(await readFile(join(directory, "assignments", name), "utf8")) as V7BlindedAssignment,
  ));
  const labels: V7HumanLabel[] = [];
  const labelsRoot = join(directory, "labels");
  try {
    for (const file of (await filesBelow(labelsRoot)).filter((path) => path.endsWith(".json"))) {
      const label = JSON.parse(await readFile(file, "utf8")) as unknown;
      if (!isV7HumanLabel(label)) throw new Error(`Invalid label file ${file}.`);
      labels.push(label);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const decisions = JSON.parse(await readFile(join(directory, "model-decisions.json"), "utf8")) as V7ModelDecision[];
  const report = analyzeV7HumanCalibration(assignments, labels, decisions);
  await writeJson(join(directory, "human-analysis.json"), report);
  console.log(JSON.stringify(report, null, 2));
}

const command = process.argv[2] ?? "prepare";
const batchId = safeId(option("batch") ?? "asa-v7-calibration-v1", "batch id");
if (command === "prepare") await prepare(batchId);
else if (command === "refresh") await refresh(batchId);
else if (command === "assign") await assign(batchId);
else if (command === "analyze") await analyze(batchId);
else throw new Error("Usage: v7-calibration-study.ts prepare|refresh|assign|analyze --batch=<id>");
