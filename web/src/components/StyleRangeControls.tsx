import type { StyleAxes, StyleIntent } from "@/api/generate";

const FAMILIES = [
  { id: "swiss-modernist", label: "Swiss Modernist", registers: [["basel-severe", "Basel severe"], ["zurich-constructive", "Zurich constructive"], ["corporate-international", "Corporate international"], ["contemporary-revival", "Contemporary revival"]] },
  { id: "brutalist-maximalist", label: "Brutalist Maximalist", registers: [["terminal", "Terminal"], ["newsprint", "Newsprint"], ["net-art", "Net-art"], ["swiss-gone-feral", "Swiss-gone-feral"]] },
  { id: "art-deco-luxe", label: "Art Deco Luxe", registers: [["gatsby-maximal", "Gatsby maximal"], ["streamline-moderne", "Streamline Moderne"], ["engraved-stationery", "Engraved stationery"], ["metropolis-noir", "Metropolis noir"]] },
  { id: "soft-organic", label: "Soft Organic", registers: [["nursery-quiet", "Nursery quiet"], ["aurora-electric", "Aurora electric"], ["lab-organic", "Lab organic"], ["toy-clay", "Toy clay"]] },
  { id: "cyberpunk-hud", label: "Cyberpunk HUD", registers: [["milspec-avionics", "Milspec avionics"], ["street-neon", "Street neon"], ["corporate-black-ice", "Corporate black ICE"], ["retro-terminal", "Retro terminal"]] },
  { id: "bauhaus-constructivist", label: "Bauhaus Constructivist", registers: [["dessau-workshop", "Dessau workshop"], ["agit-constructivist", "Agit-Constructivist"], ["bauhaus-swiss-inheritor", "Swiss inheritor"], ["bauhaus-stage", "Bauhaus stage"]] },
  { id: "data-editorial", label: "Data Editorial", registers: [["broadsheet-1982", "Broadsheet 1982"], ["terminal-desk", "Terminal desk"], ["scrollytelling-essay", "Scrollytelling essay"], ["swiss-annual-report", "Swiss annual report"]] },
  { id: "technical-blueprint", label: "Technical Blueprint", registers: [["patent-figure", "1910 patent figure"], ["aerospace-vellum", "1958 aerospace vellum"], ["instrument-spec", "Contemporary instrument spec"], ["naval-survey", "Naval and site survey"]] },
  { id: "solarpunk", label: "Solarpunk", registers: [["cathedral-glass", "Cathedral glass"], ["ghibli-pastoral", "Ghibli pastoral"], ["workshop-almanac", "Workshop almanac"], ["verdigris-industrial", "Verdigris industrial"]] },
  { id: "collage-motion", label: "Collage Motion", registers: [["1963-art-department", "1963 art department"], ["punk-zine", "Punk zine"], ["contemporary-studio", "Contemporary studio"], ["scrapbook-warm", "Scrapbook warm"]] },
  { id: "y2k-vaporwave", label: "Y2K Vaporwave", registers: [["corporate-1997", "Corporate 1997"], ["mall-goth-vaporwave", "Mall-goth vaporwave"], ["millennium-bug-chrome", "Millennium bug chrome"], ["geocities-maximalism", "GeoCities maximalism"]] },
  { id: "editorial-kinetic", label: "Editorial Kinetic", registers: [["broadsheet-motion", "Broadsheet motion"], ["riso-zine", "Riso zine"], ["data-essay-motion", "Data essay"], ["literary-quarterly", "Literary quarterly"]] },
  { id: "living-poster", label: "Living Poster", registers: [["bass-modernist", "Bass modernist"], ["a24-hushed", "A24 hushed"], ["trailer-house-maximal", "Trailer-house maximal"], ["archival-print", "Archival print"]] },
  { id: "fantasy-mythic", label: "Fantasy Mythic", registers: [["illuminated-manuscript", "Illuminated manuscript"], ["ember-gloom", "Ember gloom"], ["ink-cavern", "Ink cavern"], ["heroic-cartography", "Heroic cartography"]] },
  { id: "neubrutalism-pop", label: "Neubrutalism Pop", registers: [["candy-shop-maximal", "Candy-shop maximal"], ["riso-print-restrained", "Riso-print restrained"], ["corporate-punk", "Corporate punk"], ["toybox-rounded", "Toybox rounded"]] },
] as const;

const AXES: Array<{ key: keyof StyleAxes; label: string; values: readonly string[] }> = [
  { key: "density", label: "Density", values: ["airy", "balanced", "dense"] },
  { key: "ornament", label: "Ornament", values: ["none", "restrained", "expressive", "maximal"] },
  { key: "motion", label: "Motion", values: ["still", "subtle", "expressive"] },
  { key: "mediaMode", label: "Media", values: ["typographic", "geometric", "photographic", "illustrative", "data"] },
  { key: "typographyContrast", label: "Type contrast", values: ["restrained", "contrasted", "extreme"] },
  { key: "asymmetry", label: "Asymmetry", values: ["none", "controlled", "pronounced"] },
];

export function StyleRangeControls({ value, onChange }: { value: StyleIntent; onChange(value: StyleIntent): void }) {
  const family = FAMILIES.find((candidate) => candidate.id === value.archetypeId);
  const updateAxis = (key: keyof StyleAxes, next: string) => {
    const axes = { ...(value.axes ?? {}) } as Partial<StyleAxes>;
    if (!next) delete axes[key];
    else (axes as Record<string, string>)[key] = next;
    onChange({ ...value, ...(Object.keys(axes).length ? { axes } : { axes: undefined }) });
  };
  return (
    <details className="border-t border-bone-95 mt-2 px-3 py-2 text-2xs text-bone-70">
      <summary className="cursor-pointer select-none text-bone-60">Style range <span className="text-bone-80">— optional V7 direction</span></summary>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3">
        <label className="flex flex-col gap-1">
          <span>Archetype</span>
          <select className="bg-ink-1 border border-bone-95 rounded px-2 py-1" value={value.archetypeId ?? ""} onChange={(event) => onChange(event.target.value ? { archetypeId: event.target.value } : {})}>
            <option value="">Auto</option>
            {FAMILIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span>Preferred register</span>
          <select className="bg-ink-1 border border-bone-95 rounded px-2 py-1" disabled={!family} value={value.registerId ?? ""} onChange={(event) => onChange({ ...value, registerId: event.target.value || undefined })}>
            <option value="">Auto</option>
            {family?.registers.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {AXES.map((axis) => (
          <label key={axis.key} className="flex flex-col gap-1">
            <span>{axis.label}</span>
            <select className="bg-ink-1 border border-bone-95 rounded px-2 py-1" value={value.axes?.[axis.key] ?? ""} onChange={(event) => updateAxis(axis.key, event.target.value)}>
              <option value="">Auto</option>
              {axis.values.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        ))}
      </div>
    </details>
  );
}
