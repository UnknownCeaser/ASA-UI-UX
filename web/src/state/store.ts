/**
 * Global UI state — runs in flight, selection, toasts.
 *
 * React Query owns server caches (designs, boards). Zustand owns ephemeral
 * UI state and the in-memory map of streaming generation runs (because
 * those aren't a simple GET to cache).
 */

import { create } from "zustand";
import type { RefineTarget } from "@/components/canvas/targeting";
import type { ArchetypeScore, GenerationJob, Vibe } from "@/api/types";

export type RunStatus = "starting" | "selecting" | "composing" | "complete" | "error";

export interface Run extends GenerationJob {
  status: RunStatus;
  selections: ArchetypeScore[]; // populated after archetypes_selected
  vibes: Map<number, VibeState>; // vibeIndex → state
  errorMessage?: string;
  fallbackUsed?: boolean;
}

export type VibeState =
  | { kind: "queued"; selection: ArchetypeScore }
  | { kind: "composing"; selection: ArchetypeScore }
  /** `assetVersion` bumps when a late asset (the fan-out logo) swaps in — a cache-bust for the preview. */
  | { kind: "complete"; vibe: Vibe; assetVersion?: number }
  | { kind: "error"; selection?: ArchetypeScore; error: string };

export interface Toast {
  id: string;
  kind: "info" | "error" | "success";
  text: string;
}

interface UiSlice {
  promptOpen: boolean;
  setPromptOpen: (open: boolean) => void;
  /** Desktop rail collapse — persisted so the choice survives reloads. */
  railHidden: boolean;
  setRailHidden: (hidden: boolean) => void;
  inspectorOpen: boolean;
  setInspectorOpen: (open: boolean) => void;
  selectedDesignId: string | null;
  setSelectedDesignId: (id: string | null) => void;
  health: "unknown" | "ok" | "down";
  setHealth: (h: "unknown" | "ok" | "down") => void;
  /** OpenPencil embed config, learned from /health. pwaUrl is the URL we iframe into the workbench. */
  openpencil: { enabled: boolean; pwaUrl: string | null };
  setOpenpencil: (o: { enabled: boolean; pwaUrl: string | null }) => void;
  toasts: Toast[];
  pushToast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
  /** The element picked on the refinement canvas — the chat dock sends it with the next turn. */
  canvasTarget: RefineTarget | null;
  setCanvasTarget: (t: RefineTarget | null) => void;
}

interface RunsSlice {
  runs: Map<string, Run>;
  upsertRun: (run: Run) => void;
  patchRun: (jobId: string, patch: Partial<Run>) => void;
  setVibe: (jobId: string, vibeIndex: number, state: VibeState) => void;
  /** Drop a vibe from a run (e.g. after the user deletes its design). */
  removeVibe: (jobId: string, vibeIndex: number) => void;
  /** Bump a completed vibe's assetVersion so its preview re-fetches a late asset (the fan-out logo). */
  bumpVibeAsset: (jobId: string, vibeIndex: number) => void;
  removeRun: (jobId: string) => void;
}

export type Store = UiSlice & RunsSlice;

export const useStore = create<Store>((set) => ({
  // ─── UI slice ─────────────────────────────────────────────────────
  promptOpen: false,
  setPromptOpen: (open) => set({ promptOpen: open }),
  railHidden: typeof localStorage !== "undefined" && localStorage.getItem("asa-rail-hidden") === "1",
  setRailHidden: (hidden) => {
    localStorage.setItem("asa-rail-hidden", hidden ? "1" : "0");
    set({ railHidden: hidden });
  },
  inspectorOpen: false,
  setInspectorOpen: (open) => set({ inspectorOpen: open }),
  selectedDesignId: null,
  setSelectedDesignId: (id) => set({ selectedDesignId: id, inspectorOpen: id !== null }),
  health: "unknown",
  setHealth: (h) => set({ health: h }),
  openpencil: { enabled: false, pwaUrl: null },
  setOpenpencil: (o) => set({ openpencil: o }),
  canvasTarget: null,
  setCanvasTarget: (t) => set({ canvasTarget: t }),
  toasts: [],
  pushToast: (t) =>
    set((s) => ({
      toasts: [...s.toasts, { ...t, id: `${Date.now()}-${Math.random()}` }],
    })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  // ─── Runs slice ───────────────────────────────────────────────────
  runs: new Map(),
  upsertRun: (run) =>
    set((s) => {
      const next = new Map(s.runs);
      next.set(run.jobId, run);
      return { runs: next };
    }),
  patchRun: (jobId, patch) =>
    set((s) => {
      const existing = s.runs.get(jobId);
      if (!existing) return s;
      const next = new Map(s.runs);
      next.set(jobId, { ...existing, ...patch });
      return { runs: next };
    }),
  setVibe: (jobId, vibeIndex, state) =>
    set((s) => {
      const existing = s.runs.get(jobId);
      if (!existing) return s;
      const vibes = new Map(existing.vibes);
      vibes.set(vibeIndex, state);
      const next = new Map(s.runs);
      next.set(jobId, { ...existing, vibes });
      return { runs: next };
    }),
  removeVibe: (jobId, vibeIndex) =>
    set((s) => {
      const existing = s.runs.get(jobId);
      if (!existing) return s;
      const vibes = new Map(existing.vibes);
      vibes.delete(vibeIndex);
      const next = new Map(s.runs);
      next.set(jobId, { ...existing, vibes });
      return { runs: next };
    }),
  bumpVibeAsset: (jobId, vibeIndex) =>
    set((s) => {
      const existing = s.runs.get(jobId);
      const current = existing?.vibes.get(vibeIndex);
      // Only meaningful once the vibe is complete (that's when its preview iframe exists).
      if (!existing || current?.kind !== "complete") return s;
      const vibes = new Map(existing.vibes);
      vibes.set(vibeIndex, { ...current, assetVersion: (current.assetVersion ?? 0) + 1 });
      const next = new Map(s.runs);
      next.set(jobId, { ...existing, vibes });
      return { runs: next };
    }),
  removeRun: (jobId) =>
    set((s) => {
      const next = new Map(s.runs);
      next.delete(jobId);
      return { runs: next };
    }),
}));

// ─── Selectors ────────────────────────────────────────────────────
export function selectRun(jobId: string) {
  return (s: Store) => s.runs.get(jobId);
}

// Subscribe to the raw Map; callers derive sorted lists with useMemo so we
// don't return a fresh array on every render (would loop useSyncExternalStore).
export const selectRunsMap = (s: Store) => s.runs;

export function sortRuns(runs: Map<string, Run>): Run[] {
  return Array.from(runs.values()).sort((a, b) => b.createdAt - a.createdAt);
}
