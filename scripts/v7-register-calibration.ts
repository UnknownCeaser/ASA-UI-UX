import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import {
  orderV7RegisterCalibration,
  planV7RegisterCalibration,
} from "../src/core/v7/calibration-runner.js";
import { runV7ShadowGeneration } from "../src/core/v7/shadow-generation.js";
import { JobCostMeter, type CostSnapshot } from "../src/core/generation/cost-meter.js";
import { assertCalibrationSpendCanStart } from "../src/core/v7/calibration-study.js";
import { loadV7Artifact } from "../src/core/v7/artifacts.js";
import { runInTenant } from "../src/tenancy/context.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

const execute = process.argv.includes("--execute");
const initializeOnly = process.argv.includes("--initialize-only");
const batchId = option("batch") ?? new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
const tenantId = option("tenant") ?? "default";
const maxCostUsd = Number(option("max-cost-usd") ?? 20);
const reservePerRunUsd = Number(option("reserve-per-run-usd") ?? 0.25);
const runLimit = Number(option("run-limit") ?? 72);
const sessionMaxCostUsd = Number(option("session-max-cost-usd") ?? maxCostUsd);
const maxConsecutiveOperationalFailures = Number(option("max-consecutive-operational-failures") ?? 2);
const maxArtistryRepairs = Number(option("max-artistry-repairs") ?? 2);
const protocolId = option("protocol") ?? (maxArtistryRepairs === 0 ? "first-pass-v1" : "repair-enabled-v1");
const carryForwardLedgerPath = option("carry-forward-ledger")
  ? resolve(option("carry-forward-ledger")!)
  : undefined;
const carryForwardTenantId = option("carry-forward-tenant");
const authorMode = option("author") === "seed" ? "seed" as const : "agent" as const;
const plan = orderV7RegisterCalibration(planV7RegisterCalibration(batchId));
const ledgerPath = resolve(option("ledger") ?? `output/calibration/${batchId}/register-spend-ledger.json`);

if (!Number.isInteger(runLimit) || runLimit < 1 || runLimit > plan.length) {
  throw new Error(`Calibration run limit must be an integer from 1 to ${plan.length}.`);
}
if (!Number.isFinite(sessionMaxCostUsd) || sessionMaxCostUsd <= 0 || sessionMaxCostUsd > maxCostUsd) {
  throw new Error("Calibration session ceiling must be positive and no greater than the batch ceiling.");
}
if (!Number.isInteger(maxConsecutiveOperationalFailures) || maxConsecutiveOperationalFailures < 1) {
  throw new Error("Calibration consecutive operational-failure limit must be a positive integer.");
}
if (!Number.isInteger(maxArtistryRepairs) || maxArtistryRepairs < 0 || maxArtistryRepairs > 4) {
  throw new Error("Calibration artistry-repair limit must be an integer from 0 to 4.");
}
if ((carryForwardLedgerPath && !carryForwardTenantId) || (!carryForwardLedgerPath && carryForwardTenantId)) {
  throw new Error("Carry-forward requires both --carry-forward-ledger and --carry-forward-tenant.");
}

if (!execute) {
  console.log(JSON.stringify({
    dryRun: true,
    message: "No provider, browser, storage, or database calls were made. Pass --execute after human-canary approval.",
    matrix: "12 registers × 2 page families × 3 repeats",
    runs: plan.length,
    ceilingUsd: maxCostUsd,
    sessionCeilingUsd: sessionMaxCostUsd,
    runLimit,
    maxConsecutiveOperationalFailures,
    protocolId,
    maxArtistryRepairs,
    carryForwardLedgerPath,
    carryForwardTenantId,
    initializeOnly,
    plan: plan.map(({ prompt: _prompt, ...item }) => item),
  }, null, 2));
  process.exit(0);
}

type LedgerRun = {
  id: string;
  status: string;
  costUsd: number;
  error?: string;
  reason?: string;
  costBreakdown?: CostSnapshot;
};

type CarriedForwardRun = {
  id: string;
  status: "complete";
  sourceBatchId: string;
  sourceTenantId: string;
  sourceRunId: string;
  sourceManifestDigest: string;
  sourceCaptureDigest: string;
  repairCount: 0;
};

