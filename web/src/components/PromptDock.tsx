import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useStore } from "@/state/store";
import { startGeneration, startV7Generation, type StyleIntent, type UploadedV7Image } from "@/api/generate";
import { explainServerError } from "@/lib/explainServerError";
import { StyleRangeControls } from "./StyleRangeControls";
import { ImageAttachments } from "./ImageAttachments";

const VARIANT_OPTIONS = [2, 3, 4, 6, 8];

/** A curated subset of colorMoods offered as a one-click palette SEED. null = no seed. */
const SEED_MOODS: { id: string; label: string }[] = [
  { id: "void-plus-neon", label: "Neon dark" },
  { id: "earth-riso", label: "Earthy" },
  { id: "swiss-signal", label: "Swiss" },
  { id: "pastel-aurora", label: "Pastel" },
  { id: "noir-gold", label: "Noir" },
  { id: "newsprint", label: "Newsprint" },
];

/**
 * The DEFAULT prompt composer — the full-featured bar docked FIXED at the bottom-center of the
 * New-run page and the vibes feed: prompt + palette seeds + variant count, no modal hop needed
 * (⌘K still opens the modal anywhere). Enter generates. Offset half the left rail on lg+ so it
 * centers on the CONTENT column, not the window.
 */
export function PromptDock() {
  const upsertRun = useStore((s) => s.upsertRun);
  const pushToast = useStore((s) => s.pushToast);
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState("");
  const [engine, setEngine] = useState<"v7" | "v5">("v7");
  const [variantCount, setVariantCount] = useState(3);
  const [seedMood, setSeedMood] = useState<string | null>(null);
  const [styleIntent, setStyleIntent] = useState<StyleIntent>({});
  const [mediaAssets, setMediaAssets] = useState<UploadedV7Image[]>([]);
  const railHidden = useStore((s) => s.railHidden);

  const mut = useMutation({
    mutationFn: (p: string) =>
      startGeneration({
        prompt: p,
        variantCount,
        ...(seedMood ? { styleSeed: { colorMood: seedMood } } : {}),
        ...(Object.keys(styleIntent).length ? { styleIntent } : {}),
        ...(mediaAssets.length ? { mediaAssetIds: mediaAssets.map((asset) => asset.id) } : {}),
      }),
    onSuccess: ({ jobId }, p) => {
      upsertRun({
        jobId,
        prompt: p,
        variantCount,
        createdAt: Date.now(),
        status: "starting",
        selections: [],
        vibes: new Map(),
      });
      setPrompt("");
      setMediaAssets([]);
      navigate(`/g/${jobId}`);
    },
    onError: (e: Error) => pushToast({ kind: "error", text: explainServerError(e.message) }),
  });

  // V7 is synchronous: the agent authors the whole page before the response returns, so the dock
  // holds in its pending state for the duration. A rejection still carries a design to open — the
  // gates say exactly what they refused, which is the point of looking.
  const mutV7 = useMutation({
    mutationFn: (p: string) =>
      startV7Generation({
        prompt: p,
        ...(styleIntent.archetypeId ? { archetypeId: styleIntent.archetypeId } : {}),
        ...(styleIntent.registerId ? { registerId: styleIntent.registerId } : {}),
      }),
    onSuccess: (result) => {
      if (result.designId && (result.status === "complete" || result.status === "rejected")) {
        if (result.status === "rejected") {
          pushToast({ kind: "error", text: `V7 gates refused the page${result.reason ? `: ${result.reason}` : ""} — opening it anyway.` });
        }
        setPrompt("");
        // The refinement canvas reads the design row the standalone publish just wrote;
        // /compare/:id depends on a paired-run record standalone runs do not create.
        navigate(`/d/${result.designId}`);
        return;
      }
      pushToast({ kind: "error", text: `V7 run ${result.status}${result.reason ? `: ${result.reason}` : result.error ? `: ${result.error}` : ""}` });
    },
    onError: (e: Error) => pushToast({ kind: "error", text: explainServerError(e.message) }),
  });

  const pending = mut.isPending || mutV7.isPending;

  function submit() {
    const p = prompt.trim();
    if (!p || pending) return;
    if (engine === "v7") mutV7.mutate(p);
    else mut.mutate(p);
  }

  return (
    <div
      className={
        "fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[640px] max-w-[calc(100vw-24px)] " +
        (railHidden ? "" : "lg:left-[calc(50%+160px)] lg:max-w-[calc(100vw-368px)]")
      }
    >
      <div className="surface rounded-xl shadow-lift flex flex-col">
        <div className="flex items-start gap-2 pl-3 pr-3 pt-3">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Describe the next vibes to forge…"
            className="flex-1 bg-transparent text-sm text-bone-50 placeholder-bone-80 resize-none focus:outline-none leading-relaxed max-h-32 py-1"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 px-3 pt-1.5 text-2xs text-bone-80">
          <span className="mr-0.5">Engine:</span>
          {([["v7", "V7 agent"], ["v5", "V5 board"]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setEngine(id)}
              className={
                "px-1.5 py-0.5 rounded text-2xs transition-colors " +
                (engine === id ? "bg-accent text-white" : "text-bone-70 hover:bg-bone-98")
              }
            >
              {label}
            </button>
          ))}
        </div>

        {engine === "v5" && (
        <div className="flex flex-wrap items-center gap-1 px-3 pt-1.5 text-2xs text-bone-80">
          <span className="mr-0.5">Seed:</span>
          <button
            type="button"
            onClick={() => setSeedMood(null)}
            className={
              "px-1.5 py-0.5 rounded text-2xs transition-colors " +
              (seedMood === null ? "bg-accent text-white" : "text-bone-70 hover:bg-bone-98")
            }
          >
            None
          </button>
          {SEED_MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSeedMood((cur) => (cur === m.id ? null : m.id))}
              className={
                "px-1.5 py-0.5 rounded text-2xs transition-colors " +
                (seedMood === m.id ? "bg-accent text-white" : "text-bone-70 hover:bg-bone-98")
              }
            >
              {m.label}
            </button>
          ))}
        </div>
        )}

        <div className="flex items-center gap-2 px-3 py-2 mt-1.5 border-t border-bone-95">
          {engine === "v5" ? (
          <div className="flex items-center gap-0.5 text-2xs text-bone-80">
            <span className="mr-1">Variants:</span>
            {VARIANT_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setVariantCount(n)}
                className={
                  "px-1.5 py-0.5 rounded text-2xs font-mono transition-colors " +
                  (n === variantCount ? "bg-accent text-white" : "text-bone-70 hover:bg-bone-98")
                }
              >
                {n}
              </button>
            ))}
          </div>
          ) : (
          <span className="text-2xs text-bone-80">One governed page; gates enforce what ships.</span>
          )}
          <span className="ml-auto hidden sm:flex items-center gap-1.5 text-2xs text-bone-80">
            <kbd className="font-mono bg-ink-1 border border-bone-95 px-1 py-0.5 rounded">↵</kbd>
            to generate
          </span>
          <button
            type="button"
            onClick={submit}
            disabled={!prompt.trim() || pending}
            className="btn-accent disabled:opacity-50 shrink-0"
          >
            {mutV7.isPending ? "Composing…" : mut.isPending ? "Starting…" : "Generate"}
          </button>
        </div>
        {engine === "v5" && (
        <ImageAttachments
          value={mediaAssets}
          onChange={setMediaAssets}
          onError={(text) => pushToast({ kind: "error", text })}
          disabled={pending}
        />
        )}
        <StyleRangeControls value={styleIntent} onChange={setStyleIntent} />
      </div>
    </div>
  );
}
