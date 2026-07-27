import { useEffect, useRef, useState } from "react";
import { computePreviewScale } from "@/lib/previewScale";

/**
 * Scaled iframe — renders a 1440×960 design at the container's width.
 * Uses ResizeObserver to recompute the transform on layout changes.
 */

interface Props {
  src: string;
  title: string;
}

export function DesignPreviewIframe({ src, title }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [{ scale, height }, setScale] = useState(() => computePreviewScale(0));
  // Viewport gating: every mounted preview is a FULL live design page (fonts, runtimes, animations)
  // holding a compositor layer — the real weight of a card grid. Mount on first approach, and once
  // mounted STAY rendered — we hand offscreen paint-skipping to the browser via `content-visibility`
  // on the container (below). We deliberately do NOT toggle the iframe to display:none when it scrolls
  // away: that frees its compositor layer + decoded rasters, and a heavy page (a broadsheet with big
  // inline art) then repaints BLANK for a beat while the browser re-decodes on the way back — the
  // "loads then disappears" a coffee page showed. content-visibility gets the same perf, natively,
  // without the hard layer-drop cliff.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setScale(computePreviewScale(el.clientWidth));
    });
    ro.observe(el);
    setScale(computePreviewScale(el.clientWidth));
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setMounted(true);
          io.disconnect(); // mount is one-way; the browser owns visibility from here.
        }
      },
      { rootMargin: "60% 0px" },
    );
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden bg-bone-98 relative"
      // content-visibility:auto lets the browser skip painting this card while it's offscreen (the perf
      // win the old display:none was after) but keeps the iframe in the render tree, so scrolling back
      // never triggers a re-decode/blank. contain-intrinsic-size keeps the scrollbar honest while skipped.
      style={{ height, contentVisibility: "auto", containIntrinsicSize: `auto ${height}px` }}
    >
      {mounted && (
        <iframe
          src={src}
          title={title}
          sandbox="allow-same-origin allow-scripts"
          loading="lazy"
          className="preview-iframe"
          style={{ transform: `scale(${scale})` }}
        />
      )}
    </div>
  );
}
