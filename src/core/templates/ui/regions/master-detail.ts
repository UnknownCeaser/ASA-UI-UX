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

import { esc } from "../../registry.js";
import type { UIContent, UIFragment, UIListItem, UIRegionTemplate, UITone, UiTokens } from "../types.js";

const toneClass = (tone: UITone | undefined): string => `uir-tone-${tone ?? "muted"}`;

function listRow(item: UIListItem): string {
  const active = item.active === true;
  return (
    `<a class="uir-md-row${active ? " uir-is-active" : ""}" href="#"${active ? ` aria-current="true"` : ""}>` +
    `<span class="uir-md-dot ${toneClass(item.tone)}" aria-hidden="true"></span>` +
    `<span class="uir-md-row-text">` +
    `<span class="uir-md-row-title">${esc(item.title)}</span>` +
    `<span class="uir-md-row-meta">${esc(item.meta)}</span>` +
    `</span></a>`
  );
}

function regionCss(ui: UiTokens): string {
  return `
.uir-md { display: grid; grid-template-columns: 340px minmax(0, 1fr); background: var(--asa-color-surface);
  border: 1px solid ${ui.borderSubtle}; border-radius: var(--asa-radius-lg); overflow: hidden;
  font-family: var(--asa-typography-bodyFamily); color: var(--asa-color-fg); }

/* ── List pane ── */
.uir-md-list { display: flex; flex-direction: column; min-width: 0; border-right: 1px solid ${ui.borderSubtle}; }
.uir-md-search { position: relative; padding: var(--asa-space-md); border-bottom: 1px solid ${ui.borderSubtle}; }
.uir-md-search-input { -webkit-appearance: none; appearance: none; width: 100%; height: ${ui.controlHSm};
  padding: 0 calc(var(--asa-space-lg) + var(--asa-space-md)) 0 var(--asa-space-sm);
  background: var(--asa-color-bg); color: var(--asa-color-fg);
  border: 1px solid ${ui.borderControl}; border-radius: var(--asa-radius-sm);
  font-family: var(--asa-typography-bodyFamily); font-size: var(--asa-typography-scale-xs);
  transition: border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-md-search-input::placeholder { color: var(--asa-color-muted); }
.uir-md-search-input:hover { border-color: var(--asa-color-muted); }
.uir-md-search-input:focus-visible { outline: none; box-shadow: ${ui.focusRing}; }
.uir-md-kbd { position: absolute; top: 50%; right: calc(var(--asa-space-md) + 7px); transform: translateY(-50%);
  font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs); line-height: 1;
  color: var(--asa-color-muted); border: 1px solid ${ui.borderSubtle}; border-radius: var(--asa-radius-sm);
  padding: 2px 6px; pointer-events: none; }

.uir-md-rows { display: flex; flex-direction: column; gap: 1px; padding: var(--asa-space-xs); }
.uir-md-row { display: flex; align-items: flex-start; gap: var(--asa-space-sm); min-width: 0;
  padding: var(--asa-space-sm) var(--asa-space-sm) var(--asa-space-sm) calc(var(--asa-space-sm) - 3px);
  border-left: 3px solid transparent; border-radius: var(--asa-radius-sm);
  text-decoration: none; color: inherit;
  transition: background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-md-row:hover { background: ${ui.fillHover}; }
.uir-md-row:focus-visible { outline: none; box-shadow: ${ui.focusRing}; }
.uir-md-row.uir-is-active { border-left-color: var(--asa-color-accent);
  background: color-mix(in oklab, var(--asa-color-accent) 9%, transparent); }
.uir-md-row-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.uir-md-row-title { font-size: var(--asa-typography-scale-sm); font-weight: 500; line-height: 1.35;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.uir-md-row-meta { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  color: var(--asa-color-muted); font-variant-numeric: tabular-nums;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.uir-md-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; }
.uir-tone-success { background: ${ui.success}; }
.uir-tone-warn { background: ${ui.warn}; }
.uir-tone-danger { background: ${ui.danger}; }
.uir-tone-muted { background: var(--asa-color-muted); }

/* ── Detail pane ── */
.uir-md-detail { min-width: 0; padding: var(--asa-space-xl); display: flex; flex-direction: column; gap: var(--asa-space-xl); }
.uir-md-head { display: flex; align-items: flex-start; justify-content: space-between;
  gap: var(--asa-space-md) var(--asa-space-lg); flex-wrap: wrap; }
.uir-md-head-text { flex: 1 1 16rem; min-width: 0; }
.uir-md-title { margin: 0; font-family: var(--asa-typography-displayFamily);
  font-weight: var(--asa-typography-weightBold); font-size: var(--asa-typography-scale-xl);
  line-height: 1.15; letter-spacing: -0.01em; overflow-wrap: break-word; text-wrap: balance; }
.uir-md-meta { margin: var(--asa-space-xs) 0 0; font-size: var(--asa-typography-scale-sm); color: var(--asa-color-muted); }
.uir-md-actions { display: flex; gap: var(--asa-space-sm); flex: none; }
.uir-md-btn { display: inline-flex; align-items: center; justify-content: center; height: ${ui.controlH};
  padding: 0 var(--asa-space-lg); border-radius: var(--asa-radius-md); text-decoration: none;
  font-family: var(--asa-typography-bodyFamily); font-size: var(--asa-typography-scale-sm);
  font-weight: var(--asa-typography-weightBold); white-space: nowrap;
  transition: background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-md-btn:focus-visible { outline: none; box-shadow: ${ui.focusRing}; }
.uir-md-btn-ghost { background: transparent; color: var(--asa-color-fg); border: 1px solid ${ui.borderControl}; }
.uir-md-btn-ghost:hover { background: ${ui.fillHover}; }
.uir-md-btn-primary { background: var(--asa-color-accent); color: var(--asa-color-bg); border: 1px solid transparent; }
.uir-md-btn-primary:hover { background: color-mix(in oklab, var(--asa-color-accent) 86%, var(--asa-color-fg)); }

.uir-md-sections { display: flex; flex-direction: column; gap: var(--asa-space-lg); }
.uir-md-kicker { margin: 0 0 var(--asa-space-xs); font-family: var(--asa-typography-monoFamily);
  font-size: var(--asa-typography-scale-xs); font-weight: var(--asa-typography-weightRegular);
  text-transform: uppercase; letter-spacing: 0.08em; color: var(--asa-color-muted); }
.uir-md-body { margin: 0; max-width: 65ch; font-size: var(--asa-typography-scale-sm); line-height: 1.6;
  color: color-mix(in oklab, var(--asa-color-fg) 84%, var(--asa-color-bg)); }

.uir-md-kv { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--asa-space-lg);
  margin: 0; padding: var(--asa-space-lg) 0 0; border-top: 1px solid ${ui.borderSubtle}; }
.uir-md-kv-item { min-width: 0; }
.uir-md-kv dt { margin: 0 0 var(--asa-space-xs); font-family: var(--asa-typography-monoFamily);
  font-size: var(--asa-typography-scale-xs); text-transform: uppercase; letter-spacing: 0.08em;
  color: var(--asa-color-muted); }
.uir-md-kv dd { margin: 0; font-size: var(--asa-typography-scale-lg); font-weight: var(--asa-typography-weightBold);
  font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ── Empty state (replaces both panes) ── */
.uir-md-empty { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center;
  text-align: center; padding: var(--asa-space-2xl) var(--asa-space-xl); }
.uir-md-empty-rule { width: 2.5rem; height: 3px; border-radius: 999px; background: var(--asa-color-accent);
  margin-bottom: var(--asa-space-md); }
.uir-md-empty-title { margin: 0; font-family: var(--asa-typography-displayFamily);
  font-weight: var(--asa-typography-weightBold); font-size: var(--asa-typography-scale-lg); }
.uir-md-empty-body { margin: var(--asa-space-sm) 0 0; max-width: 44ch; color: var(--asa-color-muted);
  font-size: var(--asa-typography-scale-sm); line-height: 1.55; }

/* ── Responsive ── */
@media (max-width: 900px) {
  .uir-md { grid-template-columns: minmax(0, 1fr); }
  .uir-md-list { border-right: 0; border-bottom: 1px solid ${ui.borderSubtle}; }
  .uir-md-rows { max-height: 320px; overflow-y: auto; }
}
@media (max-width: 480px) {
  .uir-md-detail { padding: var(--asa-space-lg) var(--asa-space-md); gap: var(--asa-space-lg); }
  .uir-md-head { flex-direction: column; align-items: stretch; }
  .uir-md-actions { width: 100%; }
  .uir-md-btn { flex: 1 1 0; }
  .uir-md-kv { grid-template-columns: minmax(0, 1fr); gap: var(--asa-space-sm); }
  .uir-md-kv-item { display: flex; align-items: baseline; justify-content: space-between; gap: var(--asa-space-md); }
  .uir-md-kv dt { margin: 0; }
}
`;
}

