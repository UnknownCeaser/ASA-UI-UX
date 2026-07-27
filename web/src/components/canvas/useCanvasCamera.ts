import { useCallback, useEffect, useRef, useState } from "react";
import {
  fitToRect,
  fitToWidth,
  panBy,
  zoomAt,
  type Camera,
  type Rect,
} from "./canvasMath";

/**
 * Camera state + gestures for the refinement canvas surface.
 *
 * - wheel with ctrl/cmd (incl. trackpad pinch) → zoom at cursor
 * - plain wheel → pan (Figma-style two-finger scroll)
 * - middle-drag, Space+drag, or left-drag on the surface (select mode) → pan, with pointer capture
 *   so the drag keeps tracking over iframes
 * - keys: Space (hold) pan · +/- zoom at center · F / Shift+1 zoom-to-fit · Shift+2 100%
 *   (mode keys V/I live in the route, not here)
 */
export function useCanvasCamera(surfaceRef: React.RefObject<HTMLDivElement>) {
  const [camera, setCamera] = useState<Camera>({ tx: 0, ty: 0, scale: 0.4 });
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const boundsRef = useRef<Rect | null>(null);
  const drag = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null);

  const fit = useCallback(
    (bounds: Rect) => {
      boundsRef.current = bounds;
      const el = surfaceRef.current;
      if (!el) return;
      setCamera(fitToRect({ w: el.clientWidth, h: el.clientHeight }, bounds));
    },
    [surfaceRef],
  );

  // The default framing: one grid row spans the viewport width (F still fits everything).
  const fitWidth = useCallback(
    (bounds: Rect) => {
      boundsRef.current = bounds;
      const el = surfaceRef.current;
      if (!el) return;
      setCamera(fitToWidth({ w: el.clientWidth, h: el.clientHeight }, bounds));
    },
    [surfaceRef],
  );

  const zoomAtCenter = useCallback(
    (factor: number) => {
      const el = surfaceRef.current;
      if (!el) return;
      setCamera((c) => zoomAt(c, { x: el.clientWidth / 2, y: el.clientHeight / 2 }, factor));
    },
    [surfaceRef],
  );

  // Wheel — must be a non-passive native listener to preventDefault (React's onWheel is passive).
  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (e.ctrlKey || e.metaKey) {
        setCamera((c) => zoomAt(c, cursor, Math.exp(-e.deltaY * 0.01)));
      } else {
        setCamera((c) => panBy(c, -e.deltaX, -e.deltaY));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [surfaceRef]);

  // Pointer pan — the surface owns the drag; artboard overlays let pointerdown bubble up to here.
  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const onPointerDown = (e: PointerEvent) => {
      const middle = e.button === 1;
      const left = e.button === 0;
      if (!middle && !left) return;
      // Record a drag CANDIDATE without capturing: capturing on plain left-down would retarget the
      // eventual click away from the artboard overlays (killing element picking). Capture happens
      // only once the pointer actually travels (a real pan) — or immediately for middle/Space pans.
      drag.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
      if (middle || spaceHeldRef.current) {
        el.setPointerCapture(e.pointerId);
        setIsPanning(true);
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || d.pointerId !== e.pointerId) return;
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      if (!isPanningRef.current) {
        // promote to a pan once the pointer travels far enough (kills accidental drags on click)
        if (Math.hypot(dx, dy) < 4) return;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* pointer may already be gone */
        }
        setIsPanning(true);
      }
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      setCamera((c) => panBy(c, dx, dy));
    };
    const end = (e: PointerEvent) => {
      if (drag.current?.pointerId !== e.pointerId) return;
      drag.current = null;
      setIsPanning(false);
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        /* already released */
      }
    };
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
    };
  }, [surfaceRef]);

  // refs mirroring state for the native listeners above
  const spaceHeldRef = useRef(false);
  const isPanningRef = useRef(false);
  useEffect(() => {
    spaceHeldRef.current = spaceHeld;
  }, [spaceHeld]);
  useEffect(() => {
    isPanningRef.current = isPanning;
  }, [isPanning]);

  // Keyboard — window-level, ignored while typing in the chat composer or any field.
  useEffect(() => {
    const typing = (): boolean => {
      const a = document.activeElement;
      return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || (a as HTMLElement).isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (typing()) return;
      if (e.code === "Space") {
        e.preventDefault();
        setSpaceHeld(true);
      } else if (e.key === "+" || e.key === "=") {
        zoomAtCenter(1.2);
      } else if (e.key === "-") {
        zoomAtCenter(1 / 1.2);
      } else if (e.key.toLowerCase() === "f" || (e.shiftKey && e.key === "!")) {
        if (boundsRef.current) fit(boundsRef.current);
      } else if (e.shiftKey && e.key === "@") {
        setCamera((c) => ({ ...c, scale: 1 }));
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceHeld(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [fit, zoomAtCenter]);

  return { camera, setCamera, fit, fitWidth, zoomAtCenter, spaceHeld, isPanning };
}
