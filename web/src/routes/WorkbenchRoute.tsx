import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addWorkbenchPage,
  applyAssetLens,
  applyWorkbenchStyle,
  editWorkbenchTokens,
  editWorkbenchTokensRaw,
  generateAsciiMotion,
  generateHero,
  generateIllustration,
  getWorkbench,
  listSystems,
  openPageOnCanvas,
  tokensExportUrl,
  workbenchPageFileUrl,
  assetUrl,
  type SystemSummary,
} from "@/api/workbench";
import type { Workbench, WorkbenchAsset, WorkbenchPageSummary, WorkbenchPalette } from "@/api/types";
import { DesignPreviewIframe } from "@/components/DesignPreviewIframe";
import { useStore } from "@/state/store";
import { ArrowLeft, Loader2, AlertCircle, Plus, Layout, Pipette, Download } from "lucide-react";

/** The structural tokens the workbench surfaces as editable (read off the committed ds). */
interface EditableTokens {
  radius: { sm: { value: number }; md: { value: number }; lg: { value: number } };
  grid: { columns: { value: number }; gutter: { value: number }; maxWidth: { value: number } };
  typography: { weightRegular: { weight: number }; weightBold: { weight: number } };
}

/**
 * Workbench — the persistent, identity-locked surface a vibe click-in opens.
 *
 * Phase 3 cut: a committed system with MULTIPLE pages — page 0 is the seed (the vibe), and "add
 * page" composes a new page CONSTRAINED to the same identity (same tokens + brief, reusing the
 * bespoke logo) so it reads as a sibling. The bench asset rail (the Sanji logo) fills in live —
 * polled while any asset is still `rendering`. Phase 4 swaps the preview for the OpenPencil canvas.
 */
