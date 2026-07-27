import { useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Hand,
  Monitor,
  MousePointer2,
  Smartphone,
  Tablet,
} from "lucide-react";
import { RefineDock, RefinementTimeline, useRefinement } from "@/components/RefinementChat";
import { RefinementCanvas } from "@/components/canvas/RefinementCanvas";
import type { CanvasMode } from "@/components/canvas/Artboard";
import type { DeviceKey } from "@/components/canvas/canvasMath";
import { designFileUrl } from "@/api/designs";
import { useStore } from "@/state/store";
import { cn } from "@/lib/cn";

/**
 * Refinement — a FULL-SCREEN canvas page layered over the app shell: the dotted pan/zoom surface
 * runs edge to edge, the tools float in a pill navbar top-center, the chat TIMELINE lives in a
 * rail-styled RIGHT sidebar (collapsible via the same drawer-pull tab as the app rail), and the
 * composer is the New-run dock's twin at the bottom center.
 */

const DEVICE_ICONS: Record<DeviceKey, typeof Monitor> = {
  desktop: Monitor,
  tablet: Tablet,
  mobile: Smartphone,
};

const CHAT_OPEN_KEY = "asa.refinement.chatOpen";

export function RefinementRoute() {
  const { designId } = useParams();
  const navigate = useNavigate();
  const canvasTarget = useStore((s) => s.canvasTarget);
  const setCanvasTarget = useStore((s) => s.setCanvasTarget);

  const [mode, setMode] = useState<CanvasMode>("select");
  const [visibleDevices, setVisibleDevices] = useState<Set<DeviceKey>>(
    () => new Set<DeviceKey>(["desktop", "tablet", "mobile"]),
  );
  const [reloadNonce, setReloadNonce] = useState(1);
  const [chatOpen, setChatOpen] = useState(() => localStorage.getItem(CHAT_OPEN_KEY) !== "false");

  const { turns, busy, submit } = useRefinement(designId ?? "", () => setReloadNonce((n) => n + 1));

  useEffect(() => {
    return () => setCanvasTarget(null);
  }, [setCanvasTarget]);

  useEffect(() => {
    localStorage.setItem(CHAT_OPEN_KEY, String(chatOpen));
  }, [chatOpen]);

  // Mode keys live here (camera keys live in the hook) — same typing guard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const a = document.activeElement;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || (a as HTMLElement).isContentEditable)) return;
      if (e.key.toLowerCase() === "v") setMode("select");
      if (e.key.toLowerCase() === "i") setMode("interact");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!designId) return null;
  const src = designFileUrl(designId);

  const toggleDevice = (key: DeviceKey) => {
    setVisibleDevices((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size === 1) return prev; // never hide the last artboard
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-[45] bg-ink-1">
      {/* the canvas — edge to edge, under everything */}
      <RefinementCanvas
        src={src}
        mode={mode}
        visibleDevices={visibleDevices}
        reloadNonce={reloadNonce}
        activeTarget={canvasTarget}
        onTargetPick={setCanvasTarget}
      />

      {/* chat timeline — the app rail's twin, on the RIGHT */}
      {chatOpen && (
        <aside className="absolute inset-y-0 right-0 w-[320px] z-20 bg-ink-2 border-l border-bone-95">
          <RefinementTimeline turns={turns} busy={busy} />
        </aside>
      )}
      {/* drawer-pull tab, same language as the app rail's toggle */}
      <button
        type="button"
        onClick={() => setChatOpen((v) => !v)}
        aria-label={chatOpen ? "Hide chat" : "Show chat"}
        title={chatOpen ? "Hide chat" : "Show chat"}
        className={cn(
          "absolute top-1/2 -translate-y-1/2 z-30 flex items-center justify-center",
          "w-5 h-16 rounded-l-full bg-ink-2 border border-r-0 border-bone-95",
          "text-bone-70 hover:text-bone-50 hover:bg-ink-3 transition-all duration-200",
          chatOpen ? "right-[320px]" : "right-0",
        )}
      >
        {chatOpen ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      {/* floating pill navbar — the canvas tools */}
      <nav className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 pl-1.5 pr-2 py-1 rounded-full surface shadow-lift">
        <button type="button" onClick={() => navigate("/")} className="btn-ghost rounded-full" title="Back to library">
          <ArrowLeft size={14} />
        </button>
        <span className="text-xs font-medium text-bone-50 pr-1">Refinement</span>

        <span className="w-px h-4 bg-bone-95" aria-hidden />
        <div className="flex items-center gap-0.5" role="group" aria-label="Canvas mode">
          <button
            type="button"
            onClick={() => setMode("select")}
            className={`btn-ghost rounded-full ${mode === "select" ? "text-bone-50 bg-bone-98" : "text-bone-80"}`}
            title="Select mode (V) — click elements to target, drag to pan"
            aria-pressed={mode === "select"}
          >
            <MousePointer2 size={13} />
          </button>
          <button
            type="button"
            onClick={() => setMode("interact")}
            className={`btn-ghost rounded-full ${mode === "interact" ? "text-bone-50 bg-bone-98" : "text-bone-80"}`}
            title="Interact mode (I) — hover, click and scroll the live page"
            aria-pressed={mode === "interact"}
          >
            <Hand size={13} />
          </button>
        </div>

        <span className="w-px h-4 bg-bone-95" aria-hidden />
        <div className="flex items-center gap-0.5" role="group" aria-label="Visible devices">
          {(Object.keys(DEVICE_ICONS) as DeviceKey[]).map((key) => {
            const Icon = DEVICE_ICONS[key];
            const on = visibleDevices.has(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleDevice(key)}
                className={`btn-ghost rounded-full ${on ? "text-bone-50" : "text-bone-80 opacity-50"}`}
                title={`${on ? "Hide" : "Show"} ${key} artboard`}
                aria-pressed={on}
              >
                <Icon size={13} />
              </button>
            );
          })}
        </div>

        <span className="w-px h-4 bg-bone-95" aria-hidden />
        <a href={src} target="_blank" rel="noreferrer" className="btn-ghost rounded-full" title="Open preview in new tab">
          <ExternalLink size={12} />
        </a>
      </nav>

      {/* the composer — the New-run dock's twin */}
      <RefineDock busy={busy} chatOpen={chatOpen} onSubmit={submit} />
    </div>
  );
}
