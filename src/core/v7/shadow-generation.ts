import {
  v7ShadowConfig,
  type V7AuthorMode,
  type V7SeedMode,
  type V7DistinctivenessMode,
  type V7GenerationMode,
  type V7RegisterMode,
} from "../../config.js";
import type { DesignSystem } from "../design-system/types.js";
import { JobCostMeter, type CostSnapshot } from "../generation/cost-meter.js";
import { persistV7Artifact, type PersistedV7Artifact } from "./artifacts.js";
import {
  authorPageDocument,
  type AuthoredPageResult,
  type AvailableAuthoringAsset,
  type RunAuthoringAgent,
} from "./authoring-session.js";
import { compilePageDocument } from "./compiler.js";
import { ArtistryCapabilityCatalog, EMPTY_ARTISTRY_CAPABILITY_CATALOG } from "./artistry.js";
import type { PageDocument, PageIdentityRef, PageNode } from "./contracts.js";
import { createFallbackIntentPlan } from "./intent.js";
import { getArchetypeProfile } from "./profiles.js";
import { renderCompiledPage, type RenderableV7Asset } from "./renderer-preact.js";
import { renderHydratableV7Page } from "./runtime-preact.js";
import { retrieveCatalogForIntent } from "./retrieval.js";
import { createPageSeedDocument } from "./seed.js";
import {
  evaluateRenderedDistinctiveness,
  type V7RenderedDistinctivenessReport,
  type V7VisualJudge,
} from "./visual-evidence.js";
import { createProductionVisualJudge } from "./visual-judge.js";
import {
  repairPageDocument,
  runV7DistinctivenessRepairLoop,
  type V7ArtistryRepairRecord,
  type V7DistinctivenessRepairLoopResult,
} from "./artistry-repair.js";
import { createLocalCreativeAssetSurface, type LocalCreativeAssetSurface } from "./creative-assets.js";
import { CANONICAL_REGISTER_BY_ARCHETYPE, resolveStyleCommitment, shortlistRegisters, type StyleIntent } from "./registers.js";
import type { V7AuthorshipRequirement } from "./authorship.js";

export interface V7ShadowAsset extends RenderableV7Asset, AvailableAuthoringAsset {}

export interface V7ShadowGenerationInput {
  legacyDesignId: string;
  prompt: string;
  designSystem?: DesignSystem;
  assets?: readonly V7ShadowAsset[];
  styleIntent?: StyleIntent;
  priorRegisterSelections?: Readonly<Record<string, number>>;
  /** Optional machine-checkable authoring requirements used by controlled calibration runs. */
  authorshipRequirements?: readonly V7AuthorshipRequirement[];
}

export type V7ShadowGenerationResult =
  | { status: "disabled" }
  | { status: "skipped"; reason: "missing_identity" | "unsupported_archetype" | "unsupported_page_kind" }
  | {
      status: "complete";
      artifact: PersistedV7Artifact;
      authoring: AuthoredPageResult | null;
      visualDistinctiveness: V7RenderedDistinctivenessReport | null;
      artistryRepairs: readonly V7ArtistryRepairRecord[];
      cost: CostSnapshot;
    }
  | {
      status: "rejected";
      reason: string;
      artifact: PersistedV7Artifact;
      authoring: AuthoredPageResult | null;
      visualDistinctiveness: V7RenderedDistinctivenessReport;
      artistryRepairs: readonly V7ArtistryRepairRecord[];
      cost: CostSnapshot;
    }
  | { status: "failed"; error: string; cost?: CostSnapshot };

export interface V7ShadowGenerationDeps {
  mode?: V7GenerationMode;
  authorMode?: V7AuthorMode;
  /** How much of the page the engine writes before the author arrives. */
  seedMode?: V7SeedMode;
  maxToolCalls?: number;
  runAgent?: RunAuthoringAgent;
  persist?: typeof persistV7Artifact;
  distinctivenessMode?: V7DistinctivenessMode;
  visualJudge?: V7VisualJudge;
  evaluateVisual?: typeof evaluateRenderedDistinctiveness;
  repair?: typeof repairPageDocument;
  maxArtistryRepairs?: number;
  createVisualJudge?: typeof createProductionVisualJudge;
  meter?: JobCostMeter;
  registerMode?: V7RegisterMode;
  styleSelectionMode?: "bias" | "lock";
  /** Fail before visual judging when a controlled run did not make a substantive, covered edit. */
  requireAgentAuthorship?: boolean;
  /** Override the local data-URI fallback with a staged Bench surface. */
  createCreativeAssetSurface?: (designSystem: DesignSystem) => LocalCreativeAssetSurface;
  /**
   * Supplies the governed artistry capability catalog. Omitted in tests and offline runs, where the
   * empty catalog keeps capability resolution fail-closed without touching storage.
   */
  loadArtistryCapabilities?: () => Promise<ArtistryCapabilityCatalog>;
}

