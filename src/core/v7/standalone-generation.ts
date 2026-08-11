/**
 * V7 generation without V6.
 *
 * The existing path runs V7 as a second pass over a completed V6 vibe (`scheduleV7Generation` —
 * "start v7 after v6 persistence"), which was correct while V7 was a shadow being *compared* to V6:
 * you cannot score two engines against each other without running both, and reusing V6's assets keeps
 * the comparison from being confounded by different imagery.
 *
 * That scaffolding defeats V7's own thesis once V7 is the engine you actually serve, because every
 * page pays V6's full authoring cost before V7 starts. Nothing in V7 requires it: `resolveDesignSystem`
 * is a pure synchronous lookup, `createFallbackIntentPlan` is pure, and V7 owns its own Bench asset
 * surface. This module is the entry point that takes only a prompt.
 *
 * It is deliberately thin. All the governance lives where it already did — the rendered artistry gate
 * inside `runV7ShadowGeneration`, and `assessV7PublishEligibility` at the publication boundary — so a
 * standalone page is held to exactly the same bar as a V6-paired one.
 */
import { randomUUID } from "node:crypto";
import { v7ShadowConfig, type V7GenerationMode } from "../../config.js";
import { getArchetype } from "../archetypes/index.js";
import { selectArchetypes } from "../archetypes/select.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { JobCostMeter, type CostSnapshot } from "../generation/cost-meter.js";
import {
  authorIdentity,
  mergeAuthoredIdentity,
  type AuthoredIdentity,
} from "../generation/identity-author.js";
import type { DesignSystem } from "../design-system/types.js";
import { canonicalV7Json, loadV7Artifact, v7Sha256 } from "./artifacts.js";
import { assessV7PublishEligibility } from "./publishing.js";
import { runV7ShadowGeneration, type V7ShadowGenerationDeps } from "./shadow-generation.js";
import type { StyleIntent } from "./registers.js";

export interface StandaloneV7GenerationInput {
  prompt: string;
  /** Supply to regenerate into a known id; otherwise one is minted. */
  designId?: string;
  /** Skips archetype selection (and its LLM call) when the caller already knows the family. */
  archetypeId?: string;
  registerId?: string;
  /** Distinguishes repeated takes on the same prompt; feeds the palette/identity variant. */
  variantSeed?: number;
  boardId?: string;
  /** "seed" authors deterministically with no LLM call at all — the instant, zero-cost tier. */
  authorMode?: "agent" | "seed";
}

export type StandaloneV7GenerationResult =
  | { status: "disabled" }
  | { status: "skipped"; designId: string; reason: string }
  | { status: "failed"; designId: string; error: string; cost?: CostSnapshot }
  | {
      status: "rejected";
      designId: string;
      archetypeId: string;
      runId: string;
      /** Why the rendered gate refused. The design row is still written so the run is inspectable. */
      reason: string;
      published: false;
      cost: CostSnapshot;
    }
  | {
      status: "complete";
      designId: string;
      archetypeId: string;
      registerId: string;
      runId: string;
      published: boolean;
      /** Set when the artifact passed the gate but the publication boundary still refused it. */
      publishBlockers?: readonly string[];
      cost: CostSnapshot;
    };

export interface StandaloneV7Deps extends Pick<
  V7ShadowGenerationDeps,
  "authorMode" | "distinctivenessMode" | "maxToolCalls" | "maxArtistryRepairs" | "registerMode" | "seedMode"
  | "createCreativeAssetSurface" | "loadArtistryCapabilities" | "runAgent" | "visualJudge" | "evaluateVisual"
> {
  mode?: V7GenerationMode;
  meter?: JobCostMeter;
  /** Creative-director pass before the identity is locked. Null preserves the canonical archetype. */
  createIdentityTake?: (archetype: NonNullable<ReturnType<typeof getArchetype>>, prompt: string, meter: JobCostMeter) => Promise<AuthoredIdentity | null>;
  /** Injected so the orchestration is testable without a database or object store. */
  chooseArchetype?: (prompt: string, meter: JobCostMeter) => Promise<string | undefined>;
  runGeneration?: typeof runV7ShadowGeneration;
  /** One read of the persisted artifact: html for the design row, document+artistry for the
   *  publication boundary. Single injection point, and one fewer object-store round trip. */
  readArtifact?: (runId: string) => Promise<LoadedV7Artifact | undefined>;
  persistDesignHtml?: (designId: string, html: string) => Promise<string>;
  saveDesignRow?: (params: {
    id: string;
    prompt: string;
    filepath: string;
    archetypeId: string;
    ds: DesignSystem;
    objectKey: string;
    boardId?: string;
  }) => Promise<void>;
  publish?: (input: {
    designId: string;
    runId: string;
    artifactManifestKey: string;
    artifactManifestDigest: string;
    documentId: string;
    candidateId: string;
  }) => Promise<void>;
  manifestDigest?: (manifest: unknown) => string;
}

