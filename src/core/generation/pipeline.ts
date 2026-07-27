/**
 * v5 Generation Pipeline — archetype selection → concurrency-bounded vibe composition.
 *
 * Flow:
 *   1. selectBatchDirections(prompt, n) — one LLM call scores the archetypes and
 *      returns the top-N DIRECTIONS (distinct archetypes) with fit reasoning.
 *   2. Each requested variant is mapped onto a (direction, seed) pair: the first
 *      pass over the directions is the canonical take (seed 0, one per archetype);
 *      every further pass DEEPENS a direction with a divergence seed (1, 2, …),
 *      producing distinct-but-coherent variants of the same archetype. This is what
 *      decouples variant count from archetype count — the 17-archetype taxonomy
 *      becomes an effectively unbounded, structured feed.
 *   3. composeVibe runs through a concurrency pool (not all-at-once), so large/append
 *      batches stream in progressively without melting the machine. Optional critique
 *      pass per completed vibe.
 */

import { writeFile } from "node:fs/promises";
import { registerBuiltInApiProviders } from "@earendil-works/pi-ai/compat";
import type { Archetype, ArchetypeScore, Vibe } from "../archetypes/types.js";
import type { DesignSystem } from "../design-system/types.js";
import { getArchetype, ARCHETYPES } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { paletteHexes, placeholderLogoSvg, recolorLogoIr, type PaletteHexes } from "../bench/logo-fanout.js";
import { createIllustrationPool } from "../bench/illustration-pool.js";
import { createInProcessBenchClient } from "../bench/inprocess.js";
import { selectArchetypes } from "../archetypes/select.js";
import { composeVibe, composeTemplateVibe, composeUiTemplateVibe } from "./vibe-composer.js";
import { detectUiIntent, uiTemplateRatio } from "./ui-mode.js";
import { JobCostMeter } from "./cost-meter.js";
import { logLayoutFingerprint } from "./layout-fingerprint.js";
import { createFalJobBudget } from "../agent-toolkit/bench-tools.js";
import type { PersistedVibeAsset } from "../../db/client.js";
import { resolveAssetDirection } from "./asset-direction.js";
import { critiqueLoop } from "./critique-pass.js";
import { finalizeDesignHtml } from "./css-compat.js";
import { getModelConfigSummary } from "./model-config.js";
import type { AsaSSEEvent, GenerationJob } from "../../types.js";
import type { PageStyleCommitment } from "../v7/contracts.js";

// Register all pi-ai providers once at startup
registerBuiltInApiProviders();
console.log(`[asa] ${getModelConfigSummary()}`);

// ─── Public types ─────────────────────────────────────────────────────────────

export type SseEmitter = (event: AsaSSEEvent) => void;

/**
 * Per-vibe result handed back to the server's persistence callback.
 * Shape is compatible with v3's VariantResult accessors (designId, filepath)
 * so `/generate` and `/fork` keep working while the server route is migrated.
 */
export interface VibeResult {
  designId: string;
  filepath: string;
  html: string;
  vibeIndex: number;
  archetype: Archetype;
  /** The vibe's resolved design system (incl. its divergence seed) — persisted as a sidecar so the
   *  feed Style-Dropper can re-skin a vibe and the workbench can read its identity. */
  designSystem?: DesignSystem;
  /** Phase 1/2 — reprojectable bench-asset specs this vibe used (e.g. Picasso illustrations), for
   *  persistence to designs.assets. The server's onVibeComplete forwards these to saveDesign. */
  assets?: PersistedVibeAsset[];
  fitReasoning?: string;
  resolvedV7Style?: PageStyleCommitment;
}

/** The selected directions for a job — reused verbatim when appending more vibes to the feed. */
export interface BatchDirections {
  selections: ArchetypeScore[];
  archetypes: Archetype[];
  fallbackUsed: boolean;
}

/**
 * Fan-out logo dependencies (Phase 3). When provided, the job generates ONE Sanji mark and each
 * variant recolors it to its palette. Injected by the server (bench client + sidecar host) so the
 * pipeline stays free of I/O. Omit to skip logos (the cheap fan-out).
 */
