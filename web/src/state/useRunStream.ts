/**
 * Subscribe a generation jobId's SSE stream into the Zustand store.
 *
 * Idempotent per (jobId, lifecycle): rejoining a run won't reopen the
 * stream unless the run completed/errored. The hook owns the EventSource
 * and closes it on unmount or when the jobId changes.
 */

import { useEffect } from "react";
import { subscribeSse } from "@/api/sse";
import type { GenerationEvent } from "@/api/events";
import { useStore } from "./store";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "./queryClient";

export function useRunStream(jobId: string | undefined): void {
  const patchRun = useStore((s) => s.patchRun);
  const setVibe = useStore((s) => s.setVibe);
  const bumpVibeAsset = useStore((s) => s.bumpVibeAsset);
  const pushToast = useStore((s) => s.pushToast);
  const qc = useQueryClient();

  useEffect(() => {
    if (!jobId) return;
    const run = useStore.getState().runs.get(jobId);
    if (!run) return;
    if (run.status === "complete" || run.status === "error") return;

    // `let` (not `const`) so the terminal handler below can close the stream from inside the callback.
    let sub: { close(): void } | undefined;
    sub = subscribeSse<GenerationEvent>(jobId, (event) => {
      switch (event.type) {
        case "job_start":
          patchRun(jobId, { status: "selecting" });
          break;
        case "archetypes_selected": {
          const r = useStore.getState().runs.get(jobId);
          if (!r) return;
          r.selections = event.selections;
          r.fallbackUsed = event.fallbackUsed;
          for (let i = 0; i < event.selections.length; i++) {
            setVibe(jobId, i, { kind: "queued", selection: event.selections[i]! });
          }
          patchRun(jobId, { status: "composing", selections: event.selections });
          break;
        }
        case "vibe_start": {
          const r = useStore.getState().runs.get(jobId);
          // Appended vibes have indices past the initial `selections` array — synthesize a label
          // from the event (it carries archetypeId/Name) so the composing card still shows.
          const sel = r?.selections[event.vibeIndex] ?? {
            archetypeId: event.archetypeId,
            archetypeName: event.archetypeName,
            reasoning: "",
          };
          setVibe(jobId, event.vibeIndex, { kind: "composing", selection: sel });
          break;
        }
        case "vibe_complete":
          setVibe(jobId, event.vibeIndex, {
            kind: "complete",
            vibe: {
              vibeIndex: event.vibeIndex,
              vibeId: event.vibeId,
              archetypeId: event.archetypeId,
              archetypeName: event.archetypeName,
              filepath: event.filepath,
              fitReasoning: event.fitReasoning,
              ...(event.resolvedV7Style ? { resolvedV7Style: event.resolvedV7Style } : {}),
            },
          });
          break;
        case "vibe_error": {
          const r = useStore.getState().runs.get(jobId);
          const sel = r?.selections[event.vibeIndex];
          setVibe(jobId, event.vibeIndex, {
            kind: "error",
            selection: sel,
            error: event.error,
          });
          break;
        }
        case "vibe_asset_update":
          // The fan-out logo landed for a vibe that shipped with a placeholder — re-fetch its preview
          // (the asset URL is stable, so a cache-bust is all it takes).
          bumpVibeAsset(jobId, event.vibeIndex);
          break;
        case "job_complete":
          patchRun(jobId, { status: "complete" });
          void qc.invalidateQueries({ queryKey: queryKeys.designs() });
          break;
        case "job_error":
          patchRun(jobId, { status: "error", errorMessage: event.error });
          pushToast({ kind: "error", text: event.error });
          // Close our own stream on the terminal event. The backend deliberately does NOT close the
          // socket (that would make EventSource reconnect and replay job_error — a loop); the client
          // owns the teardown.
          sub?.close();
          break;
      }
    });

    return () => sub?.close();
  }, [jobId, patchRun, setVibe, bumpVibeAsset, pushToast, qc]);
}