function safeIdentityId(value: string): string {
  return `ds_${value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120)}`;
}

function referencedAssetIds(document: PageDocument): string[] {
  const ids = new Set<string>();
  const visit = (node: PageNode): void => {
    for (const binding of Object.values(node.bindings?.assets ?? {})) ids.add(binding.assetId);
    for (const children of Object.values(node.slots ?? {})) for (const child of children) visit(child);
  };
  for (const node of document.nodes) visit(node);
  return [...ids].sort();
}

/**
 * Run v7 from an already-completed v6 design. The function is deliberately fail-open to v6: every
 * v7 error becomes a structured result, while v6 HTML and its database row remain untouched.
 */
export async function runV7ShadowGeneration(
  input: V7ShadowGenerationInput,
  deps: V7ShadowGenerationDeps = {},
): Promise<V7ShadowGenerationResult> {
  let config: ReturnType<typeof v7ShadowConfig>;
  try {
    config = v7ShadowConfig();
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message : String(error) };
  }
  const mode = deps.mode ?? config.mode;
  const registerMode = deps.registerMode ?? config.registerMode;
  if (mode === "off") return { status: "disabled" };
  if (!input.designSystem) return { status: "skipped", reason: "missing_identity" };
  if (!getArchetypeProfile(input.designSystem.meta.archetypeId)) {
    return { status: "skipped", reason: "unsupported_archetype" };
  }
  const intent = createFallbackIntentPlan(input.prompt);
  // The lexicon's recall is unknown outside its own calibration corpus, and a board cannot measure
  // it — only live prompts can. One line per generation: what the classifier saw, so misses can be
  // read out of production logs instead of discovered by a reviewer three rounds later.
  const promised = intent.sections.flatMap((section) => section.deliverable ? [`${section.deliverable.kind}:${section.deliverable.phrase}`] : []);
  console.info(`[asa-v7] deliverables ${promised.length > 0 ? promised.join(" + ") : "none"} :: ${input.prompt.slice(0, 120)}`);
  if (intent.pageKind !== "marketing" && intent.pageKind !== "editorial") {
    return { status: "skipped", reason: "unsupported_page_kind" };
  }
  const meter = deps.meter ?? new JobCostMeter();

  try {
    const identity: PageIdentityRef = {
      archetypeId: input.designSystem.meta.archetypeId,
      designSystemId: safeIdentityId(input.designSystem.meta.id),
      version: 1,
    };
    const canonicalRegisterId = CANONICAL_REGISTER_BY_ARCHETYPE[identity.archetypeId];
    const effectiveStyleIntent: StyleIntent | undefined = registerMode === "canonical"
      ? { archetypeId: identity.archetypeId, ...(canonicalRegisterId ? { registerId: canonicalRegisterId } : {}) }
      : input.styleIntent;
    // The author sees only the semantic registry projection. Render URLs/data and provenance stay out of
    // the model context (a bundled asset can be ~1 MB and is never an author-controlled value).
    const authoringAssets: AvailableAuthoringAsset[] = (input.assets ?? []).map(({ id, kind, description, altRequired, lifecycle, semantics }) => ({
      id,
      kind,
      description,
      altRequired,
      ...(lifecycle ? { lifecycle } : {}),
      ...(semantics ? { semantics } : {}),
    }));
    const renderedAssets: RenderableV7Asset[] = (input.assets ?? []).map(({ id, kind, src, mimeType, width, height, provenance, lifecycle, animation, image, semantics }) => ({
      id,
      kind,
      src,
      ...(mimeType ? { mimeType } : {}),
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
      ...(provenance ? { provenance } : {}),
      ...(lifecycle ? { lifecycle } : {}),
      ...(animation ? { animation } : {}),
      ...(image ? { image } : {}),
      ...(semantics ? { semantics } : {}),
    }));
    const authorMode = deps.authorMode ?? config.authorMode;
    let document;
    let authoring: AuthoredPageResult | null = null;
    if (authorMode === "agent") {
      const creativeSurface = deps.createCreativeAssetSurface?.(input.designSystem)
        ?? createLocalCreativeAssetSurface(input.designSystem);
      authoring = await authorPageDocument({
        prompt: input.prompt,
        intent,
        identity,
        assets: authoringAssets,
        maxToolCalls: deps.maxToolCalls ?? config.maxToolCalls,
        seedMode: deps.seedMode ?? config.seedMode,
        meter,
        creativeAssetGenerator: creativeSurface.generator,
        ...(effectiveStyleIntent ? { styleIntent: effectiveStyleIntent } : {}),
        styleSelectionSource: registerMode === "canonical" ? "auto" : effectiveStyleIntent?.registerId ? "bias" : "auto",
        ...(input.priorRegisterSelections ? { priorRegisterSelections: input.priorRegisterSelections } : {}),
        ...(input.authorshipRequirements ? { authorshipRequirements: input.authorshipRequirements } : {}),
        ...((deps.styleSelectionMode ?? (registerMode === "canonical" ? "lock" : "bias")) === "lock" ? { styleSelectionMode: "lock" as const } : {}),
      }, deps.runAgent ? { runAgent: deps.runAgent } : {});
      document = authoring.document;
      const committedAssetIds = new Set(referencedAssetIds(document));
      await creativeSurface.commitReferencedAssets?.([...committedAssetIds]);
      for (const asset of creativeSurface.assets) {
        if (asset.kind === "animation" && committedAssetIds.has(asset.id) && asset.animation) {
          committedAssetIds.add(asset.animation.posterAssetId);
        }
      }
      const committedAssets = creativeSurface.assets.filter((asset) => committedAssetIds.has(asset.id));
      renderedAssets.push(...committedAssets);
      authoringAssets.push(...committedAssets.map(({ id, kind, description, altRequired, semantics }) => ({
        id, kind, description, altRequired, ...(semantics ? { semantics } : {}),
      })));
      if (deps.requireAgentAuthorship && (
        authoring.authorship.classification !== "agent-authored" ||
        authoring.authorship.promptCoverage.ratio !== 1
      )) {
        return {
          status: "failed",
          error: `Agentic authorship gate failed before visual judging: classification=${authoring.authorship.classification}, promptCoverage=${authoring.authorship.promptCoverage.ratio}.`,
          cost: meter.snapshot(),
        };
      }
    } else {
      const profile = getArchetypeProfile(identity.archetypeId)!;
      const selected = (registerMode === "canonical"
        ? profile.registers.find((candidate) => candidate.id === effectiveStyleIntent?.registerId)
        : shortlistRegisters(profile.registers, input.prompt, intent.pageKind, effectiveStyleIntent, input.priorRegisterSelections)[0]?.register) ?? profile.registers[0]!;
      document = createPageSeedDocument(intent, identity, resolveStyleCommitment(
        selected,
        effectiveStyleIntent?.axes,
        registerMode === "canonical" ? "auto" : effectiveStyleIntent?.registerId ? "bias" : "auto",
      ));
    }
    // The author may inspect several registered inputs, but the immutable artifact retains only assets
    // actually bound by the accepted document (plus an animation's required poster companion).
    const boundAssetIds = new Set(referencedAssetIds(document));
    for (const asset of renderedAssets) {
      if (asset.kind === "animation" && boundAssetIds.has(asset.id) && asset.animation) {
        boundAssetIds.add(asset.animation.posterAssetId);
      }
    }
    for (let index = renderedAssets.length - 1; index >= 0; index -= 1) {
      if (!boundAssetIds.has(renderedAssets[index]!.id)) renderedAssets.splice(index, 1);
    }
    const distinctivenessMode = deps.distinctivenessMode ?? config.distinctivenessMode;
    let visualDistinctiveness: V7RenderedDistinctivenessReport | null = null;
    let visualCaptures: V7DistinctivenessRepairLoopResult["captures"] = [];
    let artistryRepairs: readonly V7ArtistryRepairRecord[] = [];
    let rejectionReason: string | undefined;
    if (distinctivenessMode !== "off") {
      const judge = deps.visualJudge ?? (
        distinctivenessMode === "gate" && !deps.evaluateVisual
          ? (deps.createVisualJudge ?? createProductionVisualJudge)({ meter })
          : undefined
      );
      const loop = await runV7DistinctivenessRepairLoop({
        document,
        intent,
        prompt: input.prompt,
        designSystem: input.designSystem,
        assets: renderedAssets,
        authoringAssets,
        ...(judge ? { judge } : {}),
        maxIterations: distinctivenessMode === "gate"
          ? deps.maxArtistryRepairs ?? config.maxArtistryRepairs
          : 0,
        maxToolCallsPerRepair: Math.min(8, deps.maxToolCalls ?? config.maxToolCalls),
        meter,
      }, {
        ...(deps.evaluateVisual ? { evaluateVisual: deps.evaluateVisual } : {}),
        ...(deps.repair ? { repair: deps.repair } : {}),
        ...(deps.runAgent ? { runAgent: deps.runAgent } : {}),
      });
      document = loop.document;
      visualDistinctiveness = loop.report;
      visualCaptures = loop.captures;
      artistryRepairs = loop.repairs;
      if (distinctivenessMode === "gate" && loop.currentCandidate.status !== "accepted") {
        rejectionReason =
          loop.currentCandidate.status === "pending_judgement"
            ? "Phase 3 gate requires a configured visual judge; mechanical image distance alone cannot accept a candidate."
            : `Authored candidate ${loop.currentCandidate.candidateId} failed the Phase 3 rendered distinctiveness gate after ${artistryRepairs.length} repair attempt(s).`;
      }
    }
    // A capability catalog that cannot be loaded must never fail a generation: the empty catalog is
    // the safe default, and a document that references a capability it cannot get is refused by the
    // compiler anyway. Degrading here would be silent, so the failure is reported to the run log.
    let artistryCapabilities = EMPTY_ARTISTRY_CAPABILITY_CATALOG;
    if (deps.loadArtistryCapabilities) {
      try {
        artistryCapabilities = await deps.loadArtistryCapabilities();
      } catch (error) {
        console.error(
          `[asa:v7] artistry capability catalog unavailable; continuing with governed components only: ` +
          `${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    const compiled = compilePageDocument(document, {
      artistryCapabilities,
      ...(input.designSystem.layout ? { layoutStructure: input.designSystem.layout } : {}),
    });
    if (!compiled.ok || !compiled.page) throw new Error(compiled.diagnostics.map((item) => item.message).join("; "));
    const rendered = renderedAssets.some((asset) => asset.kind === "animation")
      ? renderHydratableV7Page(compiled.page, input.designSystem, renderedAssets, "/v7/runtime/v7-runtime.js")
      : renderCompiledPage(compiled.page, input.designSystem, renderedAssets);
    const persisted = await (deps.persist ?? persistV7Artifact)({
      runId: `v7_${input.legacyDesignId}`,
      document,
      intent,
      rendered,
      assets: renderedAssets,
      source: { mode: mode === "direct" ? "direct" : "shadow", legacyDesignId: input.legacyDesignId },
      ...(visualDistinctiveness ? { visualDistinctiveness } : {}),
      ...(visualCaptures.length ? { visualCaptures } : {}),
      artistryRepairs,
      ...(input.designSystem.layout ? { layoutStructure: input.designSystem.layout } : {}),
      artistryDecision: distinctivenessMode === "gate" ? (rejectionReason ? "rejected" : "accepted") : "unassessed",
      ...(authoring ? { authoring: { summary: authoring.summary, toolCalls: authoring.toolCalls, evidence: authoring.authorship } } : {}),
      selectionEvidence: authoring ? {
        source: document.style.selectionSource,
        ...authoring.styleSelectionEvidence,
      } : {
        source: document.style.selectionSource,
        fallbackRegisterId: document.style.registerId,
        committedRegisterId: document.style.registerId,
        shortlist: [],
      },
    });
    if (rejectionReason && visualDistinctiveness) {
      return {
        status: "rejected",
        reason: rejectionReason,
        artifact: persisted,
        authoring,
        visualDistinctiveness,
        artistryRepairs,
        cost: meter.snapshot(),
      };
    }
    return { status: "complete", artifact: persisted, authoring, visualDistinctiveness, artistryRepairs, cost: meter.snapshot() };
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message : String(error), cost: meter.snapshot() };
  }
}

/** A compact, side-effect-free preview used by health/observability surfaces. */
export function v7ShadowCoverage(prompt: string, archetypeId: string): {
  pageKind: string;
  archetypeSupported: boolean;
  uncoveredSections: readonly string[];
} {
  const intent = createFallbackIntentPlan(prompt);
  const profile = getArchetypeProfile(archetypeId);
  const retrieval = profile ? retrieveCatalogForIntent(intent, archetypeId) : undefined;
  return {
    pageKind: intent.pageKind,
    archetypeSupported: !!profile,
    uncoveredSections: retrieval?.uncoveredSections ?? intent.sections.map((section) => section.id),
  };
}