export interface LogoFanoutDeps {
  /** Generate the base Sanji mark once (LLM); only `source` (the IR) is used downstream. */
  generateLogo(ds: DesignSystem): Promise<{ source: string }>;
  /** Deterministically recompile a recolored IR to SVG (no key). */
  recolorFromIr(ir: string): Promise<string>;
  /** Persist a per-variant logo SVG at the id's stable URL (overwrites any placeholder). */
  hostLogo(id: string, svg: string): Promise<string>;
  /** The deterministic served URL an id WILL live at — known before the SVG exists, so a variant can
   *  embed it at loop-start while the base mark is still generating. MUST match hostLogo's output. */
  logoUrl(id: string): string;
}

/**
 * A started, background logo generation. `urlFor` yields a variant's stable URL synchronously (the
 * agent embeds it at loop-start). Once a vibe's agent loop finishes:
 *   • if the base mark is already generated (`isReady`, the common case — the loop outlasts it),
 *     `finalize` recolors + writes the real mark BEFORE the vibe is exposed;
 *   • if not (a fast vibe), `writePlaceholder` writes a neutral mark so the vibe ships immediately and
 *     a later `finalize` + vibe_asset_update swaps the real one in — the vibe never waits on the logo.
 * Generation overlaps the agent loops instead of blocking ahead of them (the old ~180s serial stall).
 */
interface LogoJob {
  urlFor(id: string): string;
  /** Has the base-mark generation settled (resolved or failed)? Lets the caller avoid ever blocking. */
  isReady(): boolean;
  /** Write a neutral placeholder mark to the stable URL now (so a not-yet-generated logo isn't a 404). */
  writePlaceholder(id: string, variantDs: DesignSystem): Promise<void>;
  /** Recolor the (awaited) base mark to the variant palette and write it to the stable URL. */
  finalize(id: string, variantDs: DesignSystem): Promise<void>;
}

/** Kick the job's ONE Sanji generation off in the BACKGROUND and return a handle. The generation
 *  resolves to null on failure so `finalize` falls back to a placeholder mark (never a broken image). */
function startLogoJob(deps: LogoFanoutDeps, baseDs: DesignSystem): LogoJob {
  let settled = false;
  const baseP: Promise<{ ir: string; basePalette: PaletteHexes } | null> = deps
    .generateLogo(baseDs)
    .then((r) => {
      settled = true;
      return { ir: r.source, basePalette: paletteHexes(baseDs) };
    })
    .catch((err) => {
      settled = true;
      console.error("[asa] fan-out logo generation failed; variants use a placeholder mark:", err);
      return null;
    });
  const placeholder = (variantDs: DesignSystem) =>
    placeholderLogoSvg(variantDs.meta.prompt ?? variantDs.meta.name, paletteHexes(variantDs));
  return {
    urlFor: (id) => deps.logoUrl(id),
    isReady: () => settled,
    writePlaceholder: (id, variantDs) => deps.hostLogo(id, placeholder(variantDs)).then(() => undefined),
    finalize: async (id, variantDs) => {
      const base = await baseP;
      const target = paletteHexes(variantDs);
      let svg: string;
      try {
        svg = base ? await deps.recolorFromIr(recolorLogoIr(base.ir, base.basePalette, target)) : placeholder(variantDs);
      } catch (err) {
        console.error("[asa] fan-out logo recolor failed; using placeholder:", err);
        svg = placeholder(variantDs);
      }
      await deps.hostLogo(id, svg);
    },
  };
}

/** Hard ceiling on a single request's vibe count (the feed grows past this via append). */
const BATCH_MAX = Math.max(1, Number(process.env["ASA_BATCH_MAX"] ?? 24));
/** How many vibes compose at once. Each vibe is a heavy agent loop + bench renders, so bound it. */
const GEN_CONCURRENCY = Math.max(1, Number(process.env["ASA_GEN_CONCURRENCY"] ?? 4));
/** Per-vibe deadline (ms). A stuck agent loop can otherwise pin a concurrency lane forever; on timeout
 *  the vibe is abandoned and surfaces as a vibe_error. 0 disables. Default 5 min. A non-numeric env value
 *  falls back to the default rather than becoming NaN (which would arm setTimeout(reject, NaN) → instant
 *  timeout on EVERY vibe). */
