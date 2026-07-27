import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { selectRun, useStore, type Run } from "@/state/store";
import { useRunStream } from "@/state/useRunStream";
import { appendGeneration } from "@/api/generate";
import { applyVibeStyle } from "@/api/designs";
import { VibeCard } from "@/components/VibeCard";
import { PromptDock } from "@/components/PromptDock";
import { ArrowLeft, Loader2, Plus } from "lucide-react";

/** Vibes requested per "load more" wave (server clamps to ASA_APPEND_BATCH). */
const APPEND_COUNT = 4;

export function GenerationRoute() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const run = useStore(selectRun(jobId ?? ""));
  useRunStream(jobId);

  const patchRun = useStore((s) => s.patchRun);
  const setVibe = useStore((s) => s.setVibe);
  const pushToast = useStore((s) => s.pushToast);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [atBottom, setAtBottom] = useState(false);
  // Style-Dropper (feed): the picked source vibe + per-vibe preview cache-bust versions.
  const [styleSourceId, setStyleSourceId] = useState<string | null>(null);
  const [bumps, setBumps] = useState<Record<string, number>>({});

  const onPickSource = useCallback((vibeId: string) => {
    setStyleSourceId((cur) => (cur === vibeId ? null : vibeId));
  }, []);

  const onApplyStyle = useCallback(
    async (targetVibeId: string) => {
      if (!styleSourceId || styleSourceId === targetVibeId) return;
      try {
        await applyVibeStyle(targetVibeId, styleSourceId);
        setBumps((b) => ({ ...b, [targetVibeId]: (b[targetVibeId] ?? 0) + 1 }));
        pushToast({ kind: "success", text: "Style applied" });
      } catch (err) {
        pushToast({ kind: "error", text: err instanceof Error ? err.message : "Style drop failed" });
      }
    },
    [styleSourceId, pushToast],
  );

  // Append a wave by deepening the job's directions. Optimistically blocks re-trigger by flipping
  // the run to "composing" (the load-more effect only fires while "complete"), and seeds queued
  // placeholders for the incoming index range so the cards appear immediately.
  const triggerAppend = useCallback(async () => {
    if (!jobId) return;
    const r = useStore.getState().runs.get(jobId);
    if (!r || r.status !== "complete") return;
    patchRun(jobId, { status: "composing" });
    try {
      const { startIndex, count } = await appendGeneration(jobId, APPEND_COUNT);
      const sels = r.selections;
      for (let k = 0; k < count; k++) {
        const idx = startIndex + k;
        const sel = sels.length ? sels[idx % sels.length] : undefined;
        if (sel) setVibe(jobId, idx, { kind: "queued", selection: sel });
      }
      patchRun(jobId, { variantCount: r.variantCount + count });
    } catch (err) {
      patchRun(jobId, { status: "complete" }); // revert so the user can retry
      pushToast({ kind: "error", text: err instanceof Error ? err.message : "Could not load more" });
    }
  }, [jobId, patchRun, setVibe, pushToast]);

  // Observe a bottom sentinel; report whether it's in view.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => setAtBottom(entries[0]?.isIntersecting ?? false), {
      rootMargin: "240px",
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Append-as-you-scroll: whenever the sentinel is in view AND the feed is idle, grow it. When a
  // wave finishes (status → complete) and the sentinel is still in view, this re-fires for a
  // continuous feed; scrolling away stops it.
  useEffect(() => {
    if (atBottom && run?.status === "complete") void triggerAppend();
  }, [atBottom, run?.status, triggerAppend]);

  if (!run) {
    return (
      <div className="p-6 text-bone-80 text-sm">
        Run not found. Start a new one below, or with <kbd className="font-mono bg-bone-98 border border-bone-95 px-1 rounded">⌘K</kbd>.
        <PromptDock />
      </div>
    );
  }

  const vibes = Array.from(run.vibes.entries()).sort(([a], [b]) => a - b);

  return (
    <div className="p-6 pb-32">
      <header className="asa-route-header mb-6 flex items-start gap-3">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="btn-ghost"
          title="Back to library"
        >
          <ArrowLeft size={14} />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-medium text-bone-50 truncate">{run.prompt}</h1>
          <p className="text-xs text-bone-80 mt-0.5 flex items-center gap-2">
            <RunStatusLabel run={run} />
            {run.fallbackUsed && (
              <span className="chip bg-amber-500/10 text-amber-200 border border-amber-500/30">
                fallback selection
              </span>
            )}
          </p>
        </div>
      </header>

      {vibes.length === 0 ? (
        <div className="grid place-items-center py-20 text-bone-80 text-xs">
          <div className="flex items-center gap-2">
            <Loader2 size={14} className="animate-spin" />
            <span>Classifying prompt…</span>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
            {vibes.map(([idx, state]) => {
              const vibeId = state.kind === "complete" ? state.vibe.vibeId : undefined;
              return (
                <VibeCard
                  key={idx}
                  state={state}
                  jobId={run.jobId}
                  vibeIndex={idx}
                  styleSourceId={styleSourceId}
                  version={vibeId ? bumps[vibeId] ?? 0 : 0}
                  onPickSource={onPickSource}
                  onApplyStyle={onApplyStyle}
                />
              );
            })}
          </div>

          {/* Append-as-you-scroll: the observer auto-loads near this sentinel; the button is the
              explicit, cost-controlled way to grow the feed. */}
          <div ref={sentinelRef} className="mt-8 flex justify-center">
            {run.status === "composing" ? (
              <span className="flex items-center gap-2 text-xs text-bone-80">
                <Loader2 size={12} className="animate-spin" />
                Generating more variants…
              </span>
            ) : run.status === "complete" ? (
              <button
                type="button"
                onClick={() => void triggerAppend()}
                className="btn-ghost flex items-center gap-1.5 text-xs"
              >
                <Plus size={14} />
                Generate more variants
              </button>
            ) : null}
          </div>
        </>
      )}
      <PromptDock />
    </div>
  );
}

function RunStatusLabel({ run }: { run: Run }) {
  if (run.status === "complete") return <span>Complete · pick a vibe to refine</span>;
  if (run.status === "error") return <span className="text-red-300">{run.errorMessage ?? "Failed"}</span>;
  const done = Array.from(run.vibes.values()).filter(
    (v) => v.kind === "complete" || v.kind === "error"
  ).length;
  if (run.status === "composing") {
    return (
      <span className="flex items-center gap-1.5">
        <Loader2 size={11} className="animate-spin" />
        Composing… ({done}/{run.variantCount})
      </span>
    );
  }
  if (run.status === "selecting") return <span>Selecting archetypes…</span>;
  return <span>Starting…</span>;
}
