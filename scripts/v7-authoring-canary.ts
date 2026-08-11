import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { V7SeedMode } from "../src/config.js";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { JobCostMeter, type CostSnapshot } from "../src/core/generation/cost-meter.js";
import { getAsaModel } from "../src/core/generation/model-config.js";
import { authorPageDocument } from "../src/core/v7/authoring-session.js";
import type { AuthoredPageResult } from "../src/core/v7/authoring-session.js";
import type { V7AuthorshipEvidence, V7AuthorshipRequirement } from "../src/core/v7/authorship.js";
import { canonicalV7Json, v7Sha256 } from "../src/core/v7/artifacts.js";
import { planV7RegisterCalibration, type V7RegisterCalibrationPlanItem } from "../src/core/v7/calibration-runner.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import { createLocalCreativeAssetSurface } from "../src/core/v7/creative-assets.js";
import { createFallbackIntentPlan } from "../src/core/v7/intent.js";
import { ARCHETYPE_PROFILES } from "../src/core/v7/profiles.js";
import { CANONICAL_REGISTER_BY_ARCHETYPE } from "../src/core/v7/registers.js";
import { renderCompiledPage } from "../src/core/v7/renderer-preact.js";
import {
  measureRegisterDivergence,
  summarizeDivergence,
  type RegisterDivergence,
} from "../src/core/v7/register-divergence.js";
import type { DavinciBenchCapability, PageNode, StyleMediaMode, V7MediaTreatment } from "../src/core/v7/contracts.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

const execute = process.argv.includes("--execute");
const batchId = option("batch") ?? "asa-v7-grok45-authoring-canary-v1";
const maxCostUsd = Number(option("max-cost-usd") ?? 4);
const reservePerRunUsd = Number(option("reserve-per-run-usd") ?? 0.75);
const matrixMode = option("matrix") ?? "canonical";
if (matrixMode !== "canonical" && matrixMode !== "register-panel" && matrixMode !== "media-treatment") {
  throw new Error("--matrix must be canonical, register-panel, or media-treatment.");
}
const matrixSize = matrixMode === "register-panel" ? 24 : matrixMode === "media-treatment" ? 10 : 6;
const limit = Math.max(1, Math.min(matrixSize, Number(option("limit") ?? matrixSize)));
// Ceiling matches the product's own ASA_V7_MAX_TOOL_CALLS (1..64). The old 24 was stricter than
// what deployment permits, so a live run could not reproduce production behaviour: r8/r9 authors
// spent 17-22 operations with NO recovery attempts, and a live agent additionally pays for every
// rejection it reads and retries. Capping below the product's limit measures a starved agent.
const maxToolCalls = Math.max(2, Math.min(64, Number(option("max-tool-calls") ?? 8)));
const seedMode = (option("seed-mode") ?? "blueprint") as V7SeedMode;
if (seedMode !== "blueprint" && seedMode !== "brief") throw new Error("--seed-mode must be blueprint or brief.");
const outputDirectory = resolve(option("output") ?? `output/calibration/${batchId}`);
const ledgerPath = join(outputDirectory, "authoring-spend-ledger.json");
const reportPath = join(outputDirectory, "authoring-canary-report.json");

if (!Number.isFinite(maxCostUsd) || maxCostUsd <= 0) throw new Error("--max-cost-usd must be positive.");
if (!Number.isFinite(reservePerRunUsd) || reservePerRunUsd <= 0 || reservePerRunUsd > maxCostUsd) {
  throw new Error("--reserve-per-run-usd must be positive and no greater than the ceiling.");
}

interface CanaryPlanItem extends Omit<V7RegisterCalibrationPlanItem, "archetypeId"> {
  archetypeId: string;
  mediaTreatment?: V7MediaTreatment;
  creativeCapability?: DavinciBenchCapability;
}

const MEDIA_TREATMENT_CELLS = [
  { registerId: "1963-art-department", pageKind: "marketing" },
  { registerId: "zurich-constructive", pageKind: "editorial" },
  { registerId: "gray-lady", pageKind: "editorial" },
  { registerId: "agit-constructivist", pageKind: "editorial" },
  { registerId: "net-art", pageKind: "marketing" },
  { registerId: "a24-hushed", pageKind: "editorial" },
  { registerId: "patent-figure", pageKind: "marketing" },
  { registerId: "ghibli-pastoral", pageKind: "marketing" },
  { registerId: "gatsby-maximal", pageKind: "marketing" },
  { registerId: "street-neon", pageKind: "editorial" },
] as const;

function capabilityForMediaMode(mode: StyleMediaMode): DavinciBenchCapability {
  if (mode === "photographic") return "generate_cinemagraph";
  if (mode === "illustrative") return "add_interactive_character";
  if (mode === "typographic") return "generate_ascii_art";
  return "add_lens";
}