const VIBE_TIMEOUT_RAW = Number(process.env["ASA_VIBE_TIMEOUT_MS"] ?? 300_000);
const VIBE_TIMEOUT_MS = Number.isFinite(VIBE_TIMEOUT_RAW) ? Math.max(0, VIBE_TIMEOUT_RAW) : 300_000;

/** Reject if `promise` doesn't settle within `ms`. Note: the underlying agent loop can't be truly
 *  cancelled (no AbortSignal through composeVibe yet), so a timed-out vibe keeps running in the
 *  background until it finishes — this just stops the pool from WAITING on it. */
function withVibeTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  if (!(ms > 0)) return promise; // covers 0, negative, and NaN — never arm a NaN-delay timer
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} exceeded ${ms}ms deadline`)), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer)) as Promise<T>;
}

// ─── Direction selection ────────────────────────────────────────────────────────

/** One LLM call → up to `want` distinct archetype directions (capped at the taxonomy size). */
export async function selectBatchDirections(prompt: string, want: number, meter?: JobCostMeter): Promise<BatchDirections> {
  const directionCount = Math.max(1, Math.min(want, ARCHETYPES.length));
  const result = await selectArchetypes(prompt, directionCount, meter);
  return { selections: result.selections, archetypes: result.archetypes, fallbackUsed: result.fallbackUsed };
}

// ─── Vibe planning: flat index → (direction, divergence seed) ───────────────────

export interface VibePlanItem {
  archetype: Archetype;
  variantSeed: number;
  /** Which member of the archetype mood's palette family this vibe uses (see resolveDesignSystem). */
  paletteVariant: number;
  /** How this vibe is produced: the full composition agent, or a deterministic layout template. */
  mode: "agent" | "template";
  /** Template flavour: a marketing-page skeleton or a UI shell×region render (ui-intent prompts). */
  templateKind?: "page" | "ui";
  vibeIndex: number;
  fitReasoning?: string;
}

/**
 * Share of the fan-out produced by deterministic TEMPLATES (0..1). Templates are ~$0 (or one cheap copy
 * call) vs. the multi-turn composition agent — the fan-out's cost dial (see docs/AGENT_ARCHITECTURE.md).
 * Default 0 (OFF): opt in with ASA_TEMPLATE_RATIO once the copy pass is tuned, so production never ships
 * generic template copy unasked. Read per-call so tests/ops can flip it without a restart.
 */
function templateRatio(): number {
  const r = Number(process.env["ASA_TEMPLATE_RATIO"] ?? 0);
  return Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : 0;
}

/** Deterministically assign a vibe's mode by its flat index so index 0 (the "hero") is always the agent
 *  and templates fall on a fixed stride (ratio 0.25 → every 4th: indices 3, 7, …). Exported for tests. */
export function modeForIndex(vibeIndex: number, ratio: number): "agent" | "template" {
  if (ratio <= 0) return "agent";
  const step = Math.max(1, Math.round(1 / ratio));
  return (vibeIndex + 1) % step === 0 ? "template" : "agent";
}

/** Small deterministic string hash (djb2) → an unsigned 32-bit seed. Picks a mood's palette-FAMILY
 *  member from the prompt so two different prompts landing on the same archetype get different-but-on-
 *  mood colour stories (the "every Cyberpunk-HUD looks identical" fix), while a re-run of the SAME
 *  prompt stays reproducible (same hash → same palette). */
function hashSeed(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

/** Every run explores a FRESH take on each direction: `variety` (hashed from the job id, or the job's
 *  pinned varietySeed for reproducible runs) offsets the divergence seed, so perturbTokens fires from
 *  the very first pass and the palette-family member rotates per run instead of being pinned to the
 *  prompt hash ("the same archetype always produces the same design" fix). Deepening passes still
 *  advance the seed (+1 per pass over the directions) so a repeated direction never repeats a take.
 *
 *  Reproducibility moves DOWNSTREAM of conception: a produced vibe persists its resolved DesignSystem
 *  as a `.ds.json` sidecar and click-in commits from that record, so committed identities stay exact
 *  however much entropy generation had. Pin `job.varietySeed` to reproduce a whole run. */
export function planItem(
  dirs: BatchDirections,
  vibeIndex: number,
  prompt: string,
  variety: number,
  uiIntent = false,
): VibePlanItem {
  const n = dirs.archetypes.length;
  const dirIndex = vibeIndex % n;
  const variantSeed = variety + Math.floor(vibeIndex / n);
  const archetype = dirs.archetypes[dirIndex]!;
  const paletteVariant = hashSeed(`${prompt}::${archetype.id}`) + variantSeed;
  let mode = modeForIndex(vibeIndex, templateRatio());
  let templateKind: "page" | "ui" | undefined = mode === "template" ? "page" : undefined;
  // UI-intent prompts dedicate their own stride to deterministic shell×region renders — the hero
  // index stays the agent; the ui-templates land on modeForIndex's fixed positions.
  if (uiIntent && modeForIndex(vibeIndex, uiTemplateRatio()) === "template") {
    mode = "template";
    templateKind = "ui";
  }
  const fitReasoning = dirs.selections[dirIndex]?.reasoning;
  return {
    archetype,
    variantSeed,
    paletteVariant,
    mode,
    ...(templateKind ? { templateKind } : {}),
    vibeIndex,
    ...(fitReasoning ? { fitReasoning } : {}),
  };
}

/** The job's UI intent — prompt-first, with the classifier's product type as an assist. */
function uiIntentOf(job: GenerationJob): boolean {
  return detectUiIntent(job.prompt, job.productContext?.productRow?.["Product Type"]);
}

/** The run's divergence offset: the job's explicit pin when set, else a hash of the job id (stable
 *  across appends to the same feed, different across runs). Clamped ≥ 1 so the canonical seed-0
 *  identity is reachable only by explicit pin — the default path always diverges. */
function varietyOf(job: GenerationJob): number {
  return job.varietySeed ?? Math.max(1, hashSeed(job.jobId));
}

async function runPool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      await worker(items[i]!);
    }
  });
  await Promise.all(lanes);
}

/** Compose a set of planned vibes through the concurrency pool. Never throws — per-vibe failures
 *  surface as `vibe_error`. Returns the number of vibes that completed successfully. */
export async function composeVibes(
  job: GenerationJob,
  items: VibePlanItem[],
  emit: SseEmitter,
  onVibeComplete: (result: VibeResult) => Promise<void>,
  logoJob?: LogoJob,
  costMeter?: JobCostMeter,
): Promise<number> {
  const { jobId, prompt, productContext, seedPalette } = job;
  let completed = 0;
  // ONE fal spend budget shared across this batch's variants — so a parallel fan-out caps paid Wan
  // videos / rig decomposes per job instead of paying them per variant (an append wave gets a fresh one).
  const jobBudget = createFalJobBudget();

  // ONE illustration pool shared across this wave's variants (generate-once, reproject-many). The base
  // illustrations are generated + palette-anchored from the wave's canonical identity (its first item's
  // archetype, seed 0 — the same base the logo job uses); each variant reprojects to its own palette
  // deterministically. So a wave pays O(pool) svg-agent generates, not one per variant × asset. Failure
  // to build (no items) → no pool → composeVibe falls back to per-vibe pools (today's behaviour).
  const first = items[0];
  const illustrationPool = first
    ? createIllustrationPool({
        benchClient: createInProcessBenchClient(),
        baseDs: resolveDesignSystem(first.archetype, {
          prompt,
          variantSeed: 0,
          ...(seedPalette ? { palette: seedPalette } : {}),
        }),
      })
    : undefined;

  // Persist + emit one completed vibe. Shared by the agent and template paths so both surface identically
  // (the agent path additionally does logo swaps + critique after this).
  const finishVibe = async (vibe: Vibe, vibeIndex: number, archetype: Archetype): Promise<void> => {
    const vibeResult: VibeResult = {
      designId: vibe.id,
      filepath: vibe.filepath,
      html: vibe.html,
      vibeIndex,
      archetype,
      ...(vibe.designSystem ? { designSystem: vibe.designSystem } : {}),
      ...(vibe.assets && vibe.assets.length > 0 ? { assets: vibe.assets } : {}),
      ...(vibe.fitReasoning ? { fitReasoning: vibe.fitReasoning } : {}),
    };
    await onVibeComplete(vibeResult);
    emit({
      type: "vibe_complete",
      jobId,
      vibeIndex,
      vibeId: vibe.id,
      archetypeId: archetype.id,
      archetypeName: archetype.name,
      filepath: vibe.filepath,
      primitiveBundle: vibe.primitiveBundle,
      ...(vibe.fitReasoning ? { fitReasoning: vibe.fitReasoning } : {}),
      ...(vibeResult.resolvedV7Style ? { resolvedV7Style: vibeResult.resolvedV7Style } : {}),
    });
    completed++;
  };

  await runPool(items, GEN_CONCURRENCY, async ({ archetype, variantSeed, paletteVariant, mode, templateKind, vibeIndex, fitReasoning }) => {
    emit({ type: "vibe_start", jobId, vibeIndex, archetypeId: archetype.id, archetypeName: archetype.name });

    try {
      // Template mode — the deterministic cheap path: no agent, no logo job, no bench. It resolves the
      // SAME identity (palette family + seed) so it reads as a sibling of the agent vibes, then renders
      // either a marketing-page skeleton or (ui-intent prompts) a UI shell×region surface.
      if (mode === "template") {
        const templateOpts = {
          ...(variantSeed ? { variantSeed } : {}),
          paletteVariant,
          layoutVariant: vibeIndex,
          ...(seedPalette ? { seedPalette } : {}),
          templateVariant: vibeIndex,
          ...(fitReasoning ? { fitReasoning } : {}),
          ...(costMeter ? { costMeter } : {}),
        };
        const vibe =
          templateKind === "ui"
            ? await composeUiTemplateVibe(archetype, prompt, templateOpts)
            : await composeTemplateVibe(archetype, prompt, templateOpts);
        await finishVibe(vibe, vibeIndex, archetype);
        return;
      }

      // Per-variant bespoke logo (latency decouple): the base Sanji mark is still generating in the
      // BACKGROUND, so embed this variant's STABLE url now (known before the SVG exists) and let the
      // agent place it. This variant's design system is resolved with the SAME inputs composeVibe uses,
      // so the logo recolors to exactly the page's palette.
      let brandLogoUrl: string | undefined;
      let logoVariantDs: DesignSystem | undefined;
      if (logoJob) {
        logoVariantDs = resolveDesignSystem(archetype, {
          prompt,
          ...(variantSeed ? { variantSeed } : {}),
          paletteVariant,
          ...(seedPalette ? { palette: seedPalette } : {}),
        });
        brandLogoUrl = logoJob.urlFor(`${jobId}-${vibeIndex}`);
      }

      // Wave 4: one coherent premium treatment per archetype — turns ON the Lens page-effects, the
      // award-craft pack, and the freeze-warp that were plumbed but never fired. Derived from the same
      // identity, so the whole page reads as one direction (a11y guards live in the effects themselves).
      const direction = resolveAssetDirection(archetype);

      const vibe: Vibe = await withVibeTimeout(
        composeVibe(archetype, prompt, productContext, {
          jobBudget,
          ...(illustrationPool ? { illustrationPool } : {}),
          ...(costMeter ? { costMeter } : {}),
          ...(fitReasoning ? { fitReasoning } : {}),
          ...(variantSeed ? { variantSeed } : {}),
          paletteVariant,
          layoutVariant: vibeIndex,
          ...(seedPalette ? { seedPalette } : {}),
          ...(brandLogoUrl ? { brandLogoUrl } : {}),
          ...(direction.filterPresets.length > 0 ? { filterPresets: direction.filterPresets } : {}),
          ...(direction.craftFeatures.length > 0 ? { craftFeatures: direction.craftFeatures } : {}),
          ...(direction.warpIn ? { warpIn: true } : {}),
          ...(direction.screenFx ? { screenFx: direction.screenFx } : {}),
        }),
        VIBE_TIMEOUT_MS,
        `vibe ${vibeIndex} (${archetype.id})`,
      );

      // Measure the layout the agent just invented (telemetry): grep [asa-layout] fp= across jobs to
      // see which structures recur → which to hand-author (and later auto-harvest) as templates.
      logLayoutFingerprint(vibe.html, archetype.id);

      // The base mark has been generating concurrently with this agent loop. If it's ready (common —
      // the loop outlasts the ~180s generation), recolor + write the real mark now so vibe_complete
      // ships it. If not (a fast vibe), write a placeholder and defer the real mark to a swap AFTER
      // vibe_complete — so the vibe NEVER waits on the logo. Either way the stable URL has a valid SVG
      // before the vibe is exposed (no 404). Non-fatal.
      const logoId = `${jobId}-${vibeIndex}`;
      let deferLogoSwap = false;
      // Recolor the mark to the vibe's ACTUAL identity: composeVibe may have applied an authored
      // palette / face on top of the pre-resolved variant, so prefer the design system the page
      // actually shipped with (logoVariantDs is the fallback for vibes that didn't carry one).
      const logoDs = vibe.designSystem ?? logoVariantDs;
      if (logoJob && logoDs) {
        try {
          if (logoJob.isReady()) {
            await logoJob.finalize(logoId, logoDs);
          } else {
            await logoJob.writePlaceholder(logoId, logoDs);
            deferLogoSwap = true;
          }
        } catch (err) {
          console.error(`[asa] logo write failed (vibe ${vibeIndex}):`, err);
        }
      }

      await finishVibe(vibe, vibeIndex, archetype);

      // Fast vibe: the mark wasn't ready, so it shipped with a placeholder. Swap the real mark in when
      // it lands — DETACHED so it doesn't hold the concurrency lane (the vibe is already shown). The
      // stable URL is overwritten in place; vibe_asset_update just tells the client to re-fetch it.
      if (deferLogoSwap && logoJob && logoDs) {
        const ds = logoDs;
        void logoJob
          .finalize(logoId, ds)
          .then(() => emit({ type: "vibe_asset_update", jobId, vibeIndex, slot: "logo", url: logoJob.urlFor(logoId) }))
          .catch((err) => console.error(`[asa] deferred logo swap failed (vibe ${vibeIndex}):`, err));
      }

      // Optional critique pass — runs after vibe_complete so the card shows up
      // immediately and the score arrives as a follow-up event.
      if (job.enableCritique) {
        emit({ type: "critique_start", jobId, variantIndex: vibeIndex });
        try {
          // V6 — the critique LOOP: audit → revise → re-audit until the score clears the bar or the cap.
          // The vibe's design system feeds the deterministic coherence critic; fail-open on weak auditors.
          const loop = await critiqueLoop(vibe.html, {
            ...(vibe.designSystem ? { ds: vibe.designSystem } : {}),
            ...(job.critiqueThreshold !== undefined ? { threshold: job.critiqueThreshold } : {}),
            ...(job.critiqueMaxIterations !== undefined ? { maxIterations: job.critiqueMaxIterations } : {}),
          });
          if (loop.improved) {
            // Re-apply the Safari-compat fallbacks — the reviser rewrote the HTML and may add fresh color-mix().
            await writeFile(vibe.filepath, finalizeDesignHtml(loop.html, vibe.designSystem), "utf8");
          }
          emit({
            type: "critique_complete",
            jobId,
            variantIndex: vibeIndex,
            score: loop.score,
            issues: loop.issues,
            improved: loop.improved,
            iterations: loop.iterations,
          });
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          emit({ type: "critique_error", jobId, variantIndex: vibeIndex, error });
        }
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      emit({ type: "vibe_error", jobId, vibeIndex, archetypeId: archetype.id, error });
    }
  });

  return completed;
}

// ─── Pipeline ─────────────────────────────────────────────────────────────────

/**
 * Selects directions for the prompt, then composes `variantCount` vibes across them (deepening
 * with divergence seeds once the directions are exhausted). Never throws. Returns the completed
 * count AND the selected directions, so the server can stash them to APPEND more vibes later.
 */
export async function runGenerationBatch(
  job: GenerationJob,
  emit: SseEmitter,
  onVibeComplete: (result: VibeResult) => Promise<void>,
  opts: {
    logo?: LogoFanoutDeps;
    /** Called once, the instant directions are selected — so the server can persist them mid-flight
     *  (an append then survives a restart that lands DURING generation, not only after it completes). */
    onDirections?: (directions: BatchDirections) => void;
  } = {},
): Promise<{ completedCount: number; directions: BatchDirections }> {
  const { jobId, prompt, variantCount } = job;
  const count = Math.max(1, Math.min(variantCount, BATCH_MAX));
  const empty: BatchDirections = { selections: [], archetypes: [], fallbackUsed: false };

  emit({ type: "job_start", jobId, variantCount: count });

  // One cost meter per job — sums selection + every composition agent into a single $/generation line
  // at job_complete (the calibration dial for the $20/mo break-even).
  const costMeter = new JobCostMeter();

  let dirs: BatchDirections;
  try {
    const pinned = job.styleIntent?.archetypeId ? getArchetype(job.styleIntent.archetypeId) : undefined;
    dirs = pinned
      ? { archetypes: [pinned], selections: [{ archetypeId: pinned.id, score: 10, reasoning: "Explicit V7 archetype-family preference." }], fallbackUsed: false }
      : await selectBatchDirections(prompt, count, costMeter);
  } catch (err) {
    // selectArchetypes has its own fallback, so reaching here is catastrophic (env misconfig, etc.).
    const error = err instanceof Error ? err.message : String(err);
    emit({ type: "job_error", jobId, error });
    return { completedCount: 0, directions: empty };
  }

  // Persist directions the instant they're known (before the long fan-out) so /append can rehydrate
  // this job after a restart that lands mid-generation.
  opts.onDirections?.(dirs);

  emit({
    type: "archetypes_selected",
    jobId,
    fallbackUsed: dirs.fallbackUsed,
    selections: dirs.selections.map((s) => {
      const a = getArchetype(s.archetypeId);
      return {
        archetypeId: s.archetypeId,
        archetypeName: a?.name ?? s.archetypeId,
        score: s.score,
        reasoning: s.reasoning,
      };
    }),
  });

  // Phase 3 + latency decouple — kick the job's ONE bespoke Sanji mark off in the BACKGROUND (from the
  // top direction's identity) and start the fan-out immediately. Each variant embeds its stable logo
  // URL at loop-start and recolors the mark deterministically once it lands (composeVibes). One LLM
  // call per job; failure is non-fatal (variants get a placeholder). This overlaps the ~180s
  // generation with the agent loops instead of serializing it ahead of them.
  let logoJob: LogoJob | undefined;
  if (opts.logo && dirs.archetypes.length > 0) {
    const baseDs = resolveDesignSystem(dirs.archetypes[0]!, {
      prompt,
      variantSeed: 0,
      ...(job.seedPalette ? { palette: job.seedPalette } : {}),
    });
    logoJob = startLogoJob(opts.logo, baseDs);
  }

  const items = Array.from({ length: count }, (_, i) => planItem(dirs, i, prompt, varietyOf(job), uiIntentOf(job)));
  const completedCount = await composeVibes(job, items, emit, onVibeComplete, logoJob, costMeter);

  costMeter.logJob(jobId, completedCount);
  emit({ type: "job_complete", jobId, completedCount });
  return { completedCount, directions: dirs };
}

/**
 * Append `count` more vibes to an existing feed, reusing the job's already-selected directions and
 * continuing the (direction, seed) sequence from `startIndex`. Emits vibe_start/complete (NO
 * job_start/job_complete — the feed stays open). Returns the completed count.
 */
export async function appendVibes(
  job: GenerationJob,
  directions: BatchDirections,
  startIndex: number,
  count: number,
  emit: SseEmitter,
  onVibeComplete: (result: VibeResult) => Promise<void>,
): Promise<number> {
  if (directions.archetypes.length === 0 || count <= 0) return 0;
  const items = Array.from({ length: count }, (_, k) => planItem(directions, startIndex + k, job.prompt, varietyOf(job), uiIntentOf(job)));
  const costMeter = new JobCostMeter();
  const completed = await composeVibes(job, items, emit, onVibeComplete, undefined, costMeter);
  costMeter.logJob(job.jobId, completed, "append");
  return completed;
}
