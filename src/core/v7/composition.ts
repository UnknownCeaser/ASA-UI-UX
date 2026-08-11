/** Bounded renderer-neutral composition vocabulary. Values are tokens or normalized numeric ranges;
 * no CSS strings, units, selectors, breakpoints, or arbitrary properties cross the document boundary. */
export const V7_COMPOSITION_MODES = ["grid", "layer"] as const;
export const V7_COMPOSITION_GAPS = ["none", "xs", "sm", "md", "lg", "xl"] as const;
export const V7_COMPOSITION_OFFSETS = ["none", "xs", "sm", "md", "lg", "xl", "-xs", "-sm", "-md", "-lg", "-xl"] as const;
export const V7_COMPOSITION_CLIPS = ["none", "inset", "rounded", "ellipse", "diagonal-start", "diagonal-end"] as const;
export const V7_COMPOSITION_MASKS = ["none", "fade-start", "fade-end", "radial"] as const;
export type V7CompositionViewport = "narrow" | "medium" | "wide";

export interface V7CompositionOverride {
  mode?: (typeof V7_COMPOSITION_MODES)[number];
  tracks?: number[];
  gap?: (typeof V7_COMPOSITION_GAPS)[number];
  overlap?: { z?: number; x?: (typeof V7_COMPOSITION_OFFSETS)[number]; y?: (typeof V7_COMPOSITION_OFFSETS)[number] };
  transform?: { rotate?: number; scale?: number };
  clip?: (typeof V7_COMPOSITION_CLIPS)[number];
  mask?: (typeof V7_COMPOSITION_MASKS)[number];
}
export interface V7NodeComposition extends V7CompositionOverride {
  responsive?: Partial<Record<V7CompositionViewport, V7CompositionOverride>>;
}

export interface V7CompositionFinding { path: string; message: string; }
function auditOverride(value: V7CompositionOverride, path: string): V7CompositionFinding[] {
  const findings: V7CompositionFinding[] = [];
  if (value.mode === "grid" && (!value.tracks || value.tracks.length === 0)) findings.push({ path: `${path}/tracks`, message: "Grid composition requires bounded fraction tracks." });
  if (value.mode === "layer" && value.tracks) findings.push({ path: `${path}/tracks`, message: "Layer composition cannot also declare grid tracks." });
  if (value.tracks && value.tracks.reduce((sum, track) => sum + track, 0) > 24) findings.push({ path: `${path}/tracks`, message: "Composition track weight may not exceed 24." });
  return findings;
}
export function auditNodeComposition(value: V7NodeComposition): V7CompositionFinding[] {
  return [
    ...auditOverride(value, ""),
    ...Object.entries(value.responsive ?? {}).flatMap(([viewport, override]) => auditOverride(override, `/responsive/${viewport}`)),
  ];
}

const offsetCss = (value: string | undefined, axis: "X" | "Y") => {
  if (!value || value === "none") return undefined;
  const negative = value.startsWith("-"); const token = negative ? value.slice(1) : value;
  return `translate${axis}(${negative ? "-" : ""}var(--asa-space-${token}))`;
};
function declarations(value: V7CompositionOverride): string {
  const css: string[] = [];
  if (value.mode === "grid") { css.push("display:grid"); css.push(`grid-template-columns:${value.tracks!.map((track) => `${track}fr`).join(" ")}`); }
  if (value.mode === "layer") css.push("display:grid");
  if (value.gap && value.gap !== "none") css.push(`gap:var(--asa-space-${value.gap})`);
  else if (value.gap === "none") css.push("gap:0");
  if (value.overlap?.z !== undefined) css.push(`position:relative`, `z-index:${value.overlap.z}`);
  const transforms = [offsetCss(value.overlap?.x, "X"), offsetCss(value.overlap?.y, "Y"),
    value.transform?.rotate ? `rotate(${value.transform.rotate}deg)` : undefined,
    value.transform?.scale !== undefined && value.transform.scale !== 1 ? `scale(${value.transform.scale})` : undefined].filter(Boolean);
  if (transforms.length) css.push(`transform:${transforms.join(" ")}`);
  const clips: Record<string, string> = { inset: "inset(0)", rounded: "inset(0 round var(--asa-radius-lg))", ellipse: "ellipse(50% 50% at 50% 50%)",
    "diagonal-start": "polygon(8% 0,100% 0,92% 100%,0 100%)", "diagonal-end": "polygon(0 0,92% 0,100% 100%,8% 100%)" };
  if (value.clip && value.clip !== "none") css.push(`clip-path:${clips[value.clip]}`); else if (value.clip === "none") css.push("clip-path:none");
  const masks: Record<string, string> = { "fade-start": "linear-gradient(90deg,transparent,#000 18%)", "fade-end": "linear-gradient(90deg,#000 82%,transparent)", radial: "radial-gradient(ellipse at center,#000 58%,transparent 100%)" };
  if (value.mask && value.mask !== "none") css.push(`-webkit-mask-image:${masks[value.mask]}`, `mask-image:${masks[value.mask]}`);
  else if (value.mask === "none") css.push("-webkit-mask-image:none", "mask-image:none");
  return css.join(";");
}

interface V7CompositionRenderableNode {
  id: string;
  composition?: V7NodeComposition;
  slots: Readonly<Record<string, readonly V7CompositionRenderableNode[]>>;
}

export function renderNodeCompositionCss(nodes: readonly V7CompositionRenderableNode[]): string {
  const rules: string[] = [];
  const visit = (items: readonly V7CompositionRenderableNode[]) => {
    for (const node of items) {
      if (node.composition) {
        const selector = `#${node.id}`; const base = declarations(node.composition);
        if (base) rules.push(`${selector}{${base}}`);
        if (node.composition.mode === "layer") rules.push(`${selector}>*{grid-area:1/1}`);
        for (const [viewport, override] of Object.entries(node.composition.responsive ?? {})) {
          const media = viewport === "narrow" ? "(max-width:760px)" : viewport === "medium" ? "(min-width:761px) and (max-width:980px)" : "(min-width:981px)";
          const css = declarations(override); if (css) rules.push(`@media${media}{${selector}{${css}}${override.mode === "layer" ? `${selector}>*{grid-area:1/1}` : ""}}`);
        }
      }
      for (const children of Object.values(node.slots)) visit(children);
    }
  };
  visit(nodes); return rules.join("");
}
