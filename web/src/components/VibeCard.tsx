import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ConfirmDialog } from "./dialogs";
import { DesignPreviewIframe } from "./DesignPreviewIframe";
import { designFileUrl, deleteDesign, forkDesign } from "@/api/designs";
import { commitFromVibe } from "@/api/workbench";
import { useStore, type VibeState } from "@/state/store";
import { cn } from "@/lib/cn";
import { AlertCircle, Frame, GitCompareArrows, Info, LayoutTemplate, Loader2, Palette, Pipette, Paintbrush, Shuffle, Trash2, X, Zap } from "lucide-react";

interface Props {
  state: VibeState;
  // when set, clicking a `complete` vibe navigates to refinement
  jobId: string;
  /** This vibe's index within the run — lets delete drop it from the feed. */
  vibeIndex?: number;
  /** Style-Dropper (feed): the vibeId currently picked as the style source, if any. */
  styleSourceId?: string | null;
  /** Bumped to cache-bust the preview after this vibe is re-skinned. */
  version?: number;
  onPickSource?: (vibeId: string) => void;
  onApplyStyle?: (vibeId: string) => void;
}

/** The remix directions appended to the run prompt when forking off a card. */
const REMIX: { key: string; label: string; icon: typeof Palette; direction: string }[] = [
  { key: "color", label: "Remix colors", icon: Palette, direction: "Remix of the previous take: keep the same product and overall layout concept, but choose a RADICALLY different colour palette and mood." },
  { key: "layout", label: "Remix layout", icon: LayoutTemplate, direction: "Remix of the previous take: keep a similar mood and palette temperature, but re-imagine the page structure and LAYOUT entirely." },
  { key: "slight", label: "Vary slightly", icon: Shuffle, direction: "A close variation of the previous take — same spirit and archetype family, the same layout concept refined with small, deliberate differences." },
  { key: "wild", label: "Vary wildly", icon: Zap, direction: "A wildly different interpretation of the same brief — different archetype energy, different mood. Surprise me." },
];

