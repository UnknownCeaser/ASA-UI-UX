/**
 * Typed SSE wrapper over streaming fetch.
 *
 * Native EventSource cannot send an Authorization header. Streaming fetch
 * gives us the same wire protocol while allowing Clerk bearer auth.
 *
 * The backend's stream endpoint multiplexes generation AND refinement
 * event shapes onto the same SSE stream depending on which POST opened
 * the job. The caller decides which union to expect.
 */

import { asaFetch } from "./client";

export type SseHandler<E> = (event: E) => void;

export interface SseSubscription {
  close(): void;
}

export function subscribeSse<E>(
  jobId: string,
  onEvent: SseHandler<E>,
  onError?: (err: unknown) => void
): SseSubscription {
  const controller = new AbortController();

  void (async () => {
    const response = await asaFetch(`/stream/${jobId}`, {
      headers: { Accept: "text/event-stream" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`/stream/${jobId} → HTTP ${response.status}`);
    if (!response.body) throw new Error("SSE response had no readable body");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const dispatch = (block: string) => {
      const data = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (!data) return;
      try {
        onEvent(JSON.parse(data) as E);
      } catch {
        // Ignore malformed/non-JSON events; ASA's application events are JSON.
      }
    };

    while (!controller.signal.aborted) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      blocks.forEach(dispatch);
      if (done) {
        if (buffer.trim()) dispatch(buffer);
        break;
      }
    }
  })().catch((err: unknown) => {
    if (!controller.signal.aborted) onError?.(err);
  });

  return {
    close: () => controller.abort(),
  };
}
