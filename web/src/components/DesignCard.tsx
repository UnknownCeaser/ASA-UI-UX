import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Frame, GitFork, LayoutTemplate, Trash2 } from "lucide-react";
import { ConfirmDialog } from "./dialogs";
import { DesignPreviewIframe } from "./DesignPreviewIframe";
import type { Design } from "@/api/types";
import { designFileUrl, deleteDesign, forkDesign, remixLayout } from "@/api/designs";
import { useStore } from "@/state/store";

interface Props {
  design: Design;
}

export function DesignCard({ design }: Props) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pushToast = useStore((s) => s.pushToast);
  const upsertRun = useStore((s) => s.upsertRun);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const deleteMut = useMutation({
    mutationFn: () => deleteDesign(design.id),
    onSuccess: () => {
      setConfirmOpen(false);
      qc.invalidateQueries({ queryKey: ["designs"] });
      pushToast({ kind: "success", text: "Design deleted" });
    },
    onError: (e: Error) => {
      setConfirmOpen(false);
      pushToast({ kind: "error", text: e.message });
    },
  });

  const forkMut = useMutation({
    mutationFn: () => forkDesign(design.id, { variantCount: 4 }),
    onSuccess: ({ jobId }) => {
      upsertRun({
        jobId,
        prompt: design.prompt || "Forked run",
        variantCount: 4,
        createdAt: Date.now(),
        status: "starting",
        selections: [],
        vibes: new Map(),
      });
      navigate(`/g/${jobId}`);
    },
    onError: (e: Error) => pushToast({ kind: "error", text: e.message }),
  });

  // Deterministic layout remix — re-renders this identity at its next skeleton ($0, no LLM).
  const remixMut = useMutation({
    mutationFn: () => remixLayout(design.id),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["designs"] });
      pushToast(
        res.distinct
          ? { kind: "success", text: `Layout remixed → ${res.variantId}` }
          : { kind: "info", text: "That identity has no further distinct layout skeleton." },
      );
      navigate(`/d/${res.design.id}`);
    },
    onError: (e: Error) => pushToast({ kind: "error", text: e.message }),
  });

  return (
    <article
      className="group rounded-lg overflow-hidden border bg-ink-2 transition-all cursor-pointer border-bone-95 hover:border-bone-90 hover:-translate-y-0.5 hover:shadow-soft"
      onClick={() => navigate(`/d/${design.id}`)}
    >
      <div className="relative">
        <DesignPreviewIframe src={designFileUrl(design.id)} title={design.prompt || "design"} />
        {/* Hover-revealed actions — pointer-events gated so invisible buttons never steal clicks. */}
        <div
          className="absolute bottom-2 right-2 z-20 flex gap-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            title="Open in the refinement canvas"
            onClick={() => navigate(`/d/${design.id}`)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-bone-50 border border-bone-95 hover:border-accent hover:text-bone-30 backdrop-blur-sm transition-colors"
          >
            <Frame size={14} />
            <span>Canvas</span>
          </button>
          <button
            type="button"
            title="Fork as a new run (4 fresh takes on this prompt)"
            onClick={() => forkMut.mutate()}
            disabled={forkMut.isPending}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-bone-50 border border-bone-95 hover:border-accent hover:text-bone-30 backdrop-blur-sm transition-colors disabled:opacity-60"
          >
            <GitFork size={14} />
            <span>{forkMut.isPending ? "Forking…" : "Fork"}</span>
          </button>
          <button
            type="button"
            title="Remix the layout deterministically — re-render this identity at its next skeleton ($0, no LLM)"
            onClick={() => remixMut.mutate()}
            disabled={remixMut.isPending}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-bone-50 border border-bone-95 hover:border-accent hover:text-bone-30 backdrop-blur-sm transition-colors disabled:opacity-60"
          >
            <LayoutTemplate size={14} />
            <span>{remixMut.isPending ? "Remixing…" : "Remix layout"}</span>
          </button>
          <button
            type="button"
            title="Delete this design"
            onClick={() => setConfirmOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-red-300 border border-red-500/30 hover:border-red-400 hover:text-red-200 backdrop-blur-sm transition-colors"
          >
            <Trash2 size={14} />
            <span>Delete</span>
          </button>
        </div>
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Delete this design?"
          description={`"${design.prompt || "Untitled"}" is removed permanently — the file and its identity record go with it.`}
          busy={deleteMut.isPending}
          onConfirm={() => deleteMut.mutate()}
        />
      </div>
      <div className="px-3 py-2.5 border-t border-bone-95 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-bone-50 truncate">
            {design.prompt || "Untitled"}
          </p>
          <p className="text-2xs text-bone-80">
            {design.createdAt ? new Date(design.createdAt).toLocaleDateString() : ""}
          </p>
        </div>
        {design.archetypeName && (
          <span className="chip bg-bone-98 text-bone-70 border border-bone-95 shrink-0">
            {design.archetypeName}
          </span>
        )}
      </div>
    </article>
  );
}
