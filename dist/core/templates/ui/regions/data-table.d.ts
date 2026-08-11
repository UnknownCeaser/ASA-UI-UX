/**
 * DATA TABLE region — the workhorse admin surface: KPI strip, filter toolbar, dense table, pager.
 *
 * Authored purely against `var(--asa-*)` identity tokens + the derived UiTokens, so a warm-parchment
 * admin and a neon-void admin render the same markup with entirely different temperatures. Encodes
 * the states agents forget: hover row fills, toned badges, focus-visible rings, a disabled pager
 * button, tabular-nums on every data cell, and a REAL empty state when there are no rows.
 * Static HTML + CSS only — no JS, no external assets.
 */
import type { UIRegionTemplate } from "../types.js";
export declare const DATA_TABLE: UIRegionTemplate;
//# sourceMappingURL=data-table.d.ts.map