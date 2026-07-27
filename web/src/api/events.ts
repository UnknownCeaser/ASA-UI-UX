/**
 * SSE event union — discriminated by `type`.
 *
 * Ported verbatim from the panel.ts switch on event.type so the wire
 * protocol stays single-sourced. Two streams reuse the same backend
 * /stream/:jobId endpoint:
 *   - generation events (job_*, vibe_*)
 *   - refinement events (refinement_*) — emitted after POST /refine/:id
 *
 * If the backend ever splits these, just split this union accordingly.
 */

import type { ArchetypeScore } from "./types";

// ─── Generation events ───────────────────────────────────────────────────────

export type GenerationEvent =
  | { type: "job_start"; variantCount: number }
  | {
      type: "archetypes_selected";
      selections: ArchetypeScore[];
      fallbackUsed?: boolean;
    }
  | { type: "vibe_start"; vibeIndex: number; archetypeId: string; archetypeName: string }
  | {
      type: "vibe_complete";
      vibeIndex: number;
      vibeId: string;
      archetypeId: string;
      archetypeName: string;
      filepath?: string;
      fitReasoning?: string;
      resolvedV7Style?: import("./generate").StyleIntent & { registerId: string; axes: import("./generate").StyleAxes };
    }
  | { type: "vibe_error"; vibeIndex: number; error: string }
  // A late-arriving asset (the fan-out logo) landed for an already-completed vibe — cache-bust its
  // preview to re-fetch. The URL is stable; the server overwrote the file in place.
  | { type: "vibe_asset_update"; vibeIndex: number; slot: "logo"; url: string }
  | { type: "job_complete" }
  | { type: "job_error"; error: string };

// ─── Refinement events ───────────────────────────────────────────────────────

export type RefinementEvent =
  | { type: "refinement_start" }
  | { type: "refinement_tool"; toolCallId: string; label: string }
  | {
      type: "refinement_tool_result";
      toolCallId: string;
      summary: string;
      isError?: boolean;
    }
  | { type: "refinement_complete"; summary?: string; htmlUpdated?: boolean }
  | { type: "refinement_error"; error: string };

export type AnyEvent = GenerationEvent | RefinementEvent;