export const MASTER_DETAIL: UIRegionTemplate = {
  id: "region-master-detail",
  kind: "master-detail",
  render(ui: UiTokens, content: UIContent): UIFragment {
    const css = regionCss(ui);
    const entity = esc(content.entity);

    if (content.listItems.length === 0) {
      const html =
        `<section class="uir-md" aria-label="${entity}">` +
        `<div class="uir-md-empty">` +
        `<div class="uir-md-empty-rule" aria-hidden="true"></div>` +
        `<h2 class="uir-md-empty-title">${esc(content.emptyTitle)}</h2>` +
        `<p class="uir-md-empty-body">${esc(content.emptyBody)}</p>` +
        `</div></section>`;
      return { html, css };
    }

    const rows = content.listItems.map(listRow).join("\n");

    const sections = content.detail.sections
      .map(
        (s) =>
          `<section class="uir-md-sec"><h3 class="uir-md-kicker">${esc(s.title)}</h3>` +
          `<p class="uir-md-body">${esc(s.body)}</p></section>`,
      )
      .join("\n");

    const kvItems = content.kpis
      .slice(0, 3)
      .map((k) => `<div class="uir-md-kv-item"><dt>${esc(k.label)}</dt><dd>${esc(k.value)}</dd></div>`)
      .join("");

    const html = `<section class="uir-md" aria-label="${entity}">
<aside class="uir-md-list">
<div class="uir-md-search">
<input class="uir-md-search-input" type="search" placeholder="Search ${entity}…" aria-label="Search ${entity}" />
<span class="uir-md-kbd" aria-hidden="true">/</span>
</div>
<nav class="uir-md-rows" aria-label="${entity}">
${rows}
</nav>
</aside>
<article class="uir-md-detail">
<header class="uir-md-head">
<div class="uir-md-head-text">
<h2 class="uir-md-title">${esc(content.detail.title)}</h2>
<p class="uir-md-meta">${esc(content.detail.meta)}</p>
</div>
<div class="uir-md-actions">
<a class="uir-md-btn uir-md-btn-ghost" href="#">Edit</a>
<a class="uir-md-btn uir-md-btn-primary" href="#">Action</a>
</div>
</header>
${sections ? `<div class="uir-md-sections">\n${sections}\n</div>` : ""}
${kvItems ? `<dl class="uir-md-kv">${kvItems}</dl>` : ""}
</article>
</section>`;

    return { html, css };
  },
};
