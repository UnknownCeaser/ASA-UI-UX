import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Clock3, GitCompareArrows, Loader2, RotateCcw, ShieldCheck, XCircle } from "lucide-react";
import { DesignPreviewIframe } from "@/components/DesignPreviewIframe";
import {
  getV7Comparison,
  getV7PreviewBlobUrl,
  publishV7Design,
  revertV7Design,
  type V7Comparison,
  type V7FindingView,
} from "@/api/v7";
import { useStore } from "@/state/store";

function score(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : value.toFixed(2);
}

function findingText(finding: string | V7FindingView): string {
  return typeof finding === "string" ? finding : finding.message ?? "Visual finding";
}

export function V7ComparisonRoute() {
  const { designId } = useParams();
  const navigate = useNavigate();
  const pushToast = useStore((state) => state.pushToast);
  const [comparison, setComparison] = useState<V7Comparison | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"publish" | "revert" | null>(null);
  const [previews, setPreviews] = useState<{ v6: string; v7: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!designId) return;
    try {
      setComparison(await getV7Comparison(designId));
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load v7 comparison");
    }
  }, [designId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (comparison?.state !== "pending") return;
    const timer = window.setInterval(() => void refresh(), 2_500);
    return () => window.clearInterval(timer);
  }, [comparison?.state, refresh]);

  useEffect(() => {
    if (!designId || comparison?.state !== "ready") return;
    let cancelled = false;
    let urls: string[] = [];
    Promise.all([getV7PreviewBlobUrl(designId, "v6"), getV7PreviewBlobUrl(designId, "v7")])
      .then(([v6, v7]) => {
        urls = [v6, v7];
        if (!cancelled) setPreviews({ v6, v7 });
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load previews");
      });
    return () => {
      cancelled = true;
      urls.forEach(URL.revokeObjectURL);
      setPreviews(null);
    };
  }, [comparison?.state, designId]);

  async function selectV7() {
    if (!designId) return;
    setBusy("publish");
    try {
      await publishV7Design(designId);
      await refresh();
      pushToast({ kind: "success", text: "v7 is now the active design" });
    } catch (reason) {
      pushToast({ kind: "error", text: reason instanceof Error ? reason.message : "Could not activate v7" });
    } finally {
      setBusy(null);
    }
  }

  async function revert() {
    if (!designId) return;
    setBusy("revert");
    try {
      await revertV7Design(designId);
      await refresh();
      pushToast({ kind: "success", text: "Restored the v6 design" });
    } catch (reason) {
      pushToast({ kind: "error", text: reason instanceof Error ? reason.message : "Could not restore v6" });
    } finally {
      setBusy(null);
    }
  }

  if (!designId) return null;

  return (
    <div className="min-h-full p-4 md:p-7 max-w-[1800px] mx-auto">
      <header className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div className="flex items-start gap-3">
          <button type="button" onClick={() => navigate(-1)} className="btn-ghost rounded-full mt-0.5" aria-label="Back">
            <ArrowLeft size={15} />
          </button>
          <div>
            <p className="rune-label text-[10px] text-accent flex items-center gap-1.5"><GitCompareArrows size={12} /> ASA v7 evaluation</p>
            <h1 className="font-display text-2xl text-bone-50 mt-1">v6 / v7 comparison</h1>
            <p className="text-xs text-bone-80 mt-1">The active source changes only through the governed distinctiveness gate.</p>
          </div>
        </div>
        {comparison?.state === "ready" && (
          <div className="flex items-center gap-2">
            <span className="chip border border-bone-95 text-bone-60">Active: {comparison.activeSource}</span>
            {comparison.activeSource === "v7" ? (
              <button type="button" className="btn-secondary flex items-center gap-2" disabled={!!busy} onClick={() => void revert()}>
                {busy === "revert" ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Restore v6
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary flex items-center gap-2"
                disabled={!!busy || !comparison.artifact.artistry.publishable}
                title={comparison.artifact.artistry.publishable ? "Activate this verified v7 artifact" : comparison.artifact.artistry.blockers.join(", ")}
                onClick={() => void selectV7()}
              >
                {busy === "publish" ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Use v7 result
              </button>
            )}
          </div>
        )}
      </header>

      {error && <div className="surface rounded-lg border border-red-500/30 p-4 text-sm text-red-200 mb-4">{error}</div>}

      {!comparison && !error && <div className="surface rounded-lg p-8 grid place-items-center"><Loader2 className="animate-spin text-accent" /></div>}

      {comparison?.state === "pending" && (
        <div className="surface rounded-lg p-10 text-center border border-bone-95">
          <Clock3 size={22} className="mx-auto text-accent animate-pulse" />
          <h2 className="font-display text-lg mt-3">v7 is still authoring and verifying</h2>
          <p className="text-xs text-bone-80 mt-2">This page will update when the shadow artifact is committed.</p>
        </div>
      )}

      {comparison?.state === "failed" && (
        <div className="surface rounded-lg p-8 border border-red-500/30">
          <div className="flex items-center gap-2 text-red-200"><XCircle size={17} /><h2 className="font-medium">v7 did not produce a publishable artifact</h2></div>
          <p className="text-xs text-bone-70 mt-3">{comparison.run?.failureReason ?? "No committed artifact was recorded."}</p>
          <p className="text-xs text-bone-80 mt-2">The v6 result remains active and untouched.</p>
        </div>
      )}

      {comparison?.state === "ready" && (
        <>
          <section className="grid xl:grid-cols-2 gap-4">
            {(["v6", "v7"] as const).map((version) => (
              <article key={version} className="surface rounded-lg overflow-hidden border border-bone-95">
                <div className="px-4 py-3 flex items-center justify-between border-b border-bone-95">
                  <div><span className="rune-label text-[10px] text-accent">{version}</span><p className="text-xs text-bone-70 mt-0.5">{version === "v6" ? "Legacy freeform generation" : "Contract-authored component runtime"}</p></div>
                  {comparison.activeSource === version && <span className="chip bg-accent/15 text-accent border border-accent/30">Active</span>}
                </div>
                {previews ? <DesignPreviewIframe src={previews[version]} title={`${version} design preview`} /> : <div className="aspect-[3/2] grid place-items-center"><Loader2 size={18} className="animate-spin text-accent" /></div>}
              </article>
            ))}
          </section>

          <section className="grid lg:grid-cols-[1.15fr_.85fr] gap-4 mt-4">
            <article className="surface rounded-lg border border-bone-95 p-5">
              <div className="flex items-center justify-between gap-3">
                <div><p className="rune-label text-[10px] text-accent">Distinctiveness gate</p><h2 className="font-display text-lg mt-1">Rendered evidence</h2></div>
                <span className={`chip border ${comparison.artifact.artistry.publishable ? "text-emerald-300 border-emerald-500/30" : "text-red-300 border-red-500/30"}`}>
                  {comparison.artifact.artistry.publishable ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {comparison.artifact.artistry.decision}
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-4">
                <Metric label="Static" value={`${comparison.artifact.artistry.static.score}/${comparison.artifact.artistry.static.minimumScore}`} />
                <Metric label="Verifier" value={score(comparison.artifact.artistry.rendered?.verifierScore)} />
                <Metric label="Signature" value={score(comparison.artifact.artistry.rendered?.signatureLegibilityScore)} />
                <Metric label="Genericity" value={score(comparison.artifact.artistry.rendered?.genericityScore)} />
                <Metric label="Distance" value={score(comparison.artifact.artistry.rendered?.minimumPairwiseDistance)} />
              </div>
              <div className="mt-5">
                <p className="text-xs font-medium text-bone-50">Findings</p>
                {comparison.artifact.artistry.rendered?.findings.length ? (
                  <ul className="mt-2 space-y-2">{comparison.artifact.artistry.rendered.findings.map((finding, index) => <li key={index} className="text-xs text-bone-70 border-l border-bone-95 pl-3">{findingText(finding)}</li>)}</ul>
                ) : <p className="text-xs text-bone-80 mt-2">No rendered findings remain.</p>}
              </div>
            </article>

            <article className="surface rounded-lg border border-bone-95 p-5">
              <p className="rune-label text-[10px] text-accent">Run provenance</p>
              <h2 className="font-display text-lg mt-1">Cost, latency & repairs</h2>
              <dl className="grid grid-cols-2 gap-3 mt-4 text-xs">
                <Datum label="Latency" value={`${(comparison.run.latencyMs / 1000).toFixed(1)}s`} />
                <Datum label="Measured cost" value={comparison.run.costUsd === null ? "Not metered" : `$${comparison.run.costUsd.toFixed(4)}`} />
                <Datum label="Components" value={String(comparison.artifact.document.componentCount)} />
                <Datum label="Repair passes" value={String(comparison.artifact.artistry.repairs.length)} />
                <Datum label="Archetype" value={comparison.artifact.document.archetypeId} />
                <Datum label="Page kind" value={comparison.artifact.document.kind} />
              </dl>
              {comparison.artifact.artistry.repairs.length > 0 && <div className="mt-5 space-y-2">{comparison.artifact.artistry.repairs.map((repair) => <div key={repair.iteration} className="rounded-md border border-bone-95 p-3"><p className="text-xs text-bone-50">Repair {repair.iteration} · {repair.operationCount} operations</p><p className="text-2xs text-bone-80 mt-1">{repair.summary}</p></div>)}</div>}
            </article>
          </section>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md bg-ink-0/40 border border-bone-95 p-3"><dt className="text-2xs text-bone-80">{label}</dt><dd className="font-mono text-sm text-bone-50 mt-1">{value}</dd></div>;
}

function Datum({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-bone-80">{label}</dt><dd className="text-bone-50 mt-1 break-words">{value}</dd></div>;
}