export function WorkbenchRoute() {
  const { systemId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pagePrompt, setPagePrompt] = useState("");
  // Bumped after a token edit so the page iframes (whose URL is otherwise stable) reload.
  const [reloadNonce, setReloadNonce] = useState(0);
  const [viewMode, setViewMode] = useState<"canvas" | "preview">("canvas");
  const openpencil = useStore((s) => s.openpencil);

  const { data, isLoading, error } = useQuery<Workbench>({
    queryKey: ["workbench", systemId],
    queryFn: () => getWorkbench(systemId!),
    enabled: !!systemId,
    // Keep polling while a bench asset is still rendering, then stop.
    refetchInterval: (query) =>
      query.state.data?.assets.some((a) => a.status === "rendering") ? 1500 : false,
  });

  const addPage = useMutation({
    mutationFn: (prompt: string) => addWorkbenchPage(systemId!, prompt),
    onSuccess: async (page) => {
      setPagePrompt("");
      await queryClient.invalidateQueries({ queryKey: ["workbench", systemId] });
      setSelectedId(page.id); // jump to the new page once the refetch lands
    },
  });

  if (isLoading) {
    return (
      <div className="grid place-items-center py-20 text-bone-80 text-xs">
        <div className="flex items-center gap-2">
          <Loader2 size={14} className="animate-spin" />
          <span>Opening workbench…</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 text-bone-80 text-sm">
        Workbench not found.{" "}
        <button type="button" onClick={() => navigate("/")} className="underline">
          Back to library
        </button>
        .
      </div>
    );
  }

  const pages = [...data.pages].sort((a, b) => a.idx - b.idx);
  const selected = pages.find((p) => p.id === selectedId) ?? pages.find((p) => p.idx === 0) ?? pages[0];

  function submitPage(e: React.FormEvent) {
    e.preventDefault();
    const p = pagePrompt.trim();
    if (p && !addPage.isPending) addPage.mutate(p);
  }

  return (
    <div className="p-6">
      <header className="mb-6 flex items-start gap-3">
        <button type="button" onClick={() => navigate("/")} className="btn-ghost" title="Back to library">
          <ArrowLeft size={14} />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-medium text-bone-50 truncate">{data.prompt}</h1>
          <p className="text-xs text-bone-80 mt-0.5 flex items-center gap-2">
            <span className="chip bg-ink-0/80 text-bone-50 border border-bone-95">{data.archetypeId}</span>
            <span>committed identity · {pages.length} page{pages.length === 1 ? "" : "s"}</span>
          </p>
        </div>
      </header>

      {/* Page tabs */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {pages.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={
              "chip border transition-colors " +
              (p.id === selected?.id
                ? "bg-accent/15 text-accent border-accent"
                : "bg-ink-0/60 text-bone-70 border-bone-95 hover:text-bone-50")
            }
          >
            {p.title ?? (p.idx === 0 ? "Home" : `Page ${p.idx}`)}
          </button>
        ))}
      </div>

      <div className="grid gap-6" style={{ gridTemplateColumns: "minmax(0, 1fr) 320px" }}>
        {/* Selected page — edit on the embedded OpenPencil canvas, or see the live preview */}
        <section className="rounded-lg overflow-hidden border border-bone-95 bg-ink-2 flex flex-col">
          <div className="px-3 py-2 border-b border-bone-95 flex items-center gap-2">
            <div className="flex gap-1">
              <TabButton active={viewMode === "canvas"} onClick={() => setViewMode("canvas")}>
                Canvas
              </TabButton>
              <TabButton active={viewMode === "preview"} onClick={() => setViewMode("preview")}>
                Preview
              </TabButton>
            </div>
            <span className="ml-auto text-2xs text-bone-80 truncate">{selected?.title ?? "Home"}</span>
          </div>

          {viewMode === "canvas" ? (
            <CanvasPanel
              systemId={systemId!}
              page={selected}
              pwaUrl={openpencil.enabled ? openpencil.pwaUrl : null}
              onOpened={() => queryClient.invalidateQueries({ queryKey: ["workbench", systemId] })}
            />
          ) : selected && systemId ? (
            <DesignPreviewIframe
              key={`${selected.id}:${reloadNonce}`}
              src={`${workbenchPageFileUrl(systemId, selected.id)}?r=${reloadNonce}`}
              title={selected.title ?? "Home"}
            />
          ) : (
            <div className="aspect-[3/2] grid place-items-center text-bone-80 text-xs">No page yet</div>
          )}
        </section>

        {/* Right rail: add-page + bench assets */}
        <aside className="space-y-5">
          <div>
            <h2 className="text-xs font-medium text-bone-50 mb-2">Add a page</h2>
            <form onSubmit={submitPage} className="space-y-2">
              <textarea
                value={pagePrompt}
                onChange={(e) => setPagePrompt(e.target.value)}
                placeholder="e.g. an About page with the team and our story"
                rows={3}
                className="w-full resize-none rounded-md bg-ink-0/60 border border-bone-95 px-2.5 py-2 text-xs text-bone-50 placeholder:text-bone-80 focus:border-accent focus:outline-none"
                disabled={addPage.isPending}
              />
              <button
                type="submit"
                disabled={addPage.isPending || pagePrompt.trim() === ""}
                className="btn-ghost w-full justify-center gap-1.5 disabled:opacity-40"
              >
                {addPage.isPending ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                {addPage.isPending ? "Composing page…" : "Generate page"}
              </button>
              {addPage.isError && (
                <p className="text-2xs text-red-200">
                  {addPage.error instanceof Error ? addPage.error.message : "Could not add page"}
                </p>
              )}
            </form>
            <p className="text-2xs text-bone-80 mt-1.5 leading-relaxed">
              New pages inherit this identity — same palette, type, and logo.
            </p>
          </div>

          {systemId && (
            <PaletteEditor
              systemId={systemId}
              palette={data.palette}
              onApplied={async () => {
                await queryClient.invalidateQueries({ queryKey: ["workbench", systemId] });
                setReloadNonce((n) => n + 1); // force the page iframes to reload re-themed HTML
              }}
            />
          )}

          {systemId && (
            <TokensPanel
              systemId={systemId}
              tokens={(data.ds as { tokens: EditableTokens }).tokens}
              onApplied={async () => {
                await queryClient.invalidateQueries({ queryKey: ["workbench", systemId] });
                setReloadNonce((n) => n + 1); // re-theme the page iframes after a token edit
              }}
            />
          )}

          {systemId && (
            <StyleDropPanel
              systemId={systemId}
              onApplied={async () => {
                await queryClient.invalidateQueries({ queryKey: ["workbench", systemId] });
                setReloadNonce((n) => n + 1); // re-theme the page iframes after the drop
              }}
            />
          )}

          {systemId && (
            <HeroPanel
              systemId={systemId}
              asset={data.assets.find((a) => a.slot === "hero")}
              onGenerated={() => queryClient.invalidateQueries({ queryKey: ["workbench", systemId] })}
            />
          )}

          {systemId && (
            <AsciiMotionPanel
              systemId={systemId}
              asset={data.assets.find((a) => a.slot === "motion")}
              onGenerated={() => queryClient.invalidateQueries({ queryKey: ["workbench", systemId] })}
            />
          )}

          {systemId && (
            <IllustrationsPanel
              systemId={systemId}
              assets={data.assets}
              onGenerated={() => queryClient.invalidateQueries({ queryKey: ["workbench", systemId] })}
            />
          )}
        </aside>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "chip border transition-colors " +
        (active ? "bg-accent/15 text-accent border-accent" : "bg-ink-0/60 text-bone-70 border-bone-95 hover:text-bone-50")
      }
    >
      {children}
    </button>
  );
}

