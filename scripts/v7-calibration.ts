import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { closePool } from "../src/db/client.js";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { runV7ShadowGeneration } from "../src/core/v7/shadow-generation.js";
import {
  V7_MARKETING_CALIBRATION_CORPUS,
  v7PromptDigest,
  type V7CalibrationArchetypeId,
} from "../src/core/v7/calibration-corpus.js";
import { analyzeV7Calibration } from "../src/core/v7/calibration.js";
import { planV7Calibration } from "../src/core/v7/calibration-runner.js";
import { assertCalibrationSpendCanStart } from "../src/core/v7/calibration-study.js";
import {
  buildV7ShadowTelemetryRecord,
  ensureV7TelemetrySchema,
  readV7CalibrationSamples,
  upsertV7ShadowTelemetry,
} from "../src/db/v7-telemetry.js";
import { runInTenant } from "../src/tenancy/context.js";

type Mode = "measure" | "gate";
type AuthorMode = "seed" | "agent";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function integerOption(name: string): number | undefined {
  const value = option(name);
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`--${name} must be an integer.`);
  return parsed;
}

function numberOption(name: string): number | undefined {
  const value = option(name);
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`--${name} must be a finite number.`);
  return parsed;
}

function listOption(name: string): string[] | undefined {
  const value = option(name);
  return value?.split(",").map((item) => item.trim()).filter(Boolean);
}

const execute = process.argv.includes("--execute");
const analyzeOnly = process.argv.includes("--analyze-only");
const mode = (option("mode") ?? "gate") as Mode;
const authorMode = (option("author") ?? (mode === "gate" ? "agent" : "seed")) as AuthorMode;
if (!(["measure", "gate"] as const).includes(mode)) throw new Error("--mode must be measure or gate.");
if (!(["seed", "agent"] as const).includes(authorMode)) throw new Error("--author must be seed or agent.");
const tenantId = option("tenant") ?? "default";
if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(tenantId)) throw new Error("--tenant is not a safe tenant id.");
const batchId = option("batch") ?? new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
const requestedArchetypes = listOption("archetypes") as V7CalibrationArchetypeId[] | undefined;
const requestedRepeats = integerOption("repeats");
const requestedLimit = integerOption("limit");
const requestedCases = listOption("cases");
const maxCostUsd = numberOption("max-cost-usd");
const reservePerRunUsd = numberOption("reserve-per-run-usd") ?? 2;
if (maxCostUsd !== undefined) assertCalibrationSpendCanStart(maxCostUsd, 0, reservePerRunUsd);
const ledgerPath = resolve(option("ledger") ?? `output/calibration/${batchId}/spend-ledger.json`);
const reportPath = option("report") ? resolve(option("report")!) : undefined;
const plan = planV7Calibration(V7_MARKETING_CALIBRATION_CORPUS, {
  batchId,
  ...(requestedRepeats !== undefined ? { repeats: requestedRepeats } : {}),
  ...(requestedLimit !== undefined ? { limit: requestedLimit } : {}),
  ...(requestedCases ? { caseIds: requestedCases } : {}),
  ...(requestedArchetypes ? { archetypeIds: requestedArchetypes } : {}),
});

if (!execute && !analyzeOnly) {
  console.log(JSON.stringify({
    dryRun: true,
    message: "No models, browsers, storage, or database calls were made. Pass --execute to run this plan.",
    corpusId: V7_MARKETING_CALIBRATION_CORPUS.id,
    tenantId,
    batchId,
    mode,
    authorMode,
    budget: maxCostUsd === undefined ? null : { maxCostUsd, reservePerRunUsd, ledgerPath },
    runs: plan.length,
    plan: plan.map(({ prompt: _prompt, ...item }) => item),
  }, null, 2));
  process.exit(0);
}

interface CalibrationSpendLedger {
  schemaVersion: 1;
  batchId: string;
  ceilingUsd: number;
  reservePerRunUsd: number;
  spentUsd: number;
  unpricedModels: string[];
  runs: Array<{ legacyDesignId: string; status: string; costUsd: number; recordedAt: string }>;
}

