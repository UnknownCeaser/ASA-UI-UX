import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { listDesigns } from "@/api/designs";
import { listBoards } from "@/api/boards";
import { queryKeys } from "@/state/queryClient";
import { DesignCard } from "@/components/DesignCard";

export function BoardRoute() {
  const { boardId } = useParams();
  const { data: designs = [], isLoading } = useQuery({
    queryKey: queryKeys.designs(boardId),
    queryFn: () => listDesigns(boardId),
    enabled: Boolean(boardId),
  });
  const { data: boards = [] } = useQuery({
    queryKey: queryKeys.boards,
    queryFn: listBoards,
  });
  const board = boards.find((b) => b.id === boardId);

  return (
    <div className="p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-bone-50">
          {board?.name ?? "Board"}
        </h1>
        <p className="text-xs text-bone-80 mt-1">
          {designs.length} design{designs.length === 1 ? "" : "s"}
        </p>
      </header>

      {isLoading ? (
        <p className="text-bone-80 text-xs">Loading…</p>
      ) : designs.length === 0 ? (
        <div className="grid place-items-center py-24 text-bone-80 text-xs">
          No designs in this board yet — save one from a card or the inspector.
        </div>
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
