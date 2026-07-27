import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Menu } from "lucide-react";
import { LeftRail } from "./LeftRail";
import { useStore } from "@/state/store";
import { cn } from "@/lib/cn";

interface Props {
  children: ReactNode;
}

export function AppShell({ children }: Props) {
  // Mobile: the rail is an off-canvas drawer. Closes on scrim tap or any navigation.
  const [navOpen, setNavOpen] = useState(false);
  // Desktop: the rail is collapsible (persisted). The backdrop's rail offset follows via a
  // data attribute (globals.css keys the mosaic's left edge on it).
  const railHidden = useStore((s) => s.railHidden);
  const setRailHidden = useStore((s) => s.setRailHidden);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => setNavOpen(false), [pathname]);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-rail-hidden", railHidden);
  }, [railHidden]);

  return (
    <div
      className={cn(
        "h-full grid text-bone-50 grid-cols-1",
        !railHidden && "lg:[grid-template-columns:320px_1fr]",
      )}
    >
      {/* mobile-only hamburger */}
      <button
        type="button"
        onClick={() => setNavOpen(true)}
        aria-label="Open navigation"
        className="lg:hidden fixed top-3 right-3 z-40 surface rounded-md p-2 text-bone-50 shadow-lift"
      >
        <Menu size={16} />
      </button>
      {navOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/60" onClick={() => setNavOpen(false)} aria-hidden />
      )}

      {/* Collapsed rail: the brand floats on the backdrop (home link — the edge tab does the toggling). */}
      {railHidden && (
        <button
          type="button"
          onClick={() => navigate("/")}
          aria-label="Go to library"
          title="Library"
          className="hidden lg:flex fixed top-3 left-3 z-40 items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-ink-0/40 transition-colors"
        >
          {/* identical lockup to the rail brand — the logo must not change size when the rail hides */}
          <img src="/logo-tree3.svg" alt="" className="w-14 h-14 saturate-[.8] drop-shadow-[0_1px_10px_rgba(10,6,3,0.65)]" />
          <span className="font-display font-semibold text-2xl text-bone-50 leading-none drop-shadow-[0_1px_6px_rgba(10,6,3,0.85)]">
            ASA
          </span>
        </button>
      )}

      {/* The rail — a grid column on lg+ (collapsible), an off-canvas drawer below.
          ink-2 = the .surface tone (same ground as the prompt dock), so the chrome reads as one material. */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-[320px] border-r border-bone-95 bg-ink-2 overflow-hidden",
          "transition-transform duration-200 motion-reduce:transition-none",
          navOpen ? "translate-x-0" : "-translate-x-full",
          railHidden ? "lg:hidden" : "lg:static lg:z-auto lg:translate-x-0 lg:transition-none",
        )}
      >
        <LeftRail />
      </div>

      {/* Desktop rail toggle — a semicircular drawer-pull riding the rail's edge at mid-height. */}
      <button
        type="button"
        onClick={() => setRailHidden(!railHidden)}
        aria-label={railHidden ? "Show sidebar" : "Hide sidebar"}
        title={railHidden ? "Show sidebar" : "Hide sidebar"}
        className={cn(
          "hidden lg:flex fixed top-1/2 -translate-y-1/2 z-40 items-center justify-center",
          "w-5 h-16 rounded-r-full bg-ink-2 border border-l-0 border-bone-95",
          "text-bone-70 hover:text-bone-50 hover:bg-ink-3 transition-all duration-200",
          railHidden ? "left-0" : "left-[320px]",
        )}
      >
        {railHidden ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      <main className={cn("overflow-auto col-start-1 row-start-1", !railHidden && "lg:col-start-2")}>
        {children}
      </main>
    </div>
  );
}
