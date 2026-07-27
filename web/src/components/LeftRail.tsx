import { NavLink, useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listBoards, createBoard } from "@/api/boards";
import { queryKeys } from "@/state/queryClient";
import { selectRunsMap, sortRuns, useStore } from "@/state/store";
import { cn } from "@/lib/cn";
import { InputDialog } from "./dialogs";
import { Activity, FolderPlus, Layers, Library, Plus, Loader2, Settings, Users } from "lucide-react";
import { OrganizationSwitcher, UserButton, useUser } from "@clerk/react";

const CLERK_ENABLED = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

export function LeftRail() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const runsMap = useStore(selectRunsMap);
  const runs = useMemo(() => sortRuns(runsMap), [runsMap]);
  const pushToast = useStore((s) => s.pushToast);

  const { data: boards = [] } = useQuery({
    queryKey: queryKeys.boards,
    queryFn: listBoards,
  });

  const createBoardMut = useMutation({
    mutationFn: (name: string) => createBoard(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.boards }),
    onError: (e: Error) => pushToast({ kind: "error", text: e.message }),
  });

  const [boardDialogOpen, setBoardDialogOpen] = useState(false);
  function handleNewBoard() {
    setBoardDialogOpen(true);
  }

  return (
    <nav className="h-full flex flex-col p-3 gap-1 text-xs">
      <button
        type="button"
        onClick={() => navigate("/")}
        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-bone-98 transition-colors"
      >
        {/* the TREE3 palm emblem (svg-agent parametric recreation) — ASA's mark, straight on the
            coffee ground (mild desaturation keeps it from fighting the ember accents) */}
        <img src="/logo-tree3.svg" alt="ASA" className="w-14 h-14 saturate-[.8]" />
        <span className="font-display font-semibold text-2xl text-bone-50 leading-none">ASA</span>
      </button>

      <button
        type="button"
        onClick={() => navigate("/new")}
        className="mt-2 group flex items-center gap-2 px-2.5 py-2 rounded-md bg-accent text-white hover:bg-accent-hover transition-colors text-xs font-medium"
      >
        <span>New run</span>
        <kbd className="ml-auto text-2xs font-mono text-white/70 bg-white/15 px-1 py-0.5 rounded">⌘K</kbd>
      </button>

      {/* ─── Recent runs ─────────────────────────────────────────── */}
      {runs.length > 0 && (
        <Section label="Recent">
          {runs.map((r) => (
            <NavLink
              key={r.jobId}
              to={`/g/${r.jobId}`}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 px-2 py-1.5 rounded-md truncate transition-colors",
                  isActive
                    ? "bg-accent/15 text-bone-50"
                    : "text-bone-70 hover:text-bone-50 hover:bg-bone-98"
                )
              }
              title={r.prompt}
            >
              <RunStatusDot status={r.status} />
              <span className="truncate flex-1">{r.prompt || "Untitled run"}</span>
              <RunProgress run={r} />
            </NavLink>
          ))}
        </Section>
      )}

      {/* ─── Boards ─────────────────────────────────────────────── */}
      <Section
        label="Boards"
        action={
          <button
            type="button"
            onClick={handleNewBoard}
            className="text-bone-80 hover:text-bone-50 p-1 rounded transition-colors"
            title="New board"
          >
            <Plus size={12} />
          </button>
        }
      >
        {boards.length === 0 ? (
          <button
            type="button"
            onClick={handleNewBoard}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-bone-80 hover:text-bone-50 hover:bg-bone-98 transition-colors"
          >
            <FolderPlus size={12} />
            <span className="text-2xs">New board</span>
          </button>
        ) : (
          boards.map((b) => (
            <NavLink
              key={b.id}
              to={`/b/${b.id}`}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 px-2 py-1.5 rounded-md truncate transition-colors",
                  isActive
                    ? "bg-accent/15 text-bone-50"
                    : "text-bone-70 hover:text-bone-50 hover:bg-bone-98"
                )
              }
            >
              <Layers size={12} className="opacity-70" />
              <span className="truncate flex-1">{b.name}</span>
              {b.count !== undefined && <span className="text-2xs text-bone-80">{b.count}</span>}
            </NavLink>
          ))
        )}
      </Section>

      {/* ─── Library ──────────────────────────────────────────── */}
      <Section label="Browse">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors",
              isActive
                ? "bg-accent/15 text-bone-50"
                : "text-bone-70 hover:text-bone-50 hover:bg-bone-98"
            )
          }
        >
          <Library size={12} className="opacity-70" />
          <span>All designs</span>
        </NavLink>
        <NavLink
          to="/community"
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors",
              isActive
                ? "bg-accent/15 text-bone-50"
                : "text-bone-70 hover:text-bone-50 hover:bg-bone-98"
            )
          }
        >
          <Users size={12} className="opacity-70" />
          <span>Community</span>
        </NavLink>
        <NavLink
          to="/v7-operations"
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors",
              isActive ? "bg-accent/15 text-bone-50" : "text-bone-70 hover:text-bone-50 hover:bg-bone-98",
            )
          }
        >
          <Activity size={12} className="opacity-70" />
          <span>V7 operations</span>
        </NavLink>
      </Section>

      {/* ─── Profile ─────────────────────────────────────────────── */}
      <div className="mt-auto pt-3 border-t border-bone-95 flex items-center gap-2.5 px-1.5">
        {CLERK_ENABLED ? <ClerkProfile /> : <LocalProfile />}
        <button
          type="button"
          onClick={() => navigate("/settings")}
          title="Settings"
          aria-label="Settings"
          className="p-2 rounded-md text-bone-70 hover:text-bone-50 hover:bg-bone-98 transition-colors shrink-0"
        >
          <Settings size={15} />
        </button>
      </div>

      <InputDialog
        open={boardDialogOpen}
        onOpenChange={setBoardDialogOpen}
        title="New board"
        placeholder="Board name"
        onSubmit={(name) => createBoardMut.mutate(name)}
      />
    </nav>
  );
}

