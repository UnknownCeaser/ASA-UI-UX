import { createHash } from "node:crypto";
import type { DesignSystem } from "../design-system/types.js";
import { JobCostMeter, type CostSnapshot } from "../generation/cost-meter.js";
import {
  persistV7Artifact,
  type LoadedV7Artifact,
  type PersistedV7Artifact,
} from "./artifacts.js";
import {
  authorPageDocument,
  type AuthoredPageResult,
  type AuthoringToolEvent,
  type AvailableAuthoringAsset,
  type RunAuthoringAgent,
} from "./authoring-session.js";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage, type RenderableV7Asset } from "./renderer-preact.js";
import {
  repairPageDocument,
  runV7DistinctivenessRepairLoop,
  type V7ArtistryRepairRecord,
} from "./artistry-repair.js";
import {
  evaluateRenderedDistinctiveness,
  type V7RenderedDistinctivenessReport,
  type V7VisualJudge,
} from "./visual-evidence.js";
import { createProductionVisualJudge } from "./visual-judge.js";
import type { StyleAxisPreferences } from "./contracts.js";
import { getArchetypeProfile } from "./profiles.js";
import { resolveStyleCommitment } from "./registers.js";
import { createDefaultArtistryIntent } from "./artistry.js";

const NODE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,127}$/;

export interface V7RefinementInput {
  legacyDesignId: string;
  runId: string;
  turn: string;
  parent: LoadedV7Artifact;
  designSystem: DesignSystem;
  targetNodeId?: string;
  styleChange?: { registerId?: string; axes?: StyleAxisPreferences };
}

export type V7RefinementResult =
  | {
      status: "complete";
      artifact: PersistedV7Artifact;
      authoring: AuthoredPageResult;
      visualDistinctiveness: V7RenderedDistinctivenessReport;
      artistryRepairs: readonly V7ArtistryRepairRecord[];
      cost: CostSnapshot;
    }
  | {
      status: "rejected";
      reason: string;
      artifact: PersistedV7Artifact;
      authoring: AuthoredPageResult;
      visualDistinctiveness: V7RenderedDistinctivenessReport;
      artistryRepairs: readonly V7ArtistryRepairRecord[];
      cost: CostSnapshot;
    }
  | { status: "failed"; error: string; cost: CostSnapshot };

export interface V7RefinementDeps {
  maxToolCalls?: number;
  maxArtistryRepairs?: number;
  runAgent?: RunAuthoringAgent;
  visualJudge?: V7VisualJudge;
  createVisualJudge?: typeof createProductionVisualJudge;
  evaluateVisual?: typeof evaluateRenderedDistinctiveness;
  repair?: typeof repairPageDocument;
  persist?: typeof persistV7Artifact;
  meter?: JobCostMeter;
  onToolStart?: (event: AuthoringToolEvent) => void;
}

export function v7RefinementTurnDigest(turn: string): string {
  return `sha256:${createHash("sha256").update(turn.trim()).digest("hex")}`;
}

/** Resolve the stable component selector emitted by the V7 targeting bridge. */
export function v7NodeIdFromSelector(selector: string | undefined): string | undefined {
  if (!selector) return undefined;
  const match = /^\[data-asa-node=(?:"([A-Za-z][A-Za-z0-9_-]{0,127})"|'([A-Za-z][A-Za-z0-9_-]{0,127})')\]$/.exec(selector.trim());
  return match?.[1] ?? match?.[2];
}

/** Apply an exact cosmetic register projection without changing semantic topology or authored content. */
export function projectV7DocumentStyle(
  document: LoadedV7Artifact["document"],
  styleChange: NonNullable<V7RefinementInput["styleChange"]>,
): LoadedV7Artifact["document"] {
  const projected = structuredClone(document);
  const profile = getArchetypeProfile(projected.identity.archetypeId);
  const register = profile?.registers.find((candidate) => candidate.id === (styleChange.registerId ?? projected.style.registerId));
  if (!register) throw new Error(`Refinement register ${JSON.stringify(styleChange.registerId)} is not governed by this archetype.`);
  for (const [key, value] of Object.entries(styleChange.axes ?? {})) {
    if (!(register.allowedAxes[key as keyof typeof register.allowedAxes] as readonly unknown[]).includes(value)) {
      throw new Error(`${key}=${String(value)} is not allowed by ${register.id}.`);
    }
  }
  projected.style = resolveStyleCommitment(register, styleChange.axes, "refinement");
  const project = (nodes: typeof projected.nodes): void => {
    for (const node of nodes) {
      const recipe = register.recipes[node.component];
      if (recipe) node.variant = recipe.defaultVariant;
      for (const children of Object.values(node.slots ?? {})) project(children);
    }
  };
  project(projected.nodes);
  projected.artistry = createDefaultArtistryIntent(projected.identity.archetypeId, projected.nodes, register.id);
  return projected;
}

function authoringAssets(assets: readonly RenderableV7Asset[]): AvailableAuthoringAsset[] {
  return assets.map((asset) => ({
    id: asset.id,
    kind: asset.kind,
    description: `Existing immutable ${asset.kind} asset`,
    altRequired: asset.kind !== "logo",
    ...(asset.lifecycle ? { lifecycle: asset.lifecycle } : {}),
    ...(asset.semantics ? { semantics: asset.semantics } : {}),
  }));
}

/**
 * Refine an accepted V7 artifact as a new immutable PageDocument revision. The parent artifact is
 * never mutated, and the result is never publishable unless the fresh Phase 3 run accepts it.
 */