type Ledger = {
  schemaVersion: 1 | 2;
  batchId: string;
  ceilingUsd: number;
  spentUsd: number;
  runs: LedgerRun[];
  protocol?: {
    id: string;
    maxArtistryRepairs: number;
    visualJudgeTopology: "multi-candidate-batch";
  };
  carriedForward?: CarriedForwardRun[];
};
async function readLedger(): Promise<Ledger> {
  try {
    return JSON.parse(await readFile(ledgerPath, "utf8")) as Ledger;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return {
      schemaVersion: 2,
      batchId,
      ceilingUsd: maxCostUsd,
      spentUsd: 0,
      runs: [],
      protocol: { id: protocolId, maxArtistryRepairs, visualJudgeTopology: "multi-candidate-batch" },
      carriedForward: [],
    };
  }
}
async function writeLedger(ledger: Ledger): Promise<void> {
  await mkdir(dirname(ledgerPath), { recursive: true });
  const temporary = `${ledgerPath}.tmp`;
  await writeFile(temporary, `${JSON.stringify(ledger, null, 2)}\n`, "utf8");
  await rename(temporary, ledgerPath);
}

await runInTenant({ tenantId, userId: "v7-register-calibration" }, async () => {
  const ledger = await readLedger();
  if (ledger.batchId !== batchId || ledger.ceilingUsd !== maxCostUsd) {
    throw new Error("Existing calibration ledger does not match the requested batch id and immutable ceiling.");
  }
  if (ledger.protocol && (
    ledger.protocol.id !== protocolId || ledger.protocol.maxArtistryRepairs !== maxArtistryRepairs ||
    ledger.protocol.visualJudgeTopology !== "multi-candidate-batch"
  )) {
    throw new Error("Existing calibration ledger does not match the requested immutable protocol.");
  }
  if (ledger.schemaVersion === 2 && !ledger.protocol) {
    throw new Error("Schema-v2 calibration ledger is missing its immutable protocol.");
  }
  if (carryForwardLedgerPath && carryForwardTenantId && ledger.runs.length === 0 && (ledger.carriedForward?.length ?? 0) === 0) {
    const source = JSON.parse(await readFile(carryForwardLedgerPath, "utf8")) as Ledger;
    const planIds = new Set(plan.map((item) => item.legacyDesignId));
    const seen = new Set<string>();
    const carried: CarriedForwardRun[] = [];
    for (const run of source.runs) {
      if (run.status !== "complete" || seen.has(run.id) || !planIds.has(run.id)) continue;
      seen.add(run.id);
      const sourceRunId = `v7_${run.id}`;
      const loaded = await loadV7Artifact(sourceRunId, { tenantId: carryForwardTenantId });
      if (!loaded.ok || !loaded.artifact) {
        throw new Error(
          `Carry-forward artifact ${sourceRunId} failed integrity validation: ` +
          loaded.diagnostics.map((item) => item.message).join("; "),
        );
      }
      if ((loaded.artifact.artistry.repairs?.length ?? 0) !== 0) continue;
      const rendered = loaded.artifact.artistry.rendered;
      const current = rendered?.candidates.find((candidate) =>
        candidate.archetypeId === loaded.artifact!.document.identity.archetypeId
      );
      if (!rendered || current?.status !== "accepted") {
        throw new Error(`Carry-forward artifact ${sourceRunId} is not an accepted first-pass judgement.`);
      }
      const captureRef = loaded.artifact.manifest.objects.captures;
      if (!captureRef) throw new Error(`Carry-forward artifact ${sourceRunId} has no complete-page capture digest.`);
      carried.push({
        id: run.id,
        status: "complete",
        sourceBatchId: source.batchId,
        sourceTenantId: carryForwardTenantId,
        sourceRunId,
        sourceManifestDigest: loaded.artifact.provenance.outputs.artistry,
        sourceCaptureDigest: captureRef.digest,
        repairCount: 0,
      });
    }
    ledger.carriedForward = carried;
    await writeLedger(ledger);
    console.error(`[asa:v7:register-calibration] carried forward ${carried.length} verified zero-repair cell(s).`);
  }
  if (initializeOnly) {
    console.error(
      `[asa:v7:register-calibration] initialization complete: ${ledger.carriedForward?.length ?? 0} carried cell(s), ` +
      `$${ledger.spentUsd.toFixed(6)} successor spend.`,
    );
    return;
  }
  const sessionStartedAtUsd = ledger.spentUsd;
  let attemptedThisSession = 0;
  let consecutiveOperationalFailures = 0;
  // Only judged outcomes satisfy a calibration cell. Operational failures remain in the
  // append-only spend ledger, but a resumed batch must retry their deterministic cell ids.
  const completed = new Set(ledger.runs
    .filter((run) => run.status === "complete" || run.status === "rejected")
    .map((run) => run.id));
  for (const carried of ledger.carriedForward ?? []) completed.add(carried.id);
  for (const [index, item] of plan.entries()) {
    if (completed.has(item.legacyDesignId)) continue;
    if (attemptedThisSession >= runLimit) break;
    assertCalibrationSpendCanStart(maxCostUsd, ledger.spentUsd, reservePerRunUsd);
    assertCalibrationSpendCanStart(sessionMaxCostUsd, ledger.spentUsd - sessionStartedAtUsd, reservePerRunUsd);
    const archetype = getArchetype(item.archetypeId);
    if (!archetype) throw new Error(`Missing ${item.archetypeId}.`);
    const designSystem = resolveDesignSystem(archetype, {
      id: `ds_${item.legacyDesignId}`,
      prompt: item.prompt,
      variantSeed: item.repeat - 1,
    });
    const remainingBatchUsd = maxCostUsd - ledger.spentUsd;
    const remainingSessionUsd = sessionMaxCostUsd - (ledger.spentUsd - sessionStartedAtUsd);
    const meter = new JobCostMeter({
      ceilingUsd: Math.min(remainingBatchUsd, remainingSessionUsd),
      reservePerCallUsd: 0.05,
    });
    const result = await runV7ShadowGeneration({
      legacyDesignId: item.legacyDesignId,
      prompt: item.prompt,
      designSystem,
      styleIntent: { archetypeId: item.archetypeId, registerId: item.registerId },
      authorshipRequirements: item.authorshipRequirements,
    }, {
      mode: "shadow",
      authorMode,
      distinctivenessMode: "gate",
      registerMode: "active",
      styleSelectionMode: "lock",
      requireAgentAuthorship: authorMode === "agent",
      maxArtistryRepairs,
      meter,
    });
    attemptedThisSession += 1;
    const costUsd = "cost" in result ? result.cost?.totalUsd ?? 0 : 0;
    ledger.spentUsd = Number((ledger.spentUsd + costUsd).toFixed(8));
    ledger.runs.push({
      id: item.legacyDesignId,
      status: result.status,
      costUsd,
      ...("cost" in result && result.cost ? { costBreakdown: result.cost } : {}),
      ...(result.status === "failed" ? { error: result.error } : {}),
      ...(result.status === "rejected" ? { reason: result.reason } : {}),
      ...(result.status === "skipped" ? { reason: result.reason } : {}),
    });
    await writeLedger(ledger);
    consecutiveOperationalFailures = result.status === "failed"
      ? consecutiveOperationalFailures + 1
      : 0;
    if (ledger.spentUsd > maxCostUsd) throw new Error(`Calibration crossed its $${maxCostUsd.toFixed(2)} ceiling.`);
    const detail = result.status === "failed"
      ? ` — ${result.error}`
      : result.status === "rejected" || result.status === "skipped"
        ? ` — ${result.reason}`
        : "";
    console.error(`[asa:v7:register-calibration] ${index + 1}/72 ${item.registerId}/${item.pageKind}/r${item.repeat}: ${result.status}${detail}`);
    if (consecutiveOperationalFailures >= maxConsecutiveOperationalFailures) {
      console.error(
        `[asa:v7:register-calibration] operational stop: ${consecutiveOperationalFailures} consecutive failures.`,
      );
      break;
    }
  }
  console.error(
    `[asa:v7:register-calibration] session complete: ${attemptedThisSession} attempt(s), ` +
    `$${(ledger.spentUsd - sessionStartedAtUsd).toFixed(6)} session spend, $${ledger.spentUsd.toFixed(6)} batch spend.`,
  );
});