async function readLedger(): Promise<CalibrationSpendLedger> {
  if (maxCostUsd === undefined) {
    return { schemaVersion: 1, batchId, ceilingUsd: 0, reservePerRunUsd, spentUsd: 0, unpricedModels: [], runs: [] };
  }
  try {
    const parsed = JSON.parse(await readFile(ledgerPath, "utf8")) as CalibrationSpendLedger;
    if (parsed.schemaVersion !== 1 || parsed.batchId !== batchId || parsed.ceilingUsd !== maxCostUsd || parsed.reservePerRunUsd !== reservePerRunUsd) {
      throw new Error("Calibration spend ledger does not match this batch budget.");
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { schemaVersion: 1, batchId, ceilingUsd: maxCostUsd, reservePerRunUsd, spentUsd: 0, unpricedModels: [], runs: [] };
  }
}

async function writeLedger(ledger: CalibrationSpendLedger): Promise<void> {
  if (maxCostUsd === undefined) return;
  await mkdir(dirname(ledgerPath), { recursive: true });
  const temporary = `${ledgerPath}.tmp`;
  await writeFile(temporary, `${JSON.stringify(ledger, null, 2)}\n`, "utf8");
  await rename(temporary, ledgerPath);
}

try {
await runInTenant({ tenantId, userId: "v7-calibration" }, async () => {
  await ensureV7TelemetrySchema();
  const ledger = await readLedger();
  const completed = new Set(ledger.runs.filter((run) => run.status === "complete" || run.status === "rejected").map((run) => run.legacyDesignId));
  if (!analyzeOnly) {
  for (const [index, item] of plan.entries()) {
    if (completed.has(item.legacyDesignId)) {
      console.error(`[asa:v7:calibration] ${index + 1}/${plan.length} ${item.caseId}/${item.archetypeId}/r${item.repeat}: already recorded`);
      continue;
    }
    if (maxCostUsd !== undefined) assertCalibrationSpendCanStart(maxCostUsd, ledger.spentUsd, reservePerRunUsd);
    const archetype = getArchetype(item.archetypeId);
    if (!archetype) throw new Error(`Missing design-system archetype ${item.archetypeId}.`);
    const designSystem = resolveDesignSystem(archetype, {
      id: `cal_${batchId}_${item.caseId}_${item.archetypeId}_r${item.repeat}`,
      prompt: item.prompt,
      variantSeed: item.repeat - 1,
    });
    const startedAt = Date.now();
    const input = { legacyDesignId: item.legacyDesignId, prompt: item.prompt, designSystem };
    const result = await runV7ShadowGeneration(input, {
      mode: "shadow",
      authorMode,
      distinctivenessMode: mode,
    });
    const cost = "cost" in result ? result.cost : undefined;
    const costUsd = cost?.totalUsd ?? 0;
    ledger.spentUsd = Number((ledger.spentUsd + costUsd).toFixed(8));
    ledger.unpricedModels = [...new Set([...ledger.unpricedModels, ...(cost?.unpriced ?? [])])].sort();
    ledger.runs.push({ legacyDesignId: item.legacyDesignId, status: result.status, costUsd, recordedAt: new Date().toISOString() });
    await writeLedger(ledger);
    if (ledger.unpricedModels.length > 0) {
      throw new Error(`Calibration stopped because usage was unpriced for: ${ledger.unpricedModels.join(", ")}.`);
    }
    if (maxCostUsd !== undefined && ledger.spentUsd > maxCostUsd) {
      throw new Error(`Calibration stopped after the last metered run crossed the $${maxCostUsd.toFixed(2)} ceiling ($${ledger.spentUsd.toFixed(4)} recorded).`);
    }
    if (result.status === "disabled") throw new Error("Calibration unexpectedly returned disabled.");
    await upsertV7ShadowTelemetry(buildV7ShadowTelemetryRecord(input, result, {
      tenantId,
      authorMode,
      distinctivenessMode: mode,
      latencyMs: Date.now() - startedAt,
    }));
    console.error(`[asa:v7:calibration] ${index + 1}/${plan.length} ${item.caseId}/${item.archetypeId}/r${item.repeat}: ${result.status}`);
  }
  }
  const samples = await readV7CalibrationSamples(
    tenantId,
    V7_MARKETING_CALIBRATION_CORPUS.cases.map((item) => v7PromptDigest(item.prompt)),
    { windowDays: 365 },
  );
  const report = analyzeV7Calibration(V7_MARKETING_CALIBRATION_CORPUS, samples);
  if (reportPath) {
    await mkdir(dirname(reportPath), { recursive: true });
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }
  console.log(JSON.stringify(report, null, 2));
});
} finally {
  await closePool();
}
