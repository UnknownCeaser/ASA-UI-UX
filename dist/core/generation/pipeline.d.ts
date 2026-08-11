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
import type { Archetype, ArchetypeScore } from "../archetypes/types.js";
import type { DesignSystem } from "../design-system/types.js";
import { JobCostMeter } from "./cost-meter.js";
import type { PersistedVibeAsset } from "../../db/client.js";
import type { AsaSSEEvent, GenerationJob } from "../../types.js";
import type { PageStyleCommitment } from "../v7/contracts.js";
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
    generateLogo(ds: DesignSystem): Promise<{
        source: string;
    }>;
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
/** One LLM call → up to `want` distinct archetype directions (capped at the taxonomy size). */
export declare function selectBatchDirections(prompt: string, want: number, meter?: JobCostMeter): Promise<BatchDirections>;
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
/** Deterministically assign a vibe's mode by its flat index so index 0 (the "hero") is always the agent
 *  and templates fall on a fixed stride (ratio 0.25 → every 4th: indices 3, 7, …). Exported for tests. */
export declare function modeForIndex(vibeIndex: number, ratio: number): "agent" | "template";
/** Every run explores a FRESH take on each direction: `variety` (hashed from the job id, or the job's
 *  pinned varietySeed for reproducible runs) offsets the divergence seed, so perturbTokens fires from
 *  the very first pass and the palette-family member rotates per run instead of being pinned to the
 *  prompt hash ("the same archetype always produces the same design" fix). Deepening passes still
 *  advance the seed (+1 per pass over the directions) so a repeated direction never repeats a take.
 *
 *  Reproducibility moves DOWNSTREAM of conception: a produced vibe persists its resolved DesignSystem
 *  as a `.ds.json` sidecar and click-in commits from that record, so committed identities stay exact
 *  however much entropy generation had. Pin `job.varietySeed` to reproduce a whole run. */
export declare function planItem(dirs: BatchDirections, vibeIndex: number, prompt: string, variety: number, uiIntent?: boolean): VibePlanItem;
/** Compose a set of planned vibes through the concurrency pool. Never throws — per-vibe failures
 *  surface as `vibe_error`. Returns the number of vibes that completed successfully. */
export declare function composeVibes(job: GenerationJob, items: VibePlanItem[], emit: SseEmitter, onVibeComplete: (result: VibeResult) => Promise<void>, logoJob?: LogoJob, costMeter?: JobCostMeter): Promise<number>;
/**
 * Selects directions for the prompt, then composes `variantCount` vibes across them (deepening
 * with divergence seeds once the directions are exhausted). Never throws. Returns the completed
 * count AND the selected directions, so the server can stash them to APPEND more vibes later.
 */
export declare function runGenerationBatch(job: GenerationJob, emit: SseEmitter, onVibeComplete: (result: VibeResult) => Promise<void>, opts?: {
    logo?: LogoFanoutDeps;
    /** Called once, the instant directions are selected — so the server can persist them mid-flight
     *  (an append then survives a restart that lands DURING generation, not only after it completes). */
    onDirections?: (directions: BatchDirections) => void;
}): Promise<{
    completedCount: number;
    directions: BatchDirections;
}>;
/**
 * Append `count` more vibes to an existing feed, reusing the job's already-selected directions and
 * continuing the (direction, seed) sequence from `startIndex`. Emits vibe_start/complete (NO
 * job_start/job_complete — the feed stays open). Returns the completed count.
 */
export declare function appendVibes(job: GenerationJob, directions: BatchDirections, startIndex: number, count: number, emit: SseEmitter, onVibeComplete: (result: VibeResult) => Promise<void>): Promise<number>;
export {};
//# sourceMappingURL=pipeline.d.ts.map