import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { listDesigns } from "@/api/designs";
import { queryKeys } from "@/state/queryClient";
import { DesignCard } from "@/components/DesignCard";
import { PageHeader } from "@/components/PageHeader";

export function LibraryRoute() {
  const navigate = useNavigate();
  const { data: designs = [], isLoading } = useQuery({
    queryKey: queryKeys.designs(),
    queryFn: () => listDesigns(),
  });

  return (
    <div className="p-6">
      <PageHeader
        title="Library"
        subtitle={
          designs.length === 0
            ? "Saved designs and recent generations land here."
            : `${designs.length} design${designs.length === 1 ? "" : "s"}`
        }
      />

      {isLoading ? (
        <SkeletonGrid />
      ) : designs.length === 0 ? (
        <EmptyState onGenerate={() => navigate("/new")} />
      ) : (
        <div
          className="grid gap-4 grid-cols-1 md:grid-cols-2"
        >
          {designs.map((d) => (
            <DesignCard key={d.id} design={d} />
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState({ onGenerate }: { onGenerate: () => void }) {
  return (
    <div className="grid place-items-center py-24">
      <div className="text-center max-w-sm">
        <h2 className="text-sm font-medium text-bone-50">Nothing here yet</h2>
        <p className="text-xs text-bone-80 mt-2 leading-relaxed">
          Press <kbd className="font-mono bg-bone-98 border border-bone-95 px-1 py-0.5 rounded">⌘K</kbd> to
          describe a UI and ASA will compose multiple visually distinct vibes.
        </p>
        <button onClick={onGenerate} className="btn-accent mt-5">
          Start a run
        </button>
      </div>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div
      className="grid gap-4 grid-cols-1 md:grid-cols-2"
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="rounded-lg overflow-hidden border border-bone-95 bg-ink-2 animate-pulse"
        >
          <div className="aspect-[3/2] bg-bone-98" />
          <div className="px-3 py-3 space-y-2">
            <div className="h-3 w-3/4 bg-bone-95 rounded" />
            <div className="h-2 w-1/4 bg-bone-98 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}