function ClerkProfile() {
  const { user } = useUser();
  return (
    <>
      <UserButton />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-bone-50 truncate">
          {user?.fullName || user?.primaryEmailAddress?.emailAddress || "ASA user"}
        </p>
        <OrganizationSwitcher
          hidePersonal={false}
          appearance={{
            elements: {
              rootBox: "max-w-full",
              organizationSwitcherTrigger: "p-0 text-bone-80 hover:text-bone-50",
              organizationPreviewTextContainer: "max-w-[145px]",
              organizationPreviewMainIdentifier: "text-2xs truncate",
              organizationPreviewSecondaryIdentifier: "hidden",
            },
          }}
        />
      </div>
    </>
  );
}

function LocalProfile() {
  return (
    <>
      <div className="w-9 h-9 rounded-full bg-accent/20 border border-accent/40 grid place-items-center text-accent text-xs font-semibold shrink-0">
        DEV
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-bone-50 truncate">Local development</p>
        <p className="text-2xs text-bone-80">Stub authentication</p>
      </div>
    </>
  );
}

function Section({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between px-2 mb-1">
        <span className="text-2xs font-semibold tracking-wider uppercase text-bone-80">{label}</span>
        {action}
      </div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function RunStatusDot({ status }: { status: string }) {
  if (status === "complete") return <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />;
  if (status === "error") return <div className="w-1.5 h-1.5 rounded-full bg-red-400" />;
  return <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />;
}

function RunProgress({ run }: { run: ReturnType<typeof sortRuns>[number] }) {
  if (run.status === "complete" || run.status === "error") return null;
  const total = run.variantCount;
  const done = Array.from(run.vibes.values()).filter((v) => v.kind === "complete" || v.kind === "error").length;
  return (
    <span className="text-2xs font-mono text-bone-80 flex items-center gap-1">
      <Loader2 size={10} className="animate-spin" />
      {done}/{total}
    </span>
  );
}
