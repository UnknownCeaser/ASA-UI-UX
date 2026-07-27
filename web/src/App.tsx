import { Routes, Route, Navigate } from "react-router-dom";
import { useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { Backdrop } from "@/components/Backdrop";
import { LibraryRoute } from "@/routes/LibraryRoute";
import { NewRunRoute } from "@/routes/NewRunRoute";
import { CommunityRoute } from "@/routes/CommunityRoute";
import { SettingsRoute } from "@/routes/SettingsRoute";
import { BoardRoute } from "@/routes/BoardRoute";
import { GenerationRoute } from "@/routes/GenerationRoute";
import { RefinementRoute } from "@/routes/RefinementRoute";
import { WorkbenchRoute } from "@/routes/WorkbenchRoute";
import { V7ComparisonRoute } from "@/routes/V7ComparisonRoute";
import { V7OperationsRoute } from "@/routes/V7OperationsRoute";
import { PromptModal } from "@/components/PromptModal";
import { ToastViewport } from "@/components/Toasts";
import { useStore } from "@/state/store";
import { getJson } from "@/api/client";
import type { HealthResponse } from "@/api/types";

export default function App() {
  const setPromptOpen = useStore((s) => s.setPromptOpen);
  const setHealth = useStore((s) => s.setHealth);
  const setOpenpencil = useStore((s) => s.setOpenpencil);

  // Global ⌘K — open the prompt modal.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPromptOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPromptOpen]);

  // Probe health periodically — drives the status dot.
  useEffect(() => {
    let cancelled = false;
    async function probe() {
      try {
        const h = await getJson<HealthResponse>("/health");
        if (cancelled) return;
        setHealth("ok");
        setOpenpencil({ enabled: !!h.openpencilEnabled, pwaUrl: h.openpencilPwaUrl ?? null });
      } catch {
        if (!cancelled) setHealth("down");
      }
    }
    void probe();
    const id = window.setInterval(probe, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [setHealth, setOpenpencil]);

  return (
    <>
      <Backdrop />
      <AppShell>
        <Routes>
          <Route path="/" element={<LibraryRoute />} />
          <Route path="/new" element={<NewRunRoute />} />
          <Route path="/community" element={<CommunityRoute />} />
          <Route path="/settings" element={<SettingsRoute />} />
          <Route path="/b/:boardId" element={<BoardRoute />} />
          <Route path="/g/:jobId" element={<GenerationRoute />} />
          <Route path="/w/:systemId" element={<WorkbenchRoute />} />
          <Route path="/d/:designId" element={<RefinementRoute />} />
          <Route path="/compare/:designId" element={<V7ComparisonRoute />} />
          <Route path="/v7-operations" element={<V7OperationsRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <PromptModal />
      <ToastViewport />
    </>
  );
}
