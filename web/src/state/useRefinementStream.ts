/**
 * Subscribe a refinement jobId's SSE stream and pipe events to a callback.
 *
 * Refinement state is local to the RefinementRoute (a single in-flight
 * turn), so we don't bother storing it globally — the caller passes a
 * handler and decides what to render.
 */

import { useEffect } from "react";
import type { RefinementEvent } from "@/api/events";
import { subscribeSse } from "@/api/sse";

export function useRefinementStream(
  jobId: string | null,
  onEvent: (event: RefinementEvent) => void,
  onError?: () => void
): void {
  useEffect(() => {
    if (!jobId) return;
    const sub = subscribeSse<RefinementEvent>(jobId, onEvent, () => onError?.());
    return () => sub.close();
  }, [jobId, onEvent, onError]);
}
