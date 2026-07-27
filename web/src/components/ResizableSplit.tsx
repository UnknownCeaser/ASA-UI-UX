import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Two-pane horizontal splitter with a draggable divider.
 *
 * Stores ratio in localStorage under the given key so the layout
 * persists across refreshes.
 */

interface Props {
  storageKey: string;
  defaultRatio?: number; // left pane fraction, 0–1
  min?: number; // min left pane fraction
  max?: number; // max left pane fraction
  left: ReactNode;
  right: ReactNode;
}

export function ResizableSplit({
  storageKey,
  defaultRatio = 0.62,
  min = 0.3,
  max = 0.8,
  left,
  right,
}: Props) {
  const [ratio, setRatio] = useState(() => {
    const stored = localStorage.getItem(storageKey);
    if (!stored) return defaultRatio;
    const n = Number(stored);
    if (!Number.isFinite(n)) return defaultRatio;
    return Math.min(max, Math.max(min, n));
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    localStorage.setItem(storageKey, String(ratio));
  }, [ratio, storageKey]);

  const onMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const next = (e.clientX - rect.left) / rect.width;
      setRatio(Math.min(max, Math.max(min, next)));
    },
    [min, max]
  );

  const stopDrag = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  }, []);

  useEffect(() => {
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", stopDrag);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", stopDrag);
    };
  }, [onMouseMove, stopDrag]);

  return (
    <div ref={containerRef} className="h-full flex">
      <div style={{ flexBasis: `${ratio * 100}%` }} className="min-w-0 overflow-hidden">
        {left}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        className="w-1 cursor-col-resize bg-bone-95 hover:bg-accent transition-colors shrink-0 relative"
        onMouseDown={() => {
          draggingRef.current = true;
          document.body.style.cursor = "col-resize";
          document.body.style.userSelect = "none";
        }}
      >
        <div className="absolute inset-y-0 -left-1 -right-1" />
      </div>
      <div className="flex-1 min-w-0 overflow-hidden">{right}</div>
    </div>
  );
}
