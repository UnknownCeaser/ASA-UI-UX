/**
 * ASA — UI SHELL templates: the app frames that wrap a rendered region fragment.
 *
 * A shell owns the page ground, navigation chrome, header and the responsive collapse; the region
 * (data table / settings form / master-detail) is embedded verbatim into the shell's content area.
 * Three genuinely different frames rotate by variant index (same discipline as `pickTemplate`):
 *
 *   0 "rail-admin"   — fixed 232px left nav rail + 56px header + scrollable content.
 *   1 "topbar-tabs"  — 64px topbar with underlined tabs + page-header band + centred column.
 *   2 "dual-pane"    — slim 64px spine (vertical-text nav) + content + 280px KPI inspector.
 *
 * Everything is authored against `var(--asa-*)` identity tokens plus concrete `UiTokens` values —
 * no other colours exist here, so any resolved DesignSystem re-themes these frames for free.
 * All class names are prefixed `uis-` (regions use `uir-`); output is static HTML + CSS, no JS.
 */
import type { UIShellTemplate } from "./types.js";
import type { NavModel } from "../../design-system/types.js";
export declare const UI_SHELLS: readonly UIShellTemplate[];
/** Pick a shell deterministically by variant index (modulo rotation, like `pickTemplate`). */
export declare function pickUIShell(variant: number): UIShellTemplate;
export declare function pickShellForStructure(navModel: NavModel | undefined, fallbackVariant: number): UIShellTemplate;
//# sourceMappingURL=shells.d.ts.map