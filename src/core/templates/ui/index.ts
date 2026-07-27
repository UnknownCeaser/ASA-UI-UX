/**
 * UI templates entry point — compose a shell + region against a resolved identity into a
 * standalone HTML document. The zero-LLM "AI UI designer" render path:
 *
 *   resolveDesignSystem(archetype, …)      → identity tokens        (deterministic)
 *   deriveUiTokens(ds)                     → UI token subset        (deterministic)
 *   deriveUIContent(prompt, ds)            → domain data slots      (deterministic)
 *   shell.render(ui, content, region)      → app frame + region     ($0.00)
 */

import type { DesignSystem } from "../../design-system/types.js";
import { toCssVars } from "../../design-system/index.js";
import { esc } from "../registry.js";
import type { LayoutStructure, PaneTopology } from "../../design-system/types.js";
import { deriveUiTokens } from "./tokens.js";
import { deriveUIContent } from "./content.js";
import { UI_SHELLS, pickUIShell, pickShellForStructure } from "./shells.js";
import { DATA_TABLE } from "./regions/data-table.js";
import { SETTINGS_FORM } from "./regions/settings-form.js";
import { MASTER_DETAIL } from "./regions/master-detail.js";
import type { UIContent, UIRegionKind, UIRegionTemplate } from "./types.js";

export type { UiTokens, UIContent, UIRegionKind, UIRegionTemplate, UIShellTemplate, UIFragment } from "./types.js";
export { deriveUiTokens } from "./tokens.js";
export { deriveUIContent } from "./content.js";
export { UI_SHELLS, pickUIShell } from "./shells.js";

export const UI_REGIONS: readonly UIRegionTemplate[] = [DATA_TABLE, SETTINGS_FORM, MASTER_DETAIL];

export function getUIRegion(kind: UIRegionKind): UIRegionTemplate {
  const found = UI_REGIONS.find((r) => r.kind === kind);
  if (!found) throw new Error(`unknown UI region kind: ${kind}`);
  return found;
}

export interface RenderUIPageOptions {
  region?: UIRegionKind;
  shellVariant?: number;
  /** Drives deriveUIContent when `content` is not supplied. */
  prompt?: string;
  /** Explicit slots (a cheap copy pass) — overrides derivation. */
  content?: UIContent;
  /** The resolved layout grammar. When present it DRIVES the frame: navModel → shell,
   *  paneTopology → region; `region`/`shellVariant` become the fallback for enums with no UI
   *  equivalent (triptych/canvas, centered/none). This is how a layout remix changes the surface. */
  structure?: LayoutStructure;
}

/** paneTopology → the operable region that embodies it; unmapped topologies fall back to the combo. */
const TOPO_TO_REGION: Partial<Record<PaneTopology, UIRegionKind>> = {
  "master-detail": "master-detail",
  split: "master-detail",
  "modular-grid": "data-table",
  "single-column": "settings-form",
};

export interface RenderUIPageResult {
  html: string;
  shellId: string;
  regionId: string;
}

/** Compose shell × region × identity into one self-contained document. Pure. */
export function renderUIPage(ds: DesignSystem, opts: RenderUIPageOptions = {}): RenderUIPageResult {
  const ui = deriveUiTokens(ds);
  const content = opts.content ?? deriveUIContent(opts.prompt ?? ds.meta.name, ds);
  // The resolved layout grammar (when present) drives the frame; region/shellVariant are the fallback.
  const regionKind = (opts.structure && TOPO_TO_REGION[opts.structure.paneTopology]) ?? opts.region ?? "data-table";
  const region = getUIRegion(regionKind);
  const shell = opts.structure
    ? pickShellForStructure(opts.structure.navModel, opts.shellVariant ?? 0)
    : pickUIShell(opts.shellVariant ?? 0);
  const page = shell.render(ui, content, region.render(ui, content));

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(`${content.product} — ${content.pageTitle}`)}</title>
<style>
${toCssVars(ds, { selector: ":root" }).trim()}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
${page.css}
</style>
</head>
<body>
${page.html}
</body>
</html>
`;
  return { html, shellId: shell.id, regionId: region.id };
}

/** Every shell × region combination — the fan-out enumerates this for UI-mode variety. */
export function uiTemplateCombos(): { shellVariant: number; region: UIRegionKind }[] {
  return UI_SHELLS.flatMap((s) => UI_REGIONS.map((r) => ({ shellVariant: s.variant, region: r.kind })));
}
