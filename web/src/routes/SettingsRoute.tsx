import { PageHeader } from "@/components/PageHeader";

/**
 * Settings — the Library blueprint, frame-first (like Community): the page, route and rail entry
 * are real; the knobs land here as they grow (profile, providers, generation defaults).
 */
export function SettingsRoute() {
  return (
    <div className="p-6 min-h-full">
      <PageHeader title="Settings" subtitle="Profile, providers and generation defaults." />

      <div className="grid place-items-center py-24">
        <div className="text-center max-w-sm">
          <h2 className="text-sm font-medium text-bone-50">Nothing to tune yet</h2>
          <p className="text-xs text-bone-80 mt-2 leading-relaxed">
            Provider keys, generation defaults and your forger profile will live here.
          </p>
        </div>
      </div>
    </div>
  );
}