export function VibeCard({ state, jobId, vibeIndex, styleSourceId, version, onPickSource, onApplyStyle }: Props) {
  const navigate = useNavigate();
  const pushToast = useStore((s) => s.pushToast);
  const upsertRun = useStore((s) => s.upsertRun);
  const removeVibe = useStore((s) => s.removeVibe);
  const runPrompt = useStore((s) => s.runs.get(jobId)?.prompt ?? "");
  const [committing, setCommitting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [describeOpen, setDescribeOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const archetypeName = state.kind === "complete" ? state.vibe.archetypeName : state.kind === "queued" || state.kind === "composing" ? state.selection.archetypeName : state.selection?.archetypeName ?? "Error";
  const reasoning =
    state.kind === "complete"
      ? state.vibe.fitReasoning
      : state.kind === "queued" || state.kind === "composing"
        ? state.selection.reasoning
        : state.selection?.reasoning;

  if (state.kind === "complete") {
    // Click-in COMMITS the identity: turn this vibe into a persistent workbench
    // (resolves the design system, seeds page 0, kicks off bench asset gen) and
    // open it. Replaces v4's direct hop to refinement.
    const vibeId = state.vibe.vibeId;
    // Cache-bust the preview on EITHER a style-drop (route-local `version`) or a late logo swap
    // (`assetVersion`, bumped from the SSE vibe_asset_update).
    const effectiveVersion = (version ?? 0) + (state.assetVersion ?? 0);
    async function openWorkbench() {
      if (committing) return;
      setCommitting(true);
      try {
        const { systemId } = await commitFromVibe(vibeId);
        navigate(`/w/${systemId}`);
      } catch (err) {
        setCommitting(false);
        pushToast({ kind: "error", text: err instanceof Error ? err.message : "Could not open workbench" });
      }
    }

    async function handleDelete() {
      if (busy) return;
      setBusy("delete");
      try {
        await deleteDesign(vibeId);
        setConfirmOpen(false);
        if (vibeIndex !== undefined) removeVibe(jobId, vibeIndex);
        pushToast({ kind: "success", text: "Vibe deleted" });
      } catch (err) {
        setBusy(null);
        setConfirmOpen(false);
        pushToast({ kind: "error", text: err instanceof Error ? err.message : "Delete failed" });
      }
    }

    async function remix(key: string, direction: string, label: string) {
      if (busy) return;
      setBusy(key);
      try {
        const newPrompt = `${runPrompt}\n\n${direction}`.trim();
        const { jobId: forkJobId } = await forkDesign(vibeId, { newPrompt, variantCount: 1 });
        upsertRun({
          jobId: forkJobId,
          prompt: `${label} — ${runPrompt || "vibe"}`,
          variantCount: 1,
          createdAt: Date.now(),
          status: "starting",
          selections: [],
          vibes: new Map(),
        });
        navigate(`/g/${forkJobId}`);
      } catch (err) {
        pushToast({ kind: "error", text: err instanceof Error ? err.message : "Remix failed" });
      } finally {
        setBusy(null);
      }
    }

    return (
      <article
        className="group rounded-lg overflow-hidden border border-bone-95 bg-ink-2 transition-all cursor-pointer hover:border-accent hover:-translate-y-0.5 hover:shadow-soft"
        onClick={openWorkbench}
        aria-busy={committing}
      >
        <div className="relative">
          <ArchetypeBadge name={archetypeName} />
          {state.vibe.resolvedV7Style && (
            <span
              className="absolute left-2 top-9 z-20 chip bg-ink-0/80 text-bone-50 border border-bone-95 font-mono"
              title={Object.entries(state.vibe.resolvedV7Style.axes).map(([key, value]) => `${key}: ${value}`).join(" · ")}
            >
              {state.vibe.resolvedV7Style.registerId}
            </span>
          )}
          {/* Style-Dropper eyedropper — pick this vibe's identity as the source, or apply the
              selected source onto this one. stopPropagation so it doesn't trigger the card's commit. */}
          <div className="absolute top-2 right-2 z-20 flex gap-1" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              title={styleSourceId === vibeId ? "Style source (click to clear)" : "Use this identity as a style source"}
              onClick={() => onPickSource?.(vibeId)}
              className={cn(
                "chip border backdrop-blur-sm transition-colors",
                styleSourceId === vibeId
                  ? "bg-accent/90 text-ink-0 border-accent"
                  : "bg-ink-0/80 text-bone-50 border-bone-95 hover:border-accent",
              )}
            >
              <Pipette size={12} />
            </button>
            {styleSourceId && styleSourceId !== vibeId && (
              <button
                type="button"
                title="Apply the selected style to this vibe"
                onClick={() => onApplyStyle?.(vibeId)}
                className="chip bg-ink-0/80 text-bone-50 border border-bone-95 hover:border-accent backdrop-blur-sm"
              >
                <Paintbrush size={12} />
              </button>
            )}
          </div>

          {/* Hover actions. Left: canvas + delete. Right: the remix/vary cluster (forks a fresh
              1-vibe run off this design) + describe. pointer-events gated while invisible. */}
          <div
            className="absolute inset-x-2 bottom-2 z-20 flex items-end justify-between gap-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex gap-1">
              <button
                type="button"
                title="Open in the refinement canvas"
                onClick={() => navigate(`/d/${vibeId}`)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-bone-50 border border-bone-95 hover:border-accent hover:text-bone-30 backdrop-blur-sm transition-colors"
              >
                <Frame size={14} />
                <span>Canvas</span>
              </button>
              <button
                type="button"
                title="Compare the v6 and governed v7 results"
                onClick={() => navigate(`/compare/${vibeId}`)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-bone-50 border border-bone-95 hover:border-accent hover:text-bone-30 backdrop-blur-sm transition-colors"
              >
                <GitCompareArrows size={14} />
                <span>Compare v7</span>
              </button>
              <button
                type="button"
                title="Delete this vibe"
                onClick={() => setConfirmOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-red-300 border border-red-500/30 hover:border-red-400 hover:text-red-200 backdrop-blur-sm transition-colors"
              >
                <Trash2 size={14} />
                <span>{busy === "delete" ? "Deleting…" : "Delete"}</span>
              </button>
            </div>
            <ConfirmDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title="Delete this vibe?"
              description="The design is removed permanently — the file and its identity record go with it."
              busy={busy === "delete"}
              onConfirm={() => void handleDelete()}
            />
            <div className="flex flex-wrap justify-end gap-1">
              {REMIX.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  title={r.direction}
                  onClick={() => remix(r.key, r.direction, r.label)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-bone-50 border border-bone-95 hover:border-accent hover:text-bone-30 backdrop-blur-sm transition-colors"
                >
                  <r.icon size={14} />
                  <span>{busy === r.key ? "Forging…" : r.label}</span>
                </button>
              ))}
              <button
                type="button"
                title="Describe this vibe — archetype and reasoning"
                onClick={() => setDescribeOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-ink-0/80 text-bone-50 border border-bone-95 hover:border-accent hover:text-bone-30 backdrop-blur-sm transition-colors"
              >
                <Info size={14} />
                <span>Describe</span>
              </button>
            </div>
          </div>

          {/* Describe panel — the vibe, in its own words: archetype + selection reasoning. */}
          {describeOpen && (
            <div
              className="absolute inset-0 z-30 bg-ink-0/90 backdrop-blur-sm p-4 overflow-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="rune-label text-[9px] text-accent">{archetypeName}</p>
                  <h3 className="text-sm font-medium text-bone-50 mt-1">This vibe, described</h3>
                </div>
                <button
                  type="button"
                  aria-label="Close description"
                  onClick={() => setDescribeOpen(false)}
                  className="text-bone-70 hover:text-bone-50 p-1 rounded transition-colors"
                >
                  <X size={14} />
                </button>
              </div>
              <p className="text-xs text-bone-60 mt-3 leading-relaxed whitespace-pre-wrap">
                {reasoning || "No reasoning was recorded for this vibe."}
              </p>
            </div>
          )}

          {committing && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-ink-0/60 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-bone-50 text-xs">
                <Loader2 size={14} className="animate-spin" />
                <span>Committing identity…</span>
              </div>
            </div>
          )}
          <DesignPreviewIframe
            src={effectiveVersion ? `${designFileUrl(vibeId)}?v=${effectiveVersion}` : designFileUrl(vibeId)}
            title={archetypeName}
          />
        </div>
        <CardFooter name={archetypeName} reasoning={reasoning} />
      </article>
    );
  }

  if (state.kind === "error") {
    return (
      <article className="rounded-lg overflow-hidden border border-red-500/30 bg-red-500/5">
        <div className="aspect-[3/2] grid place-items-center p-6 text-center">
          <div>
            <AlertCircle className="text-red-300 mx-auto mb-2" size={20} />
            <p className="text-xs text-red-200">Composition failed</p>
            <p className="text-2xs text-bone-80 mt-1 leading-relaxed">{state.error}</p>
          </div>
        </div>
        <CardFooter name={archetypeName} reasoning={reasoning} muted />
      </article>
    );
  }

  // queued / composing
  return (
    <article className="rounded-lg overflow-hidden border border-bone-95 bg-ink-2/60">
      <div className="aspect-[3/2] relative bg-bone-98 grid place-items-center">
        <ArchetypeBadge name={archetypeName} />
        <div className="flex items-center gap-2 text-bone-80 text-xs">
          {state.kind === "composing" ? (
            <>
              <Loader2 size={12} className="animate-spin" />
              <span>Composing…</span>
            </>
          ) : (
            <span className="animate-pulse">Queued</span>
          )}
        </div>
      </div>
      <CardFooter name={archetypeName} reasoning={reasoning} muted />
    </article>
  );
}

function ArchetypeBadge({ name }: { name: string }) {
  return (
    <span
      className={cn(
        "absolute top-2 left-2 z-10 chip",
        "bg-ink-0/80 text-bone-50 border border-bone-95 backdrop-blur-sm"
      )}
    >
      {name}
    </span>
  );
}

function CardFooter({
  name,
  reasoning,
  muted,
}: {
  name: string;
  reasoning?: string;
  muted?: boolean;
}) {
  return (
    <div className="px-3 py-2.5 border-t border-bone-95">
      <p className={cn("text-xs font-medium truncate", muted ? "text-bone-70" : "text-bone-50")}>
        {name}
      </p>
      {reasoning && (
        <p className="text-2xs text-bone-80 mt-1 leading-relaxed line-clamp-2 group-hover:line-clamp-5 transition-[line-clamp]">
          {reasoning}
        </p>
      )}
    </div>
  );
}
