import { useEffect, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import {
  ARTBOARDS,
  artboardOrigins,
  worldBounds,
  type DeviceKey,
} from "./canvasMath";
import { useCanvasCamera } from "./useCanvasCamera";
import { Artboard, type CanvasMode } from "./Artboard";
import type { RefineTarget } from "./targeting";

/**
 * The refinement canvas — an OpenPencil-feeling pan/zoom surface, native to ASA, whose artboards
 * are LIVE iframes of the real design at device widths. One world transform does all scaling;
 * artboards render at natural size inside it.
 */

interface Props {
  src: string;
  mode: CanvasMode;
  visibleDevices: ReadonlySet<DeviceKey>;
  reloadNonce: number;
  activeTarget: RefineTarget | null;
  onTargetPick: (t: RefineTarget) => void;
}

export function RefinementCanvas({ src, mode, visibleDevices, reloadNonce, activeTarget, onTargetPick }: Props) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const { camera, fit, fitWidth, zoomAtCenter, spaceHeld, isPanning } = useCanvasCamera(surfaceRef);
  const didInitialFit = useRef(false);
  // Staggered reload: artboard i remounts i*350ms after a nonce bump, spreading the JS cost.
  const [effectiveNonces, setEffectiveNonces] = useState<Record<DeviceKey, number>>({
    desktop: 0,
    tablet: 0,
    mobile: 0,
  });

  const specs = ARTBOARDS.filter((a) => visibleDevices.has(a.key));
  const origins = artboardOrigins(specs);

  // Bounds are static (fixed device frames) — frame the grid immediately on mount. Default framing
  // fits the ROW width (two artboards span the screen); F / the fit button still fit everything.
  useEffect(() => {
    if (didInitialFit.current) return;
    didInitialFit.current = true;
    fitWidth(worldBounds(specs));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timers = ARTBOARDS.map((a, i) =>
      setTimeout(() => {
        setEffectiveNonces((prev) => (prev[a.key] === reloadNonce ? prev : { ...prev, [a.key]: reloadNonce }));
      }, i * 350),
    );
    return () => timers.forEach(clearTimeout);
  }, [reloadNonce]);

  const bounds = worldBounds(specs);

  return (
    <div
      ref={surfaceRef}
      className="absolute inset-0 overflow-hidden touch-none select-none bg-ink-3"
      style={{
        // the classic canvas dot grid — visible but quiet, bone dots on ink
        backgroundImage: "radial-gradient(rgba(245,237,222,0.3) 1.2px, transparent 1.2px)",
        backgroundSize: "22px 22px",
        cursor: spaceHeld || isPanning ? "grabbing" : undefined,
      }}
    >
      <div
        className="absolute top-0 left-0"
        style={{
          transform: `translate(${camera.tx}px, ${camera.ty}px) scale(${camera.scale})`,
          transformOrigin: "0 0",
          willChange: "transform",
        }}
      >
        {specs.map((spec) => (
          <Artboard
            key={spec.key}
            spec={spec}
            origin={origins.get(spec.key)!}
            src={src}
            reloadNonce={effectiveNonces[spec.key]}
            mode={mode}
            scale={camera.scale}
            onTargetPick={onTargetPick}
            activeTarget={activeTarget && activeTarget.device === spec.key ? activeTarget : null}
          />
        ))}
      </div>

      {/* zoom cluster — bottom-left, clear of the right chat sidebar and the composer dock */}
      <div className="absolute bottom-4 left-4 surface rounded-lg flex items-center gap-0.5 px-1 py-0.5 shadow-rail">
        <button type="button" className="btn-ghost px-1.5" title="Zoom out (-)" onClick={() => zoomAtCenter(1 / 1.2)}>
          <Minus size={13} />
        </button>
        <span className="text-2xs text-bone-70 w-10 text-center tabular-nums">{Math.round(camera.scale * 100)}%</span>
        <button type="button" className="btn-ghost px-1.5" title="Zoom in (+)" onClick={() => zoomAtCenter(1.2)}>
          <Plus size={13} />
        </button>
        <button type="button" className="btn-ghost px-1.5" title="Zoom to fit (F)" onClick={() => fit(bounds)}>
          <Maximize2 size={13} />
        </button>
      </div>
    </div>
  );
}