function mediaTreatmentPlan(): CanaryPlanItem[] {
  return MEDIA_TREATMENT_CELLS.map(({ registerId, pageKind }) => {
    const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.registers.some((register) => register.id === registerId));
    const register = profile?.registers.find((candidate) => candidate.id === registerId);
    if (!profile || !register) throw new Error(`Missing media-treatment register ${registerId}.`);
    const creativeCapability = capabilityForMediaMode(register.mediaRecipe.preferredMode);
    const basePrompt = pageKind === "marketing"
      ? "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial."
      : "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.";
    const evidencePhrases = pageKind === "marketing"
      ? ["Every incident comparison keeps its causal trace attached"]
      : ["Every public record stays connected to its lived consequence"];
    return {
      caseId: `media-${register.mediaRecipe.treatment}`,
      prompt: `${basePrompt} Use ${creativeCapability} to create one governed ${register.mediaRecipe.preferredMode} visual, then bind that returned asset id to a compatible prominent media slot. If the opening component has no compatible foreground slot, insert a governed Image component immediately after it and bind the asset there. Do not use a raw URL.`,
      pageKind,
      archetypeId: profile.archetypeId,
      registerId,
      mediaTreatment: register.mediaRecipe.treatment,
      creativeCapability,
      repeat: 1,
      legacyDesignId: `media_${register.mediaRecipe.treatment}_${registerId}_${pageKind}`,
      authorshipRequirements: [{
        id: `media-content-${register.mediaRecipe.treatment}`,
        description: "Add the required claim through a substantive content edit in addition to creating and binding media.",
        evidencePhrases,
      }] satisfies readonly V7AuthorshipRequirement[],
    };
  });
}

function authoringPlan(): CanaryPlanItem[] {
  if (matrixMode === "media-treatment") return mediaTreatmentPlan();
  const fullPanel = planV7RegisterCalibration(batchId, 1);
  return matrixMode === "register-panel"
    ? fullPanel
    : fullPanel.filter((item) => CANONICAL_REGISTER_BY_ARCHETYPE[item.archetypeId] === item.registerId);
}

const plan = authoringPlan();
if (plan.length !== matrixSize) throw new Error(`Expected ${matrixSize} ${matrixMode} cells, received ${plan.length}.`);
const matrixLabel = matrixMode === "register-panel"
  ? "12 registers × 2 page kinds"
  : matrixMode === "media-treatment"
  ? "10 media treatments × one agent-authored page"
  : "3 archetypes × 2 page kinds × 1 canonical register";

if (!execute) {
  console.log(JSON.stringify({
    dryRun: true,
    message: "No model, browser, judge, storage, or database calls were made. Pass --execute to run the author-only canary.",
    configuredModel: process.env["ASA_GENERATION_MODEL"] ?? "provider default",
    matrix: matrixLabel,
    ceilingUsd: maxCostUsd,
    reservePerRunUsd,
    maxToolCalls,
    seedMode,
    plan: plan.map(({ prompt: _prompt, ...item }) => item),
  }, null, 2));
  process.exit(0);
}

interface CanaryRun {
  id: string;
  archetypeId: string;
  registerId: string;
  pageKind: "marketing" | "editorial";
  status: "complete" | "failed";
  cost: CostSnapshot;
  error?: string;
  summary?: string;
  toolCalls?: Array<{ name: string; args: unknown }>;
  authorship?: V7AuthorshipEvidence;
  documentDigest?: string;
  htmlDigest?: string;
  compositionFingerprint?: string;
  divergence?: RegisterDivergence;
  escapeHatch?: "none" | "approved" | "authored";
  durationMs?: number;
  mediaTreatment?: V7MediaTreatment;
  creativeCapability?: DavinciBenchCapability;
  generatedAssetCount?: number;
  selectedAssetIds?: string[];
}

interface CanaryLedger {
  schemaVersion: 1;
  batchId: string;
  provider: string;
  modelId: string;
  matrix?: "canonical" | "register-panel" | "media-treatment";
  ceilingUsd: number;
  reservePerRunUsd: number;
  maxToolCalls: number;
  seedMode?: V7SeedMode;
  spentUsd: number;
  runs: CanaryRun[];
}

async function readLedger(provider: string, modelId: string): Promise<CanaryLedger> {
  try {
    const parsed = JSON.parse(await readFile(ledgerPath, "utf8")) as CanaryLedger;
    if (parsed.batchId !== batchId || parsed.provider !== provider || parsed.modelId !== modelId ||
        parsed.ceilingUsd !== maxCostUsd || parsed.maxToolCalls !== maxToolCalls ||
        (parsed.seedMode ?? "blueprint") !== seedMode ||
        (parsed.matrix ?? "canonical") !== matrixMode) {
      throw new Error("Existing authoring ledger does not match this immutable batch/model/ceiling.");
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return {
      schemaVersion: 1,
      batchId,
      provider,
      modelId,
      matrix: matrixMode,
      ceilingUsd: maxCostUsd,
      reservePerRunUsd,
      maxToolCalls,
      seedMode,
      spentUsd: 0,
      runs: [],
    };
  }
}

async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, path);
}

