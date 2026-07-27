import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, X } from "lucide-react";
import { useRefinementStream } from "@/state/useRefinementStream";
import { startRefinement } from "@/api/refine";
import { explainServerError } from "@/lib/explainServerError";
import { useStore } from "@/state/store";
import { cn } from "@/lib/cn";
import { targetLabel, type RefineTarget } from "@/components/canvas/targeting";
import { StyleRangeControls } from "./StyleRangeControls";
import type { StyleIntent } from "@/api/generate";

/**
 * The refinement session, split three ways for the canvas page:
 *  - useRefinement: turns state + SSE wiring + submit (the brain)
 *  - RefinementTimeline: the chat HISTORY only — lives in the left sidebar
 *  - RefineDock: the prompt bar, docked bottom-center like the New-run composer
 */

type Turn =
  | { kind: "user"; id: string; text: string; targetLabel?: string }
  | { kind: "assistant"; id: string; text: string; pending?: boolean; error?: boolean }
  | {
      kind: "tool";
      id: string;
      label: string;
      summary?: string;
      pending: boolean;
      isError?: boolean;
    };

export function useRefinement(designId: string, onHtmlUpdated?: () => void) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const pushToast = useStore((s) => s.pushToast);
  const setCanvasTarget = useStore((s) => s.setCanvasTarget);
  const onHtmlUpdatedRef = useRef(onHtmlUpdated);
  onHtmlUpdatedRef.current = onHtmlUpdated;

  const startMut = useMutation({
    mutationFn: ({ turn, target, styleChange }: { turn: string; target: RefineTarget | null; styleChange?: StyleIntent }) =>
      startRefinement(designId, {
        turn,
        ...(target ? { target } : {}),
        ...(styleChange && (styleChange.registerId || styleChange.axes) ? { styleChange: { ...(styleChange.registerId ? { registerId: styleChange.registerId } : {}), ...(styleChange.axes ? { axes: styleChange.axes } : {}) } } : {}),
      }),
    onSuccess: (resp) => setActiveJobId(resp.jobId),
    onError: (e: Error) => {
      const msg = explainServerError(e.message);
      pushToast({ kind: "error", text: msg });
      setTurns((t) => [...t, { kind: "assistant", id: rid(), text: msg, error: true }]);
      setActiveJobId(null);
    },
  });

  const onStreamEvent = useCallback((evt: import("@/api/events").RefinementEvent) => {
    switch (evt.type) {
      case "refinement_start":
        break;
      case "refinement_tool":
        setTurns((t) => [
          ...t,
          { kind: "tool", id: `tool-${evt.toolCallId}`, label: evt.label, pending: true },
        ]);
        break;
      case "refinement_tool_result":
        setTurns((t) =>
          t.map((x) =>
            x.kind === "tool" && x.id === `tool-${evt.toolCallId}`
              ? { ...x, pending: false, summary: evt.summary, isError: evt.isError }
              : x,
          ),
        );
        break;
      case "refinement_complete":
        setTurns((t) => {
          const filtered = t.filter((x) => !(x.kind === "assistant" && x.pending));
          return [...filtered, { kind: "assistant", id: rid(), text: evt.summary ?? "Done." }];
        });
        setActiveJobId(null);
        if (evt.htmlUpdated) onHtmlUpdatedRef.current?.();
        break;
      case "refinement_error":
        setTurns((t) => {
          const filtered = t.filter((x) => !(x.kind === "assistant" && x.pending));
          return [...filtered, { kind: "assistant", id: rid(), text: evt.error, error: true }];
        });
        setActiveJobId(null);
        break;
    }
  }, []);

  const onStreamError = useCallback(() => {
    if (!activeJobId) return;
    setTurns((t) => {
      const filtered = t.filter((x) => !(x.kind === "assistant" && x.pending));
      return [
        ...filtered,
        { kind: "assistant", id: rid(), text: "Lost connection to refinement stream.", error: true },
      ];
    });
    setActiveJobId(null);
  }, [activeJobId]);

  useRefinementStream(activeJobId, onStreamEvent, onStreamError);

  const busy = startMut.isPending || activeJobId !== null;

  const submit = useCallback(
    (text: string, target: RefineTarget | null, styleChange?: StyleIntent) => {
      const turn = text.trim() || (styleChange?.registerId || styleChange?.axes ? "Apply the selected style range." : "");
      if (!turn || busy) return false;
      setTurns((t) => [
        ...t,
        { kind: "user", id: rid(), text: turn, ...(target ? { targetLabel: targetLabel(target) } : {}) },
        { kind: "assistant", id: rid(), text: "Thinking…", pending: true },
      ]);
      setCanvasTarget(null);
      startMut.mutate({ turn, target, ...(styleChange ? { styleChange } : {}) });
      return true;
    },
    [busy, setCanvasTarget, startMut],
  );

  return { turns, busy, submit };
}

