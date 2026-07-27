import { PageHeader } from "@/components/PageHeader";
import { PromptDock } from "@/components/PromptDock";

/**
 * The New-run page — the Library blueprint, empty: same container, same header pattern, a bare
 * ground (the backdrop carries the page), and the PromptDock fixed at the bottom center. Enter
 * forges a run and the dock navigates to /g/:jobId, where the same layout fills with vibes.
 */
export function NewRunRoute() {
  return (
    <div className="p-6 min-h-full">
      <PageHeader title="New run" subtitle="Vibes land here as they forge." />

      <PromptDock />
    </div>
  );
}