function boundAssetIds(nodes: readonly PageNode[]): string[] {
  const ids = new Set<string>();
  const visit = (node: PageNode): void => {
    for (const binding of Object.values(node.bindings?.assets ?? {})) ids.add(binding.assetId);
    for (const children of Object.values(node.slots ?? {})) for (const child of children) visit(child);
  };
  for (const node of nodes) visit(node);
  return [...ids].sort();
}

const model = getAsaModel("generation");
if (model.provider !== "xai" || model.id !== "grok-4.5") {
  throw new Error(`Authoring canary requires xai/grok-4.5, resolved ${model.provider}/${model.id}.`);
}
const ledger = await readLedger(model.provider, model.id);
const completed = new Set(ledger.runs.filter((run) => run.status === "complete").map((run) => run.id));

for (const item of plan.slice(0, limit)) {
  if (completed.has(item.legacyDesignId)) continue;
  if (ledger.spentUsd + reservePerRunUsd > maxCostUsd) {
    console.error(`[asa:v7:authoring-canary] stopped before ${item.registerId}/${item.pageKind}: reserve would cross $${maxCostUsd.toFixed(2)}.`);
    break;
  }
  const meter = new JobCostMeter();
  const startedAt = performance.now();
  let authored: AuthoredPageResult | undefined;
  try {
    const archetype = getArchetype(item.archetypeId);
    if (!archetype) throw new Error(`Missing archetype ${item.archetypeId}.`);
    const register = ARCHETYPE_PROFILES
      .find((profile) => profile.archetypeId === item.archetypeId)
      ?.registers.find((candidate) => candidate.id === item.registerId);
    if (!register) throw new Error(`Missing register ${item.archetypeId}/${item.registerId}.`);
    const designSystem = resolveDesignSystem(archetype, {
      id: `ds_${item.legacyDesignId}`,
      prompt: item.prompt,
      variantSeed: 0,
    });
    const creativeSurface = matrixMode === "media-treatment"
      ? createLocalCreativeAssetSurface(designSystem, 4)
      : undefined;
    const intent = createFallbackIntentPlan(item.prompt);
    authored = await authorPageDocument({
      prompt: item.prompt,
      intent,
      identity: { archetypeId: item.archetypeId, designSystemId: `ds_${item.legacyDesignId}`, version: 1 },
      styleIntent: { archetypeId: item.archetypeId, registerId: item.registerId },
      styleSelectionMode: "lock",
      styleSelectionSource: "bias",
      authorshipRequirements: item.authorshipRequirements,
      maxToolCalls,
      seedMode,
      meter,
      ...(creativeSurface ? { creativeAssetGenerator: creativeSurface.generator } : {}),
    });
    if (authored.authorship.classification !== "agent-authored" || authored.authorship.promptCoverage.ratio !== 1) {
      throw new Error(`Authorship gate failed: classification=${authored.authorship.classification}, coverage=${authored.authorship.promptCoverage.ratio}.`);
    }
    const selectedAssetIds = boundAssetIds(authored.document.nodes);
    const generatedSelectedAssets = creativeSurface?.assets.filter((asset) => selectedAssetIds.includes(asset.id)) ?? [];
    if (matrixMode === "media-treatment") {
      const creativeCalls = authored.toolCalls.filter((call) => call.name === item.creativeCapability);
      const wrongModeAssets = generatedSelectedAssets.filter((asset) => asset.semantics?.visualMode !== register.mediaRecipe.preferredMode);
      const bindingMutationCalls = authored.toolCalls.filter((call) =>
        ["bindAsset", "addNode", "replaceNode"].includes(call.name)
        && generatedSelectedAssets.some((asset) => JSON.stringify(call.args).includes(`"${asset.id}"`))
      );
      if (creativeCalls.length < 1 || bindingMutationCalls.length < 1 || generatedSelectedAssets.length < 1 || wrongModeAssets.length > 0) {
        throw new Error(`Media authorship gate failed: expectedCapability=${item.creativeCapability}, matchingCalls=${creativeCalls.length}, bindingMutations=${bindingMutationCalls.length}, selectedGeneratedAssets=${generatedSelectedAssets.length}, wrongModeAssets=${wrongModeAssets.length}.`);
      }
    }
    const compiled = compilePageDocument(authored.document, { layoutStructure: designSystem.layout });
    if (!compiled.ok || !compiled.page) throw new Error(compiled.diagnostics.map((diagnostic) => diagnostic.message).join("; "));
    const rendered = renderCompiledPage(compiled.page, designSystem, creativeSurface?.assets ?? []);
    const divergence = measureRegisterDivergence(authored.document);
    if (!divergence) throw new Error(`Unable to measure register divergence for ${item.registerId}.`);
    const cellDirectory = join(outputDirectory, "cells", item.legacyDesignId);
    await mkdir(cellDirectory, { recursive: true });
    await writeFile(join(cellDirectory, "document.json"), canonicalV7Json(authored.document), "utf8");
    await writeFile(join(cellDirectory, "page.html"), rendered.html, "utf8");
    await writeFile(join(cellDirectory, "authorship.json"), canonicalV7Json(authored.authorship), "utf8");
    if (creativeSurface) {
      await writeFile(join(cellDirectory, "selected-assets.json"), canonicalV7Json(generatedSelectedAssets), "utf8");
    }
    const cost = meter.snapshot();
    ledger.spentUsd = Number((ledger.spentUsd + cost.totalUsd).toFixed(8));
    ledger.runs.push({
      id: item.legacyDesignId,
      archetypeId: item.archetypeId,
      registerId: item.registerId,
      pageKind: item.pageKind,
      status: "complete",
      cost,
      summary: authored.summary,
      toolCalls: authored.toolCalls,
      authorship: authored.authorship,
      documentDigest: v7Sha256(canonicalV7Json(authored.document)),
      htmlDigest: v7Sha256(rendered.html),
      compositionFingerprint: compiled.page.distinctiveness.compositionFingerprint,
      divergence,
      escapeHatch: compiled.page.distinctiveness.escapeHatch?.status ?? "none",
      durationMs: Math.round(performance.now() - startedAt),
      ...(item.mediaTreatment ? { mediaTreatment: item.mediaTreatment } : {}),
      ...(item.creativeCapability ? { creativeCapability: item.creativeCapability } : {}),
      ...(creativeSurface ? {
        generatedAssetCount: creativeSurface.assets.length,
        selectedAssetIds: generatedSelectedAssets.map((asset) => asset.id).sort(),
      } : {}),
    });
    console.error(`[asa:v7:authoring-canary] ${item.registerId}/${item.pageKind}: complete $${cost.totalUsd.toFixed(4)}`);
  } catch (error) {
    const cost = meter.snapshot();
    ledger.spentUsd = Number((ledger.spentUsd + cost.totalUsd).toFixed(8));
    ledger.runs.push({
      id: item.legacyDesignId,
      archetypeId: item.archetypeId,
      registerId: item.registerId,
      pageKind: item.pageKind,
      status: "failed",
      cost,
      error: error instanceof Error ? error.message : String(error),
      durationMs: Math.round(performance.now() - startedAt),
      ...(authored ? { summary: authored.summary, toolCalls: authored.toolCalls, authorship: authored.authorship } : {}),
      ...(item.mediaTreatment ? { mediaTreatment: item.mediaTreatment } : {}),
      ...(item.creativeCapability ? { creativeCapability: item.creativeCapability } : {}),
    });
    console.error(`[asa:v7:authoring-canary] ${item.registerId}/${item.pageKind}: failed — ${error instanceof Error ? error.message : String(error)}`);
  }
  await writeJsonAtomic(ledgerPath, ledger);
  if (ledger.spentUsd > maxCostUsd) throw new Error(`Authoring canary crossed its $${maxCostUsd.toFixed(2)} ceiling.`);
}