export async function runV7Refinement(
  input: V7RefinementInput,
  deps: V7RefinementDeps = {},
): Promise<V7RefinementResult> {
  const meter = deps.meter ?? new JobCostMeter();
  try {
    const turn = input.turn.trim();
    if (!turn) throw new Error("A non-empty refinement turn is required.");
    if (input.parent.document.identity.archetypeId !== input.designSystem.meta.archetypeId) {
      throw new Error("Refinement design system does not match the parent PageDocument archetype.");
    }
    if (input.targetNodeId && (!NODE_ID.test(input.targetNodeId) ||
        !input.parent.compiled.sourceMap[input.targetNodeId])) {
      throw new Error(`Refinement target ${JSON.stringify(input.targetNodeId)} is not a node in the parent PageDocument.`);
    }

    const initialDocument = input.styleChange
      ? projectV7DocumentStyle(input.parent.document, input.styleChange)
      : structuredClone(input.parent.document);

    const assets = [...input.parent.assets];
    const availableAssets = authoringAssets(assets);
    const targetedTurn = input.targetNodeId
      ? `Refine the existing component node ${input.targetNodeId}. Preserve unrelated nodes unless the requested change requires a governed composition adjustment.\n\nUser request: ${turn}`
      : `Refine the existing PageDocument. Preserve unrelated nodes and stable node ids.\n\nUser request: ${turn}`;
    const exactStyleProjectionAgent: RunAuthoringAgent | undefined = input.styleChange
      ? async () => ({
          summary: `Projected the page cosmetically into ${initialDocument.style.registerId}; semantic topology and content were preserved.`,
          toolCalls: [],
        })
      : deps.runAgent;
    const authoring = await authorPageDocument({
      prompt: targetedTurn,
      intent: input.parent.intent,
      identity: input.parent.document.identity,
      initialDocument,
      assets: availableAssets,
      maxToolCalls: deps.maxToolCalls ?? 16,
      meter,
      ...(deps.onToolStart ? { onToolStart: deps.onToolStart } : {}),
    }, exactStyleProjectionAgent ? { runAgent: exactStyleProjectionAgent } : {});

    const judge = deps.visualJudge ?? (deps.createVisualJudge ?? createProductionVisualJudge)({ meter });
    const loop = await runV7DistinctivenessRepairLoop({
      document: authoring.document,
      intent: input.parent.intent,
      prompt: `${input.parent.intent.product}\nRefinement: ${turn}`,
      designSystem: input.designSystem,
      assets,
      authoringAssets: availableAssets,
      judge,
      maxIterations: deps.maxArtistryRepairs ?? 2,
      maxToolCallsPerRepair: Math.min(8, deps.maxToolCalls ?? 16),
      meter,
    }, {
      ...(deps.evaluateVisual ? { evaluateVisual: deps.evaluateVisual } : {}),
      ...(deps.repair ? { repair: deps.repair } : {}),
      ...(deps.runAgent ? { runAgent: deps.runAgent } : {}),
    });
    const accepted = loop.currentCandidate.status === "accepted";
    const compiled = compilePageDocument(loop.document, {
      ...(input.designSystem.layout ? { layoutStructure: input.designSystem.layout } : {}),
    });
    if (!compiled.ok || !compiled.page) throw new Error(compiled.diagnostics.map((item) => item.message).join("; "));
    const rendered = renderCompiledPage(compiled.page, input.designSystem, assets);
    const artifact = await (deps.persist ?? persistV7Artifact)({
      runId: input.runId,
      document: loop.document,
      intent: input.parent.intent,
      rendered,
      assets,
      source: {
        mode: "direct",
        legacyDesignId: input.legacyDesignId,
        parentRunId: input.parent.manifest.runId,
        refinementTurnDigest: v7RefinementTurnDigest(turn),
        ...(input.targetNodeId ? { targetNodeId: input.targetNodeId } : {}),
      },
      authoring: { summary: authoring.summary, toolCalls: authoring.toolCalls, evidence: authoring.authorship },
      visualDistinctiveness: loop.report,
      ...(loop.captures.length ? { visualCaptures: loop.captures } : {}),
      artistryRepairs: loop.repairs,
      artistryDecision: accepted ? "accepted" : "rejected",
      ...(input.designSystem.layout ? { layoutStructure: input.designSystem.layout } : {}),
      selectionEvidence: {
        source: loop.document.style.selectionSource,
        fallbackRegisterId: initialDocument.style.registerId,
        committedRegisterId: loop.document.style.registerId,
        shortlist: authoring.styleSelectionEvidence.shortlist,
      },
    });
    if (!accepted) {
      const reason = loop.currentCandidate.status === "pending_judgement"
        ? "The refinement remains unpublished because Phase 3 has no completed visual judgement."
        : `The refinement remains unpublished because its authored candidate failed Phase 3 after ${loop.repairs.length} repair attempt(s).`;
      return {
        status: "rejected",
        reason,
        artifact,
        authoring,
        visualDistinctiveness: loop.report,
        artistryRepairs: loop.repairs,
        cost: meter.snapshot(),
      };
    }
    return {
      status: "complete",
      artifact,
      authoring,
      visualDistinctiveness: loop.report,
      artistryRepairs: loop.repairs,
      cost: meter.snapshot(),
    };
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message : String(error), cost: meter.snapshot() };
  }
}
