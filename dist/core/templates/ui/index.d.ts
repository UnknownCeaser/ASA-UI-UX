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
import type { LayoutStructure } from "../../design-system/types.js";
import type { UIContent, UIRegionKind, UIRegionTemplate } from "./types.js";
export type { UiTokens, UIContent, UIRegionKind, UIRegionTemplate, UIShellTemplate, UIFragment } from "./types.js";
export { deriveUiTokens } from "./tokens.js";
export { deriveUIContent } from "./content.js";
export { UI_SHELLS, pickUIShell } from "./shells.js";
export declare const UI_REGIONS: readonly UIRegionTemplate[];
export declare function getUIRegion(kind: UIRegionKind): UIRegionTemplate;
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
export interface RenderUIPageResult {
    html: string;
    shellId: string;
    regionId: string;
}
/** Compose shell × region × identity into one self-contained document. Pure. */
export declare function renderUIPage(ds: DesignSystem, opts?: RenderUIPageOptions): RenderUIPageResult;
/** Every shell × region combination — the fan-out enumerates this for UI-mode variety. */
export declare function uiTemplateCombos(): {
    shellVariant: number;
    region: UIRegionKind;
}[];
//# sourceMappingURL=index.d.ts.map