async function defaultChooseArchetype(prompt: string, meter: JobCostMeter): Promise<string | undefined> {
  const result = await selectArchetypes(prompt, 1, meter);
  return result.archetypes[0]?.id;
}

async function defaultCreateIdentityTake(
  archetype: NonNullable<ReturnType<typeof getArchetype>>,
  prompt: string,
  meter: JobCostMeter,
): Promise<AuthoredIdentity | null> {
  return authorIdentity(archetype, prompt, { meter });
}

/** Resolve and lock the authored take once. Everything downstream receives the committed system. */
export function resolveStandaloneDesignSystem(
  archetype: NonNullable<ReturnType<typeof getArchetype>>,
  prompt: string,
  designId: string,
  variantSeed: number | undefined,
  take: AuthoredIdentity | null,
): DesignSystem {
  const identity = take ? mergeAuthoredIdentity(archetype, take) : archetype;
  const designSystem = resolveDesignSystem(identity, {
    id: `ds_${designId}`,
    prompt,
    ...(variantSeed === undefined ? {} : { variantSeed }),
    ...(take?.layoutVariant === undefined ? {} : { layoutVariant: take.layoutVariant }),
    ...(take?.palette ? { palette: take.palette } : {}),
  });
  if (take?.displayFace) {
    const current = designSystem.tokens.typography.displayFamily;
    designSystem.tokens.typography.displayFamily = {
      ...current,
      family: [take.displayFace, ...current.family.slice(1)],
    };
  }
  if (take?.voice) designSystem.voice = take.voice;
  if (take?.antiPatterns) designSystem.antiPatterns = take.antiPatterns;
  return designSystem;
}

/**
 * Generates a page with V7 alone and, when it passes both gates, publishes it so `/design-file/:id`
 * serves it. Never throws for an expected outcome — a refusal is a status, because the caller is a
 * request handler that must report *why* rather than 500.
 */
export async function runStandaloneV7Generation(
  input: StandaloneV7GenerationInput,
  deps: StandaloneV7Deps = {},
): Promise<StandaloneV7GenerationResult> {
  const designId = input.designId ?? randomUUID();
  let config: ReturnType<typeof v7ShadowConfig>;
  try {
    config = v7ShadowConfig();
  } catch (error) {
    return { status: "failed", designId, error: error instanceof Error ? error.message : String(error) };
  }
  const mode = deps.mode ?? config.mode;
  // `off` is the operator kill switch for V7 as a whole; a V7-only generator must honour it rather
  // than quietly becoming the one path that ignores it.
  if (mode === "off") return { status: "disabled" };

  const meter = deps.meter ?? new JobCostMeter();
  try {
    const chosen = input.archetypeId
      ?? await (deps.chooseArchetype ?? defaultChooseArchetype)(input.prompt, meter);
    if (!chosen) return { status: "skipped", designId, reason: "archetype_selection_empty" };
    const archetype = getArchetype(chosen);
    if (!archetype) return { status: "skipped", designId, reason: `unknown_archetype:${chosen}` };

    // V7 now gets the same creative-director pass as V5 before the identity lock. It remains
    // fail-open inside authorIdentity: a disabled, unavailable, or invalid author returns null and
    // produces the byte-compatible canonical system.
    const authoredTake = await (deps.createIdentityTake ?? defaultCreateIdentityTake)(archetype, input.prompt, meter);
    const designSystem = resolveStandaloneDesignSystem(
      archetype,
      input.prompt,
      designId,
      input.variantSeed,
      authoredTake,
    );

    const styleIntent: StyleIntent = {
      archetypeId: archetype.id,
      ...(input.registerId ? { registerId: input.registerId } : {}),
    };
    const result = await (deps.runGeneration ?? runV7ShadowGeneration)({
      legacyDesignId: designId,
      prompt: input.prompt,
      designSystem,
      styleIntent,
    }, {
      mode,
      meter,
      ...(input.authorMode ?? deps.authorMode ? { authorMode: input.authorMode ?? deps.authorMode } : {}),
      ...(deps.distinctivenessMode ? { distinctivenessMode: deps.distinctivenessMode } : {}),
      ...(deps.registerMode ? { registerMode: deps.registerMode } : {}),
      ...(deps.maxToolCalls === undefined ? {} : { maxToolCalls: deps.maxToolCalls }),
      ...(deps.seedMode ? { seedMode: deps.seedMode } : {}),
      ...(deps.maxArtistryRepairs === undefined ? {} : { maxArtistryRepairs: deps.maxArtistryRepairs }),
      ...(deps.createCreativeAssetSurface ? { createCreativeAssetSurface: deps.createCreativeAssetSurface } : {}),
      ...(deps.loadArtistryCapabilities ? { loadArtistryCapabilities: deps.loadArtistryCapabilities } : {}),
      ...(deps.runAgent ? { runAgent: deps.runAgent } : {}),
      ...(deps.visualJudge ? { visualJudge: deps.visualJudge } : {}),
      ...(deps.evaluateVisual ? { evaluateVisual: deps.evaluateVisual } : {}),
    });

    if (result.status === "disabled") return { status: "disabled" };
    if (result.status === "skipped") return { status: "skipped", designId, reason: result.reason };
    if (result.status === "failed") {
      return { status: "failed", designId, error: result.error, ...(result.cost ? { cost: result.cost } : {}) };
    }

    const runId = result.artifact.manifest.runId;
    const artifact = await (deps.readArtifact ?? defaultReadArtifact)(runId);
    const html = artifact?.html;
    if (!html) {
      return { status: "failed", designId, error: `v7 artifact ${runId} produced no renderable html`, cost: result.cost };
    }

    // The design row is written for a rejected run too: a refusal you cannot open is a refusal you
    // cannot diagnose, and unlike the paired path there is no V6 row standing in for it.
    const objectKey = await (deps.persistDesignHtml ?? defaultPersistDesignHtml)(designId, html);
    await (deps.saveDesignRow ?? defaultSaveDesignRow)({
      id: designId,
      prompt: input.prompt,
      filepath: objectKey,
      archetypeId: archetype.id,
      ds: designSystem,
      objectKey,
      ...(input.boardId ? { boardId: input.boardId } : {}),
    });

    if (result.status === "rejected") {
      return { status: "rejected", designId, archetypeId: archetype.id, runId, reason: result.reason, published: false, cost: result.cost };
    }

    const registerId = artifact.document.style.registerId ?? styleIntent.registerId ?? "";
    const eligibility = assessV7PublishEligibility({
      archetypeId: artifact.document.identity.archetypeId,
      artistry: artifact.artistry,
      registerMode: deps.registerMode ?? config.registerMode,
    });
    if (!eligibility.eligible) {
      return { status: "complete", designId, archetypeId: archetype.id, registerId, runId, published: false, publishBlockers: eligibility.blockers, cost: result.cost };
    }
    await (deps.publish ?? defaultPublish)({
      designId,
      runId,
      artifactManifestKey: result.artifact.manifestKey,
      artifactManifestDigest: (deps.manifestDigest ?? defaultManifestDigest)(artifact.manifest),
      documentId: artifact.document.id,
      candidateId: eligibility.candidateId,
    });
    return { status: "complete", designId, archetypeId: archetype.id, registerId, runId, published: true, cost: result.cost };
  } catch (error) {
    return {
      status: "failed",
      designId,
      error: error instanceof Error ? error.message : String(error),
      cost: meter.snapshot(),
    };
  }
}