/**
 * The embedded OpenPencil canvas. When OpenPencil is configured + running, its PWA is iframed here so
 * the design is edited ON the canvas inside ASA; "Open on canvas" pushes the current page into the
 * connected app (and records its node id). When it isn't configured, a connect-state explains setup —
 * the Preview tab stays fully usable meanwhile.
 */
function CanvasPanel({
  systemId,
  page,
  pwaUrl,
  onOpened,
}: {
  systemId: string;
  page: WorkbenchPageSummary | undefined;
  pwaUrl: string | null;
  onOpened: () => void | Promise<void>;
}) {
  const pushToast = useStore((s) => s.pushToast);
  const open = useMutation({
    mutationFn: () => openPageOnCanvas(systemId, page!.id),
    onSuccess: async () => {
      await onOpened();
    },
    onError: (e) =>
      pushToast({ kind: "error", text: e instanceof Error ? e.message : "Could not open on canvas" }),
  });

  if (!pwaUrl) {
    return (
      <div className="aspect-[3/2] grid place-items-center text-center p-8">
        <div className="max-w-xs">
          <Layout className="mx-auto mb-2 text-bone-80" size={20} />
          <p className="text-xs text-bone-50">The canvas is turned off.</p>
          <p className="text-2xs text-bone-80 mt-1.5 leading-relaxed">
            OpenPencil is embedded in ASA — no install needed. Set{" "}
            <code className="font-mono">OPENPENCIL_ENABLED=true</code> (or remove the override) and restart the
            server to edit on the canvas. Use the Preview tab meanwhile.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="px-3 py-1.5 border-b border-bone-95 flex items-center gap-2">
        <button
          type="button"
          onClick={() => open.mutate()}
          disabled={!page || open.isPending}
          className="btn-ghost gap-1.5 disabled:opacity-40"
        >
          {open.isPending ? <Loader2 size={13} className="animate-spin" /> : <Layout size={13} />}
          {page?.docRef ? "Re-open on canvas" : "Open on canvas"}
        </button>
        {page?.docRef && <span className="text-2xs text-bone-80 truncate">on canvas · {page.docRef}</span>}
      </div>
      <iframe
        src={pwaUrl}
        title="OpenPencil canvas"
        className="w-full border-0 bg-white"
        style={{ height: 600 }}
        sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals allow-downloads"
      />
    </div>
  );
}

const PALETTE_SLOTS: { key: keyof WorkbenchPalette; label: string }[] = [
  { key: "bg", label: "Background" },
  { key: "fg", label: "Foreground" },
  { key: "accent", label: "Accent" },
  { key: "muted", label: "Muted" },
  { key: "surface", label: "Surface" },
];

/**
 * Palette editor — the live editability payoff. Change a colour token → the backend re-themes every
 * page for free (they read var(--asa-*)) and deterministically recolors the bespoke logo (no LLM).
 */
function PaletteEditor({
  systemId,
  palette,
  onApplied,
}: {
  systemId: string;
  palette: WorkbenchPalette;
  onApplied: () => void | Promise<void>;
}) {
  const [edits, setEdits] = useState<Partial<WorkbenchPalette>>({});

  const apply = useMutation({
    mutationFn: () => editWorkbenchTokens(systemId, edits),
    onSuccess: async () => {
      setEdits({});
      await onApplied();
    },
  });

  const dirty = Object.keys(edits).length > 0;

  return (
    <div>
      <h2 className="text-xs font-medium text-bone-50 mb-2">Palette</h2>
      <div className="space-y-1.5">
        {PALETTE_SLOTS.map(({ key, label }) => {
          const value = edits[key] ?? palette[key];
          return (
            <label key={key} className="flex items-center gap-2 text-2xs text-bone-70">
              <input
                type="color"
                value={value}
                onChange={(e) => setEdits((p) => ({ ...p, [key]: e.target.value }))}
                className="h-6 w-8 rounded border border-bone-95 bg-transparent p-0"
                disabled={apply.isPending}
              />
              <span className="flex-1">{label}</span>
              <span className="font-mono text-bone-80">{value}</span>
            </label>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => apply.mutate()}
        disabled={!dirty || apply.isPending}
        className="btn-ghost w-full justify-center gap-1.5 mt-2 disabled:opacity-40"
      >
        {apply.isPending ? <Loader2 size={13} className="animate-spin" /> : null}
        {apply.isPending ? "Re-theming…" : "Apply palette"}
      </button>
      {apply.isError && (
        <p className="text-2xs text-red-200 mt-1">
          {apply.error instanceof Error ? apply.error.message : "Could not apply palette"}
        </p>
      )}
      <p className="text-2xs text-bone-80 mt-1.5 leading-relaxed">
        Every page re-themes; vector illustrations recolor deterministically.
      </p>
    </div>
  );
}

/**
 * Design tokens — the surplus Variant can't match. Edit structural tokens BEYOND colour (radius,
 * grid, type weights): every page re-themes for free, and the full identity exports as W3C DTCG
 * (Figma / Style Dictionary / Tokens Studio). Colour lives in PaletteEditor; this is the rest.
 */
function TokensPanel({
  systemId,
  tokens,
  onApplied,
}: {
  systemId: string;
  tokens: EditableTokens;
  onApplied: () => void | Promise<void>;
}) {
  const [radius, setRadius] = useState({ sm: tokens.radius.sm.value, md: tokens.radius.md.value, lg: tokens.radius.lg.value });
  const [grid, setGrid] = useState({
    columns: tokens.grid.columns.value,
    gutter: tokens.grid.gutter.value,
    maxWidth: tokens.grid.maxWidth.value,
  });
  const [weights, setWeights] = useState({
    regular: tokens.typography.weightRegular.weight,
    bold: tokens.typography.weightBold.weight,
  });

  const radiusDirty =
    radius.sm !== tokens.radius.sm.value || radius.md !== tokens.radius.md.value || radius.lg !== tokens.radius.lg.value;
  const gridDirty =
    grid.columns !== tokens.grid.columns.value ||
    grid.gutter !== tokens.grid.gutter.value ||
    grid.maxWidth !== tokens.grid.maxWidth.value;
  const weightsDirty =
    weights.regular !== tokens.typography.weightRegular.weight || weights.bold !== tokens.typography.weightBold.weight;
  const dirty = radiusDirty || gridDirty || weightsDirty;

  const apply = useMutation({
    mutationFn: () => {
      // Only send CHANGED groups — a typography (weight) edit flags baked assets for regen, so don't
      // include it spuriously.
      const edit: Record<string, unknown> = {};
      if (radiusDirty)
        edit.radius = {
          sm: { kind: "dimension", value: radius.sm, unit: "px" },
          md: { kind: "dimension", value: radius.md, unit: "px" },
          lg: { kind: "dimension", value: radius.lg, unit: "px" },
        };
      if (gridDirty)
        edit.grid = {
          columns: { kind: "number", value: grid.columns },
          gutter: { kind: "dimension", value: grid.gutter, unit: "px" },
          maxWidth: { kind: "dimension", value: grid.maxWidth, unit: "px" },
        };
      if (weightsDirty)
        edit.typography = {
          weightRegular: { kind: "fontWeight", weight: weights.regular },
          weightBold: { kind: "fontWeight", weight: weights.bold },
        };
      return editWorkbenchTokensRaw(systemId, edit);
    },
    onSuccess: async () => {
      await onApplied();
    },
  });

  return (
    <div>
      <h2 className="text-xs font-medium text-bone-50 mb-2">Design tokens</h2>
      <div className="space-y-1.5">
        <NumRow label="Radius sm" value={radius.sm} onChange={(v) => setRadius((r) => ({ ...r, sm: v }))} />
        <NumRow label="Radius md" value={radius.md} onChange={(v) => setRadius((r) => ({ ...r, md: v }))} />
        <NumRow label="Radius lg" value={radius.lg} onChange={(v) => setRadius((r) => ({ ...r, lg: v }))} />
        <NumRow label="Grid columns" value={grid.columns} onChange={(v) => setGrid((g) => ({ ...g, columns: v }))} />
        <NumRow label="Grid gutter" value={grid.gutter} onChange={(v) => setGrid((g) => ({ ...g, gutter: v }))} />
        <NumRow label="Max width" value={grid.maxWidth} onChange={(v) => setGrid((g) => ({ ...g, maxWidth: v }))} />
        <NumRow label="Weight regular" value={weights.regular} onChange={(v) => setWeights((w) => ({ ...w, regular: v }))} />
        <NumRow label="Weight bold" value={weights.bold} onChange={(v) => setWeights((w) => ({ ...w, bold: v }))} />
      </div>
      <button
        type="button"
        onClick={() => apply.mutate()}
        disabled={!dirty || apply.isPending}
        className="btn-ghost w-full justify-center gap-1.5 mt-2 disabled:opacity-40"
      >
        {apply.isPending ? <Loader2 size={13} className="animate-spin" /> : null}
        {apply.isPending ? "Applying…" : "Apply tokens"}
      </button>
      {apply.isError && (
        <p className="text-2xs text-red-200 mt-1">
          {apply.error instanceof Error ? apply.error.message : "Could not apply tokens"}
        </p>
      )}
      <a href={tokensExportUrl(systemId)} download className="btn-ghost w-full justify-center gap-1.5 mt-2">
        <Download size={13} /> Export tokens (DTCG)
      </a>
      <p className="text-2xs text-bone-80 mt-1.5 leading-relaxed">
        Pages re-theme live. The full identity exports as W3C Design Tokens — import into Figma / Style Dictionary.
      </p>
    </div>
  );
}

function NumRow({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-2xs text-bone-70">
      <span className="flex-1">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-20 rounded border border-bone-95 bg-ink-0/60 px-1.5 py-1 text-2xs font-mono text-bone-50 focus:border-accent focus:outline-none"
      />
    </label>
  );
}

/**
 * Style Dropper (workbench surface) — transfer ANOTHER committed identity's tokens onto this system.
 * Pages re-theme for free; vector assets recolor deterministically (or flag for regen on a type
 * change). The lossless analogue of Variant's eyedropper, on real committed identities.
 */
function StyleDropPanel({
  systemId,
  onApplied,
}: {
  systemId: string;
  onApplied: () => void | Promise<void>;
}) {
  const pushToast = useStore((s) => s.pushToast);
  const [sourceId, setSourceId] = useState("");
  const { data: systems } = useQuery<SystemSummary[]>({
    queryKey: ["workbench-systems"],
    queryFn: () => listSystems(),
  });
  const options = (systems ?? []).filter((s) => s.id !== systemId);

  const apply = useMutation({
    mutationFn: () => applyWorkbenchStyle(systemId, sourceId),
    onSuccess: async () => {
      setSourceId("");
      await onApplied();
      pushToast({ kind: "success", text: "Identity applied" });
    },
    onError: (e) => pushToast({ kind: "error", text: e instanceof Error ? e.message : "Style drop failed" }),
  });

  return (
    <div>
      <h2 className="text-xs font-medium text-bone-50 mb-2">Style Dropper</h2>
      {options.length === 0 ? (
        <p className="text-2xs text-bone-80 leading-relaxed">
          Commit another identity to drop its look onto this one.
        </p>
      ) : (
        <>
          <select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className="w-full rounded-md bg-ink-0/60 border border-bone-95 px-2.5 py-2 text-xs text-bone-50 focus:border-accent focus:outline-none"
            disabled={apply.isPending}
          >
            <option value="">Pick a source identity…</option>
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {s.archetypeId} — {s.prompt.slice(0, 42)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => apply.mutate()}
            disabled={!sourceId || apply.isPending}
            className="btn-ghost w-full justify-center gap-1.5 mt-2 disabled:opacity-40"
          >
            {apply.isPending ? <Loader2 size={13} className="animate-spin" /> : <Pipette size={13} />}
            {apply.isPending ? "Applying identity…" : "Apply identity"}
          </button>
        </>
      )}
      <p className="text-2xs text-bone-80 mt-1.5 leading-relaxed">
        Transfers another system's palette + type onto this one. Pages re-theme; vector assets recolor
        (a type change flags them for regen).
      </p>
    </div>
  );
}

/** Lens — a cross-cutting optical post-effect (SVG filter) applied to a vector asset. */
function LensControl({
  systemId,
  slot,
  onApplied,
}: {
  systemId: string;
  slot: string;
  onApplied: () => void | Promise<void>;
}) {
  const pushToast = useStore((s) => s.pushToast);
  const apply = useMutation({
    mutationFn: (preset: "chroma" | "bloom" | "halo") => applyAssetLens(systemId, slot, preset),
    onSuccess: async () => {
      await onApplied();
    },
    onError: (e) => pushToast({ kind: "error", text: e instanceof Error ? e.message : "Lens failed" }),
  });
  return (
    <div className="mt-2 flex items-center gap-1.5">
      <span className="text-2xs text-bone-80">Lens:</span>
      {(["chroma", "bloom", "halo"] as const).map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => apply.mutate(p)}
          disabled={apply.isPending}
          className="chip border border-bone-95 text-bone-70 hover:text-bone-50 disabled:opacity-40"
        >
          {p}
        </button>
      ))}
    </div>
  );
}

/** ASCII motion — terminal/glitch text animation baked into a self-contained widget (deterministic). */
function AsciiMotionPanel({
  systemId,
  asset,
  onGenerated,
}: {
  systemId: string;
  asset: WorkbenchAsset | undefined;
  onGenerated: () => void | Promise<void>;
}) {
  const pushToast = useStore((s) => s.pushToast);
  const gen = useMutation({
    mutationFn: () => generateAsciiMotion(systemId),
    onSuccess: async () => {
      await onGenerated();
    },
    onError: (e) => pushToast({ kind: "error", text: e instanceof Error ? e.message : "Could not generate" }),
  });
  const status = asset?.status;
  return (
    <div>
      <h2 className="text-xs font-medium text-bone-50 mb-2">ASCII motion</h2>
      <div className="rounded-lg overflow-hidden border border-bone-95 bg-ink-2">
        {status === "ready" && asset?.renderedPath ? (
          <iframe
            src={assetUrl(asset.renderedPath)}
            title="ASCII motion"
            className="w-full border-0 bg-black"
            style={{ height: 120 }}
            sandbox="allow-scripts"
          />
        ) : (
          <div className="aspect-video grid place-items-center text-bone-80 text-2xs px-4 text-center">
            Terminal / glitch motion for this identity.
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => gen.mutate()}
        disabled={gen.isPending}
        className="btn-ghost w-full justify-center gap-1.5 mt-2 disabled:opacity-40"
      >
        {gen.isPending ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
        {status === "ready" ? "Regenerate ASCII" : "Generate ASCII motion"}
      </button>
    </div>
  );
}

/**
 * Hero — a Scopper cinemagraph baked into a self-contained, embeddable HTML widget. The "ready"
 * render is iframed directly (it's a standalone document: data-URI frames + a tiny canvas player).
 */
function HeroPanel({
  systemId,
  asset,
  onGenerated,
}: {
  systemId: string;
  asset: WorkbenchAsset | undefined;
  onGenerated: () => void | Promise<void>;
}) {
  const pushToast = useStore((s) => s.pushToast);
  const gen = useMutation({
    mutationFn: () => generateHero(systemId),
    onSuccess: async () => {
      await onGenerated();
    },
    onError: (e) => pushToast({ kind: "error", text: e instanceof Error ? e.message : "Could not generate hero" }),
  });

  const status = asset?.status;
  return (
    <div>
      <h2 className="text-xs font-medium text-bone-50 mb-2">Hero (cinemagraph)</h2>
      <div className="rounded-lg overflow-hidden border border-bone-95 bg-ink-2">
        {status === "ready" && asset?.renderedPath ? (
          <iframe
            src={assetUrl(asset.renderedPath)}
            title="Cinemagraph hero"
            className="w-full border-0 bg-black"
            style={{ height: 200 }}
            sandbox="allow-scripts"
          />
        ) : status === "error" ? (
          <div className="aspect-video grid place-items-center text-center p-4">
            <div>
              <AlertCircle className="text-red-300 mx-auto mb-2" size={18} />
              <p className="text-2xs text-red-200 leading-relaxed">{asset?.error ?? "Generation failed"}</p>
            </div>
          </div>
        ) : status === "rendering" ? (
          <div className="aspect-video grid place-items-center text-bone-80 text-xs">
            <div className="flex items-center gap-2">
              <Loader2 size={12} className="animate-spin" />
              <span>Rendering cinemagraph…</span>
            </div>
          </div>
        ) : (
          <div className="aspect-video grid place-items-center text-bone-80 text-2xs px-4 text-center">
            A self-contained animated hero, coherent with this identity.
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => gen.mutate()}
        disabled={gen.isPending || status === "rendering"}
        className="btn-ghost w-full justify-center gap-1.5 mt-2 disabled:opacity-40"
      >
        {gen.isPending || status === "rendering" ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
        {status === "ready" ? "Regenerate hero" : "Generate hero"}
      </button>
    </div>
  );
}

/**
 * Illustrations — a second bench generator (Picasso). Generate a vector illustration of any subject;
 * it adopts the system's palette + drawing style and recolors deterministically with the rest.
 */
function IllustrationsPanel({
  systemId,
  assets,
  onGenerated,
}: {
  systemId: string;
  assets: WorkbenchAsset[];
  onGenerated: () => void | Promise<void>;
}) {
  const [subject, setSubject] = useState("");
  const pushToast = useStore((s) => s.pushToast);

  const gen = useMutation({
    mutationFn: () => generateIllustration(systemId, subject.trim()),
    onSuccess: async () => {
      setSubject("");
      await onGenerated();
    },
    onError: (e) =>
      pushToast({ kind: "error", text: e instanceof Error ? e.message : "Could not generate illustration" }),
  });

  const illustrations = assets.filter((a) => a.slot.startsWith("illustration:"));

  return (
    <div>
      <h2 className="text-xs font-medium text-bone-50 mb-2">Illustrations</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (subject.trim() && !gen.isPending) gen.mutate();
        }}
        className="space-y-2"
      >
        <input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="e.g. a steaming teacup"
          className="w-full rounded-md bg-ink-0/60 border border-bone-95 px-2.5 py-2 text-xs text-bone-50 placeholder:text-bone-80 focus:border-accent focus:outline-none"
          disabled={gen.isPending}
        />
        <button
          type="submit"
          disabled={gen.isPending || subject.trim() === ""}
          className="btn-ghost w-full justify-center gap-1.5 disabled:opacity-40"
        >
          {gen.isPending ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
          {gen.isPending ? "Generating…" : "Generate illustration"}
        </button>
      </form>
      {illustrations.length > 0 && (
        <div className="space-y-3 mt-3">
          {illustrations.map((a) => (
            <div key={a.slot}>
              <AssetCard
                asset={a}
                label={a.slot.replace("illustration:", "").replace(/-/g, " ")}
                tool="Picasso"
              />
              {a.status === "ready" && <LensControl systemId={systemId} slot={a.slot} onApplied={onGenerated} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AssetCard({
  asset,
  label,
  tool,
}: {
  asset: WorkbenchAsset | undefined;
  label: string;
  tool: string;
}) {
  // No manifest row yet → the background job hasn't registered the slot.
  const status = asset?.status ?? "rendering";

  return (
    <article className="rounded-lg overflow-hidden border border-bone-95 bg-ink-2">
      <div className="aspect-square grid place-items-center bg-bone-98 p-6">
        {status === "ready" && asset?.renderedPath ? (
          <img src={assetUrl(asset.renderedPath)} alt={`${label} (${tool})`} className="max-w-full max-h-full" />
        ) : status === "error" ? (
          <div className="text-center">
            <AlertCircle className="text-red-300 mx-auto mb-2" size={18} />
            <p className="text-2xs text-red-200 leading-relaxed">{asset?.error ?? "Generation failed"}</p>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-bone-80 text-xs">
            <Loader2 size={12} className="animate-spin" />
            <span>Generating…</span>
          </div>
        )}
      </div>
      <div className="px-3 py-2.5 border-t border-bone-95">
        <p className="text-xs font-medium text-bone-50">{label}</p>
        <p className="text-2xs text-bone-80 mt-0.5">{tool} · {status}</p>
      </div>
    </article>
  );
}
