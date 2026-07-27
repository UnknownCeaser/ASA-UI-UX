import * as Dialog from "@radix-ui/react-dialog";
import { useState, useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useStore } from "@/state/store";
import { startGeneration, type StyleIntent, type UploadedV7Image } from "@/api/generate";
import { explainServerError } from "@/lib/explainServerError";
import { StyleRangeControls } from "./StyleRangeControls";
import { ImageAttachments } from "./ImageAttachments";

const VARIANT_OPTIONS = [2, 3, 4, 6, 8];

/** A curated subset of colorMoods offered as a one-click palette SEED (Phase 6). null = no seed. */
const SEED_MOODS: { id: string; label: string }[] = [
  { id: "void-plus-neon", label: "Neon dark" },
  { id: "earth-riso", label: "Earthy" },
  { id: "swiss-signal", label: "Swiss" },
  { id: "pastel-aurora", label: "Pastel" },
  { id: "noir-gold", label: "Noir" },
  { id: "newsprint", label: "Newsprint" },
];

export function PromptModal() {
  const open = useStore((s) => s.promptOpen);
  const setOpen = useStore((s) => s.setPromptOpen);
  const upsertRun = useStore((s) => s.upsertRun);
  const pushToast = useStore((s) => s.pushToast);
  const navigate = useNavigate();

  const [prompt, setPrompt] = useState("");
  const [variantCount, setVariantCount] = useState(3);
  const [seedMood, setSeedMood] = useState<string | null>(null);
  const [styleIntent, setStyleIntent] = useState<StyleIntent>({});
  const [mediaAssets, setMediaAssets] = useState<UploadedV7Image[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      setPrompt("");
      setSeedMood(null);
      setStyleIntent({});
      setMediaAssets([]);
    }
  }, [open]);

  const genMut = useMutation({
    mutationFn: () =>
      startGeneration({
        prompt: prompt.trim(),
        variantCount,
        ...(seedMood ? { styleSeed: { colorMood: seedMood } } : {}),
        ...(Object.keys(styleIntent).length ? { styleIntent } : {}),
        ...(mediaAssets.length ? { mediaAssetIds: mediaAssets.map((asset) => asset.id) } : {}),
      }),
    onSuccess: ({ jobId }) => {
      upsertRun({
        jobId,
        prompt: prompt.trim(),
        variantCount,
        createdAt: Date.now(),
        status: "starting",
        selections: [],
        vibes: new Map(),
      });
      setOpen(false);
      navigate(`/g/${jobId}`);
    },
    onError: (e: Error) =>
      pushToast({ kind: "error", text: explainServerError(e.message) }),
  });

  function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!prompt.trim()) return;
    genMut.mutate();
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-ink-0/70 backdrop-blur-sm z-50 data-[state=open]:animate-slideUp" />
        <Dialog.Content className="fixed top-[18%] left-1/2 -translate-x-1/2 w-[640px] max-w-[calc(100vw-32px)] surface rounded-xl shadow-lift z-50 data-[state=open]:animate-slideUp">
          <Dialog.Title className="sr-only">Generate designs</Dialog.Title>
          <form onSubmit={handleSubmit} className="flex flex-col">
            <div className="flex items-start gap-3 px-4 pt-4">
              <textarea
                ref={inputRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder='Describe the UI you want — e.g. "headphone landing page, brutalist, no grid"'
                rows={3}
                className="flex-1 bg-transparent text-bone-50 placeholder-bone-80 resize-none focus:outline-none text-sm leading-relaxed pt-1"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 px-4 pt-3 text-2xs text-bone-80">
              <span>Palette seed:</span>
              <button
                type="button"
                onClick={() => setSeedMood(null)}
                className={
                  "px-2 py-1 rounded text-xs transition-colors " +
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
                    "px-2 py-1 rounded text-xs transition-colors " +
                    (seedMood === m.id ? "bg-accent text-white" : "text-bone-70 hover:bg-bone-98")
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 px-4 py-3 border-t border-bone-95 mt-3">
              <div className="flex items-center gap-1 text-2xs text-bone-80">
                <span>Variants:</span>
                {VARIANT_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setVariantCount(n)}
                    className={
                      "px-2 py-1 rounded text-xs font-mono transition-colors " +
                      (n === variantCount
                        ? "bg-accent text-white"
                        : "text-bone-70 hover:bg-bone-98")
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2 text-2xs text-bone-80">
                <kbd className="font-mono bg-ink-1 border border-bone-95 px-1 py-0.5 rounded">↵</kbd>
                <span>to generate</span>
                <kbd className="font-mono bg-ink-1 border border-bone-95 px-1 py-0.5 rounded ml-2">esc</kbd>
                <span>to close</span>
              </div>
              <button
                type="submit"
                disabled={!prompt.trim() || genMut.isPending}
                className="btn-accent disabled:opacity-50"
              >
                {genMut.isPending ? "Starting…" : "Generate"}
              </button>
            </div>
            <ImageAttachments
              value={mediaAssets}
              onChange={setMediaAssets}
              onError={(text) => pushToast({ kind: "error", text })}
              disabled={genMut.isPending}
            />
            <StyleRangeControls value={styleIntent} onChange={setStyleIntent} />
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