// Defaults are resolved lazily so importing this module does not require a database or object store —
// the unit tests inject every one of them.

/** The subset of a persisted artifact the standalone path needs. */
export interface LoadedV7Artifact {
  html: string;
  document: { id: string; identity: { archetypeId: string }; style: { registerId: string } };
  artistry: Parameters<typeof assessV7PublishEligibility>[0]["artistry"];
  manifest: unknown;
}

async function defaultReadArtifact(runId: string): Promise<LoadedV7Artifact | undefined> {
  const loaded = await loadV7Artifact(runId);
  // Integrity failure is indistinguishable from absence here on purpose: neither may be published.
  return loaded.ok ? loaded.artifact as unknown as LoadedV7Artifact : undefined;
}

async function defaultPersistDesignHtml(designId: string, html: string): Promise<string> {
  const { putDesignHtml } = await import("../persistence/design-blob.js");
  return putDesignHtml(designId, html);
}

async function defaultSaveDesignRow(params: {
  id: string; prompt: string; filepath: string; archetypeId: string; ds: DesignSystem; objectKey: string; boardId?: string;
}): Promise<void> {
  const { saveDesign } = await import("../../db/client.js");
  await saveDesign(params);
}

async function defaultPublish(input: {
  designId: string; runId: string; artifactManifestKey: string; artifactManifestDigest: string; documentId: string; candidateId: string;
}): Promise<void> {
  const [{ activateV7Publication }, { currentTenant, currentContext }] = await Promise.all([
    import("../../db/v7-publications.js"),
    import("../../tenancy/context.js"),
  ]);
  await activateV7Publication({
    tenantId: currentTenant(),
    legacyDesignId: input.designId,
    runId: input.runId,
    artifactManifestKey: input.artifactManifestKey,
    artifactManifestDigest: input.artifactManifestDigest,
    documentId: input.documentId,
    candidateId: input.candidateId,
    publishedBy: currentContext().userId,
  });
}

function defaultManifestDigest(manifest: unknown): string {
  // Same canonical-JSON digest the publish endpoint pins, so a publication written here verifies
  // byte-identically against the one `/design-file` re-checks on every read.
  return v7Sha256(canonicalV7Json(manifest));
}