const latestById = new Map(ledger.runs.map((run) => [run.id, run]));
const finalRuns = plan.map((item) => latestById.get(item.legacyDesignId)).filter((run): run is CanaryRun => !!run);
const passed = finalRuns.filter((run) => run.status === "complete").length;
const report = {
  schemaVersion: 1,
  batchId,
  createdAt: new Date().toISOString(),
  provider: model.provider,
  modelId: model.id,
  matrix: matrixLabel,
  visionCalls: 0,
  browserCalls: 0,
  requiredCells: matrixSize,
  passedCells: passed,
  spentUsd: ledger.spentUsd,
  ceilingUsd: maxCostUsd,
  maxToolCalls,
  seedMode,
  divergence: summarizeDivergence(finalRuns.flatMap((run) => run.divergence ? [run.divergence] : [])),
  escapeUsage: {
    approved: finalRuns.filter((run) => run.escapeHatch === "approved").length,
    authored: finalRuns.filter((run) => run.escapeHatch === "authored").length,
  },
  decision: passed === matrixSize ? "pass" : "incomplete-or-failed",
  runs: finalRuns,
};
await writeJsonAtomic(reportPath, report);
console.log(JSON.stringify({ reportPath, decision: report.decision, passedCells: passed, requiredCells: matrixSize, spentUsd: ledger.spentUsd }, null, 2));
if (report.decision !== "pass") process.exitCode = 1;
