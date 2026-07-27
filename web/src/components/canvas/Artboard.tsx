import { useEffect, useMemo, useRef, useState } from "react";
import type { ArtboardSpec, Point } from "./canvasMath";
import { targetFromBridge, type BridgeTargetPayload, type RefineTarget } from "./targeting";

/**
 * One live artboard: the real design in an iframe at a FIXED device viewport (width × height),
 * absolutely positioned in world space (never CSS-scaled — the world transform does all scaling).
 * The page scrolls inside the frame in interact mode, exactly like a real browser — which is also
 * why the height is fixed: full-content-height frames diverge on vh-heavy pages.
 *
 * Element picking runs INSIDE the frame via a server-injected bridge (Phase 4d origin isolation): the
 * frame is a SEPARATE sandbox origin, so the parent can't read its DOM. Instead the overlay forwards a
 * frame-local click point over postMessage; the bridge hit-tests with elementFromPoint and posts the
 * target back. postMessage works same-origin too, so dev (same origin) and prod (split origin) behave
 * identically. The overlay still owns the interaction modes: in "select" it captures clicks (→ pick) and
 * lets drags bubble to the surface (pan); in "interact" it stands down and the live page gets events.
 */

export type CanvasMode = "select" | "interact";

interface Props {
  spec: ArtboardSpec;
  origin: Point;
  src: string;
  reloadNonce: number;
  mode: CanvasMode;
  /** Current camera scale — used only to counter-scale the device label. */
  scale: number;
  onTargetPick: (target: RefineTarget) => void;
  /** The active target, when it belongs to this artboard — draws the highlight rect. */
  activeTarget: RefineTarget | null;
}

type BridgeMsg =
  | { asa: "bridge"; type: "ready" }
  | { asa: "bridge"; type: "target"; target: BridgeTargetPayload | null }
  | { asa: "bridge"; type: "rect"; selector: string; rect: { x: number; y: number; w: number; h: number } | null }
  | { asa: "bridge"; type: "error"; message: string };

export function Artboard({ spec, origin, src, reloadNonce, mode, scale, onTargetPick, activeTarget }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [highlight, setHighlight] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const [ready, setReady] = useState(false);

  const frameSrc = `${src}${src.includes("?") ? "&" : "?"}r=${reloadNonce}`;
  // The frame's origin, for a precise postMessage targetOrigin (falls back to same-origin in dev).
  const frameOrigin = useMemo(() => {
    try {
      return new URL(frameSrc, window.location.href).origin;
    } catch {
      return window.location.origin;
    }
  }, [frameSrc]);

  // Keep the active selector in a ref so the (stable) message listener can match 'rect' replies without
  // re-subscribing on every target change.
  const activeSelectorRef = useRef<string | null>(activeTarget?.selector ?? null);
  activeSelectorRef.current = activeTarget?.selector ?? null;

  const post = (msg: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage({ asa: "canvas", ...msg }, frameOrigin);
  };

  // A fresh iframe (key={reloadNonce}) hasn't loaded its bridge yet — reset readiness so we re-request
  // the highlight once it announces itself.
  useEffect(() => {
    setReady(false);
    setHighlight(null);
  }, [reloadNonce]);

  // Single bridge listener for this artboard's frame. Filters by the frame's window so sibling artboards
  // (other devices) don't cross-talk.
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      const d = ev.data as BridgeMsg | undefined;
      if (!d || d.asa !== "bridge") return;
      if (d.type === "ready") {
        setReady(true);
      } else if (d.type === "target") {
        if (d.target) onTargetPick(targetFromBridge(d.target, spec.key));
      } else if (d.type === "rect") {
        if (d.selector === activeSelectorRef.current) setHighlight(d.rect);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onTargetPick, spec.key]);

  // Resolve the highlight rect for the active target (via the bridge). Re-request whenever the target,
  // the document generation, or readiness changes (element may move after an edit).
  useEffect(() => {
    if (!activeTarget) {
      setHighlight(null);
      return;
    }
    if (!ready) return;
    post({ type: "requestRect", selector: activeTarget.selector });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTarget, reloadNonce, ready]);

  const handleOverlayPointerDown = (e: React.PointerEvent) => {
    downAt.current = { x: e.clientX, y: e.clientY };
    // do NOT stop propagation — the surface owns drag-to-pan
  };

  const handleOverlayClick = (e: React.MouseEvent) => {
    // Suppress the click when the pointer travelled (it was a pan, not a pick).
    const d = downAt.current;
    downAt.current = null;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 4) return;
    const overlay = e.currentTarget as HTMLElement;
    const rect = overlay.getBoundingClientRect();
    // Overlay-local px in world units: the overlay is scaled by the world transform, so divide by scale.
    // These are frame-viewport px (the frame is unscaled inside the transform) — the bridge feeds them
    // straight to elementFromPoint. The pick result returns asynchronously via the 'target' message.
    const local = { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
    post({ type: "pick", x: local.x, y: local.y });
  };

  return (
    <div className="absolute" style={{ left: origin.x, top: origin.y, width: spec.width }}>
      <div
        className="rune-label text-2xs text-bone-70 absolute -top-7 left-0 whitespace-nowrap"
        style={{ transform: `scale(${Math.min(4, 1 / scale)})`, transformOrigin: "bottom left" }}
      >
        {spec.label}
      </div>
      <iframe
        ref={iframeRef}
        key={reloadNonce}
        src={frameSrc}
        title={`${spec.key} artboard`}
        sandbox="allow-same-origin allow-scripts"
        className="block border-0 bg-white shadow-lift rounded-sm"
        style={{ width: spec.width, height: spec.height }}
      />
      {/* mode overlay: up in select (events land on ASA), down in interact (page is live) */}
      <div
        className="absolute inset-0"
        style={{ pointerEvents: mode === "select" ? "auto" : "none", cursor: mode === "select" ? "crosshair" : undefined }}
        onPointerDown={handleOverlayPointerDown}
        onClick={handleOverlayClick}
      />
      {highlight && (
        <div
          className="absolute pointer-events-none"
          style={{
            left: highlight.x,
            top: highlight.y,
            width: highlight.w,
            height: highlight.h,
            outline: "1.5px solid #d4552e",
            outlineOffset: 2,
            boxShadow: "0 0 0 4px rgba(212,85,46,0.15)",
          }}
        />
      )}
    </div>
  );
}
