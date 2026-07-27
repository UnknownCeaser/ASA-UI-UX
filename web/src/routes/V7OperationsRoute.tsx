import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, CheckCircle2, Clock3, Fingerprint, Loader2 } from "lucide-react";
import { getV7Telemetry } from "@/api/v7";
import { PageHeader } from "@/components/PageHeader";

function metric(value: number | null, digits = 1): string {
  return value === null ? "—" : value.toFixed(digits);
}

export function V7OperationsRoute() {
  const telemetry = useQuery({
    queryKey: ["v7-telemetry", 30],
    queryFn: () => getV7Telemetry(30, 25),
    refetchInterval: 30_000,
  });

  return (
    <div className="p-6 min-h-full max-w-[1500px] mx-auto">
      <PageHeader title="V7 operations" subtitle="Release-gate health, diversity, latency and cost for the last 30 days." />
      {telemetry.isLoading && <div className="surface rounded-lg p-12 grid place-items-center"><Loader2 className="animate-spin text-accent" /></div>}
      {telemetry.error && <div className="surface rounded-lg border border-red-500/30 p-4 text-sm text-red-200">{telemetry.error.message}</div>}
      {telemetry.data && <Operations data={telemetry.data} />}
    </div>
  );
}

function Operations({ data }: { data: Awaited<ReturnType<typeof getV7Telemetry>> }) {
  const acceptance = data.totals.runs ? data.totals.accepted / data.totals.runs * 100 : null;
  const failure = data.totals.runs ? data.totals.failed / data.totals.runs * 100 : null;
  return <div className="space-y-4">
    <section className="grid grid-cols-2 lg:grid-cols-6 gap-3">
      <Card label="Runs" value={String(data.totals.runs)} icon={<Activity size={14} />} />
      <Card label="Accepted" value={acceptance === null ? "—" : `${acceptance.toFixed(1)}%`} icon={<CheckCircle2 size={14} />} />
      <Card label="Failed" value={failure === null ? "—" : `${failure.toFixed(1)}%`} icon={<AlertTriangle size={14} />} />
      <Card label="Latency" value={data.averages.latencyMs === null ? "—" : `${(data.averages.latencyMs / 1000).toFixed(1)}s`} icon={<Clock3 size={14} />} />
      <Card label="Cost / run" value={data.averages.costUsd === null ? "—" : `$${data.averages.costUsd.toFixed(4)}`} note={`${data.costMeasuredRuns} metered`} />
      <Card label="Fingerprints" value={String(data.byArchetype.reduce((sum, row) => sum + row.uniqueFingerprints, 0))} icon={<Fingerprint size={14} />} />
    </section>

    <section className="grid xl:grid-cols-[1.2fr_.8fr] gap-4">
      <article className="surface rounded-lg border border-bone-95 p-5 overflow-x-auto">
        <h2 className="font-display text-lg text-bone-50">Archetype gate health</h2>
        <table className="w-full text-xs mt-4 min-w-[720px]">
          <thead className="text-left text-bone-80"><tr>{["Archetype", "Accepted", "Pending", "Verifier", "Signature", "Genericity", "Distance", "Diversity"].map((label) => <th key={label} className="pb-2 font-medium">{label}</th>)}</tr></thead>
          <tbody>{data.byArchetype.map((row) => <tr key={row.archetypeId} className="border-t border-bone-95 text-bone-60">
            <td className="py-3 text-bone-50">{row.archetypeId}</td><td>{row.accepted}/{row.candidates}</td><td>{row.pending}</td>
            <td>{metric(row.averageVerifierScore)}</td><td>{metric(row.averageSignatureLegibilityScore)}</td><td>{metric(row.averageGenericityScore)}</td>
            <td>{metric(row.averageMinimumPairwiseDistance, 2)}</td><td>{row.uniqueFingerprints}</td>
          </tr>)}</tbody>
        </table>
      </article>
      <article className="surface rounded-lg border border-bone-95 p-5">
        <h2 className="font-display text-lg text-bone-50">Component use</h2>
        <div className="mt-4 space-y-2 max-h-72 overflow-auto">{data.componentUsage.map((row) => <div key={`${row.component}-${row.componentVersion}`} className="flex items-center justify-between gap-3 border-b border-bone-95 pb-2 text-xs"><span className="text-bone-50">{row.component} <small className="text-bone-80">v{row.componentVersion}</small></span><span className="font-mono text-bone-70">{row.uses} uses / {row.runs} runs</span></div>)}</div>
      </article>
    </section>

    <section className="surface rounded-lg border border-bone-95 p-5 overflow-x-auto">
      <h2 className="font-display text-lg text-bone-50">Recent runs</h2>
      <table className="w-full text-xs mt-4 min-w-[760px]"><thead className="text-left text-bone-80"><tr>{["Run", "Outcome", "Decision", "Archetype", "Latency", "Cost", "Repairs", "Created"].map((label) => <th key={label} className="pb-2 font-medium">{label}</th>)}</tr></thead>
        <tbody>{data.recent.map((run) => <tr key={run.runId} className="border-t border-bone-95 text-bone-60"><td className="py-3 font-mono max-w-56 truncate" title={run.runId}>{run.runId}</td><td>{run.outcome}</td><td>{run.artistryDecision ?? "—"}</td><td>{run.archetypeId ?? "—"}</td><td>{(run.latencyMs / 1000).toFixed(1)}s</td><td>{run.costUsd === null ? "—" : `$${run.costUsd.toFixed(4)}`}</td><td>{run.repairCount}</td><td>{new Date(run.createdAt).toLocaleString()}</td></tr>)}</tbody>
      </table>
    </section>
  </div>;
}

function Card({ label, value, note, icon }: { label: string; value: string; note?: string; icon?: React.ReactNode }) {
  return <article className="surface rounded-lg border border-bone-95 p-4"><p className="text-2xs text-bone-80 flex items-center gap-1.5">{icon}{label}</p><p className="font-mono text-xl text-bone-50 mt-2">{value}</p>{note && <p className="text-2xs text-bone-80 mt-1">{note}</p>}</article>;
}
