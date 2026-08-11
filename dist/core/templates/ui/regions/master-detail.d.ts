/**
 * ASA UI region — MASTER-DETAIL.
 *
 * A 340px list pane (search + status-dotted rows) beside a flexible detail pane (title header with
 * ghost/primary actions, kicker'd prose sections, and a KPI key-value strip), divided by a hairline.
 * Stacks list-above-detail at ≤900px (the list gets its own scroll so the detail stays reachable).
 * Encodes the states agents forget: hover fills, the active row's accent edge, toned dots, focus
 * rings on every interactive element, and a real empty panel that replaces both panes.
 *
 * Pure render: static HTML + CSS against `var(--asa-*)` identity tokens and the derived UiTokens —
 * no JS, no external assets. All UIContent text is untrusted and escaped.
 */
import type { UIRegionTemplate } from "../types.js";
export declare const MASTER_DETAIL: UIRegionTemplate;
//# sourceMappingURL=master-detail.d.ts.map