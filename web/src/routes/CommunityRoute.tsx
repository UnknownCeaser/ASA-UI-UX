import { PageHeader } from "@/components/PageHeader";

/**
 * Community — the Library blueprint for SHARED designs. No sharing backend yet: the page ships
 * the frame (header + grid ground + empty state) so the rail link, route and layout are real;
 * shared vibes will land in the same two-per-row grid the library uses.
 */
export function CommunityRoute() {
  return (
    <div className="p-6 min-h-full">
      <PageHeader title="Community" subtitle="Designs shared by other forgers." />

      <div className="grid place-items-center py-24">
        <div className="text-center max-w-sm">
          <h2 className="text-sm font-medium text-bone-50">Nothing shared yet</h2>
          <p className="text-xs text-bone-80 mt-2 leading-relaxed">
            When forgers publish their vibes, they land here — browse, fork and restyle them with
            your own identity.
          </p>
        </div>
      </div>
    </div>
  );
}
