import type { ReactNode } from "react";
import { useStore } from "@/state/store";
import { cn } from "@/lib/cn";

/**
 * Route header on the sepia scrim — a warm gradient FIXED to the viewport top (it never moves,
 * not even during rubber-band overscroll); content scrolls beneath it. The band tracks the rail:
 * it starts after the 320px column on desktop and runs full-bleed when the rail is hidden or on
 * mobile. An in-flow spacer reserves the layout space the fixed element abandons.
 */
export function PageHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  const railHidden = useStore((s) => s.railHidden);
  return (
    <>
      <header
        className={cn(
          "asa-route-header fixed top-0 right-0 left-0 z-30 px-6 pt-6 pb-10 pointer-events-none",
          "bg-gradient-to-b from-[#4b3626]/95 via-[#4b3626]/55 to-transparent",
          !railHidden && "lg:left-[320px]",
        )}
      >
        <h1 className="text-xl font-semibold tracking-tight text-bone-50">{title}</h1>
        {subtitle && <p className="text-xs text-bone-50 mt-1">{subtitle}</p>}
      </header>
      {/* reserves the band's space in the scroll flow so content starts below the solid part */}
      <div className="h-24" aria-hidden />
    </>
  );
}