/** The chat HISTORY — sidebar content only; the prompt lives in the RefineDock. */
export function RefinementTimeline({ turns, busy }: { turns: Turn[]; busy: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [turns]);

  return (
    <section className="h-full flex flex-col">
      <header className="px-4 py-3 border-b border-bone-95 text-2xs font-semibold uppercase tracking-wider text-bone-80 flex items-center justify-between shrink-0">
        <span>Workbench</span>
        {busy && (
          <span className="flex items-center gap-1 normal-case tracking-normal text-bone-70 text-2xs">
            <Loader2 size={10} className="animate-spin" />
            working…
          </span>
        )}
      </header>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
        {turns.length === 0 && (
          <p className="text-2xs text-bone-80 leading-relaxed">
            Click an element on the canvas to target it, then describe the change in the bar below —{" "}
            <span className="text-bone-70">"make this uppercase"</span>,{" "}
            <span className="text-bone-70">"swap the accent to ember"</span>. Edits are applied to
            the design itself and every artboard reloads.
          </p>
        )}
        {turns.map((t) => (
          <TurnBubble key={t.id} turn={t} />
        ))}
      </div>
    </section>
  );
}

/** The refinement composer — the New-run dock's twin, submitting turns instead of generations. */
export function RefineDock({
  busy,
  chatOpen,
  onSubmit,
}: {
  busy: boolean;
  chatOpen: boolean;
  onSubmit: (text: string, target: RefineTarget | null, styleChange?: StyleIntent) => boolean;
}) {
  const [input, setInput] = useState("");
  const [styleChange, setStyleChange] = useState<StyleIntent>({});
  const canvasTarget = useStore((s) => s.canvasTarget);
  const setCanvasTarget = useStore((s) => s.setCanvasTarget);

  function submit() {
    if (onSubmit(input, canvasTarget, styleChange)) {
      setInput("");
      setStyleChange({});
    }
  }

  return (
    <div
      className={cn(
        "fixed bottom-5 left-1/2 -translate-x-1/2 z-[46] w-[640px] max-w-[calc(100vw-24px)]",
        chatOpen && "lg:left-[calc(50%-160px)] lg:max-w-[calc(100vw-368px)]",
      )}
    >
      <div className="surface rounded-xl shadow-lift flex flex-col">
        {canvasTarget && (
          <div className="px-3 pt-2 flex">
            <span className="chip bg-accent/15 text-accent border border-accent/30 flex items-center gap-1.5 text-2xs font-mono">
              ⌖ {targetLabel(canvasTarget)}
              <button type="button" onClick={() => setCanvasTarget(null)} title="Clear target" className="hover:text-bone-50">
                <X size={10} />
              </button>
            </span>
          </div>
        )}
        <div className="flex items-end gap-2 pl-3 pr-2 py-2">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={canvasTarget ? "Describe the change for the targeted element…" : "Describe a change…"}
            disabled={busy}
            className="flex-1 bg-transparent text-sm text-bone-50 placeholder-bone-80 resize-none focus:outline-none leading-relaxed max-h-24 py-1.5 disabled:opacity-50"
          />
          <button type="button" onClick={submit} disabled={(!input.trim() && !styleChange.registerId && !styleChange.axes) || busy} className="btn-accent disabled:opacity-50 shrink-0">
            {busy ? "Refining…" : "Refine"}
          </button>
        </div>
        <StyleRangeControls value={styleChange} onChange={setStyleChange} />
      </div>
    </div>
  );
}

function TurnBubble({ turn }: { turn: Turn }) {
  if (turn.kind === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] bg-accent/15 border border-accent/30 text-bone-50 rounded-md px-3 py-2 text-sm leading-relaxed">
          {turn.targetLabel && (
            <div className="text-2xs text-accent mb-1 font-mono">⌖ {turn.targetLabel}</div>
          )}
          {turn.text}
        </div>
      </div>
    );
  }
  if (turn.kind === "tool") {
    return (
      <div
        className={cn(
          "text-xs rounded-md px-3 py-2 border",
          turn.pending && "bg-bone-98 border-bone-95 text-bone-70 italic",
          !turn.pending && turn.isError && "bg-red-500/5 border-red-500/30 text-red-200",
          !turn.pending && !turn.isError && "bg-bone-98 border-bone-95 text-bone-70"
        )}
      >
        <span className="font-mono text-bone-80 mr-1">•</span>
        {turn.label}
        {turn.summary && <span className="text-bone-70"> — {turn.summary}</span>}
        {turn.pending && <span className="text-bone-80">…</span>}
      </div>
    );
  }
  return (
    <div
      className={cn(
        "max-w-[95%] rounded-md px-3 py-2 text-sm leading-relaxed",
        turn.pending && "text-bone-80 italic",
        turn.error && "bg-red-500/5 border border-red-500/30 text-red-200",
        !turn.pending && !turn.error && "bg-bone-98 text-bone-50"
      )}
    >
      {turn.text}
    </div>
  );
}

function rid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
