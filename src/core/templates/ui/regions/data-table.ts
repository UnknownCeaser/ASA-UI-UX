/**
 * DATA TABLE region — the workhorse admin surface: KPI strip, filter toolbar, dense table, pager.
 *
 * Authored purely against `var(--asa-*)` identity tokens + the derived UiTokens, so a warm-parchment
 * admin and a neon-void admin render the same markup with entirely different temperatures. Encodes
 * the states agents forget: hover row fills, toned badges, focus-visible rings, a disabled pager
 * button, tabular-nums on every data cell, and a REAL empty state when there are no rows.
 * Static HTML + CSS only — no JS, no external assets.
 */

import { esc } from "../../registry.js";
import type { UIContent, UIFragment, UIRegionTemplate, UITableCell, UITableColumn, UITone, UiTokens } from "../types.js";

// ─── Small pure helpers ──────────────────────────────────────────────────────────────────────────

const TONE_CLASS: Record<UITone, string> = {
  success: "uir-tone-success",
  warn: "uir-tone-warn",
  danger: "uir-tone-danger",
  muted: "uir-tone-muted",
};

const KIND_CLASS: Record<UITableColumn["kind"], string> = {
  text: "uir-c-text",
  number: "uir-c-number",
  badge: "uir-c-badge",
  date: "uir-c-date",
};

/** "Orders" → "Order" for the New-item button; leaves non-plural / -ss words alone. */
function singular(entity: string): string {
  return /s$/i.test(entity) && !/ss$/i.test(entity) ? entity.slice(0, -1) : entity;
}

function kpiStrip(content: UIContent): string {
  const cards = content.kpis
    .slice(0, 4)
    .map((k) => {
      const delta = k.delta
        ? `<span class="uir-kpi-delta ${TONE_CLASS[k.tone ?? "muted"]}">${esc(k.delta)}</span>`
        : "";
      return `<article class="uir-kpi"><span class="uir-kpi-label">${esc(k.label)}</span><span class="uir-kpi-line"><span class="uir-kpi-value">${esc(k.value)}</span>${delta}</span></article>`;
    })
    .join("");
  return cards ? `<section class="uir-kpis" aria-label="Key metrics">${cards}</section>` : "";
}

function toolbar(content: UIContent): string {
  const entity = esc(content.entity);
  const n = content.rows.length;
  // Filter chips read from the schema when it offers a badge/date column — "Status", "Placed" —
  // so the toolbar looks native to the domain instead of generic.
  const fromColumns = content.columns
    .filter((c, i) => i > 0 && (c.kind === "badge" || c.kind === "date"))
    .slice(0, 2)
    .map((c) => c.label);
  const filters = (fromColumns.length ? fromColumns : ["Status", "Owner"])
    .map(
      (label) =>
        `<button class="uir-btn" type="button">${esc(label)}<span class="uir-caret" aria-hidden="true">▾</span></button>`,
    )
    .join("");
  return `<div class="uir-toolbar">
<input class="uir-search" type="search" placeholder="Filter ${entity}…" aria-label="Filter ${entity}" />
${filters}
<span class="uir-count">${n} of ${n}</span>
</div>`;
}

function cellHtml(cell: UITableCell, kind: UITableColumn["kind"]): string {
  if (kind === "badge") {
    return `<span class="uir-badge ${TONE_CLASS[cell.tone ?? "muted"]}"><span class="uir-dot" aria-hidden="true"></span>${esc(cell.text)}</span>`;
  }
  return esc(cell.text);
}

function table(content: UIContent): string {
  const head = content.columns
    .map((c) => `<th class="uir-th ${KIND_CLASS[c.kind]}" scope="col">${esc(c.label)}</th>`)
    .join("");
  const body = content.rows
    .map((row) => {
      const cells = row
        .map((cell, j) => {
          const kind = content.columns[j]?.kind ?? "text";
          return `<td class="uir-td ${KIND_CLASS[kind]}">${cellHtml(cell, kind)}</td>`;
        })
        .join("");
      return `<tr class="uir-row">${cells}</tr>`;
    })
    .join("\n");
  const n = content.rows.length;
  return `<div class="uir-tablecard">
<div class="uir-scroll">
<table class="uir-table">
<thead><tr>${head}</tr></thead>
<tbody>
${body}
</tbody>
</table>
</div>
<div class="uir-foot">
<span class="uir-foot-count">Showing 1–${n}</span>
<div class="uir-foot-nav">
<button class="uir-btn uir-btn-sm" type="button" disabled>Prev</button>
<button class="uir-btn uir-btn-sm" type="button">Next</button>
</div>
</div>
</div>`;
}

function emptyState(content: UIContent): string {
  return `<div class="uir-empty">
<h2 class="uir-empty-title">${esc(content.emptyTitle)}</h2>
<p class="uir-empty-body">${esc(content.emptyBody)}</p>
<button class="uir-btn uir-btn-primary" type="button">New ${esc(singular(content.entity))}</button>
</div>`;
}

// ─── The region ──────────────────────────────────────────────────────────────────────────────────

export const DATA_TABLE: UIRegionTemplate = {
  id: "region-data-table",
  kind: "data-table",
  render(ui: UiTokens, content: UIContent): UIFragment {
    const hasRows = content.rows.length > 0;
    const html = `<section class="uir-datatable" aria-label="${esc(content.pageTitle)}">
${kpiStrip(content)}
${hasRows ? toolbar(content) : ""}
${hasRows ? table(content) : emptyState(content)}
</section>`;

    const css = `
.uir-datatable { display: grid; gap: var(--asa-space-lg); min-width: 0;
  font-family: var(--asa-typography-bodyFamily); color: var(--asa-color-fg); }

/* Semantic tones — chips/badges/dots colour themselves off these. */
.uir-tone-success { color: ${ui.success}; }
.uir-tone-warn { color: ${ui.warn}; }
.uir-tone-danger { color: ${ui.danger}; }
.uir-tone-muted { color: var(--asa-color-muted); }

/* KPI strip — 4-up → 2-up → 1-up. */
.uir-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--asa-space-md); }
.uir-kpi { display: flex; flex-direction: column; gap: var(--asa-space-xs); min-width: 0;
  padding: var(--asa-space-md) var(--asa-space-lg);
  background: var(--asa-color-surface); border: 1px solid ${ui.borderSubtle};
  border-radius: var(--asa-radius-md); }
.uir-kpi-label { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  text-transform: uppercase; letter-spacing: 0.08em; color: var(--asa-color-muted);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.uir-kpi-line { display: flex; align-items: baseline; gap: var(--asa-space-sm); }
.uir-kpi-value { font-size: var(--asa-typography-scale-xl); font-weight: var(--asa-typography-weightBold);
  font-variant-numeric: tabular-nums; line-height: 1.1; letter-spacing: -0.01em; }
.uir-kpi-delta { display: inline-flex; align-items: center; padding: 1px var(--asa-space-sm);
  border-radius: var(--asa-radius-sm); font-family: var(--asa-typography-monoFamily);
  font-size: var(--asa-typography-scale-xs); font-variant-numeric: tabular-nums;
  background: color-mix(in oklab, currentColor 12%, transparent); white-space: nowrap; }

/* Toolbar — search, filter chips, right-aligned count. */
.uir-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: var(--asa-space-sm); }
.uir-search { flex: 1 1 220px; min-width: 0; max-width: 340px; height: ${ui.controlH};
  padding: 0 var(--asa-space-md); font: inherit; font-size: var(--asa-typography-scale-sm);
  color: var(--asa-color-fg); background: var(--asa-color-surface);
  border: 1px solid ${ui.borderControl}; border-radius: var(--asa-radius-sm);
  transition: border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    box-shadow var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-search::placeholder { color: var(--asa-color-muted); }
.uir-search:focus-visible { outline: none; box-shadow: ${ui.focusRing}; }
.uir-count { margin-left: auto; font-family: var(--asa-typography-monoFamily);
  font-size: var(--asa-typography-scale-xs); letter-spacing: 0.08em;
  font-variant-numeric: tabular-nums; color: var(--asa-color-muted); white-space: nowrap; }

/* Buttons — ghost by default; primary is the accent block. */
.uir-btn { display: inline-flex; align-items: center; justify-content: center; gap: var(--asa-space-xs);
  height: ${ui.controlH}; padding: 0 var(--asa-space-md);
  font: inherit; font-size: var(--asa-typography-scale-sm); font-weight: var(--asa-typography-weightRegular);
  color: var(--asa-color-fg); background: transparent;
  border: 1px solid ${ui.borderControl}; border-radius: var(--asa-radius-sm);
  cursor: pointer; white-space: nowrap;
  transition: background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    box-shadow var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-btn:hover:not(:disabled) { background: ${ui.fillHover}; }
.uir-btn:focus-visible { outline: none; box-shadow: ${ui.focusRing}; }
.uir-btn:disabled { opacity: 0.45; cursor: default; }
.uir-btn-sm { height: ${ui.controlHSm}; padding: 0 var(--asa-space-sm); }
.uir-btn-primary { background: var(--asa-color-accent); border-color: var(--asa-color-accent);
  color: var(--asa-color-bg); font-weight: var(--asa-typography-weightBold); }
.uir-btn-primary:hover:not(:disabled) {
  background: color-mix(in oklab, var(--asa-color-accent) 86%, var(--asa-color-fg));
  border-color: color-mix(in oklab, var(--asa-color-accent) 86%, var(--asa-color-fg)); }
.uir-caret { font-size: 0.72em; color: var(--asa-color-muted); }

/* Table card — the wide table scrolls inside its own container, never the page. */
.uir-tablecard { min-width: 0; background: var(--asa-color-surface);
  border: 1px solid ${ui.borderSubtle}; border-radius: var(--asa-radius-lg); overflow: hidden; }
.uir-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
.uir-table { width: 100%; min-width: 640px; border-collapse: collapse;
  font-size: var(--asa-typography-scale-sm); }
.uir-th { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  font-weight: var(--asa-typography-weightRegular); text-transform: uppercase; letter-spacing: 0.08em;
  color: var(--asa-color-muted); text-align: left; white-space: nowrap;
  padding: var(--asa-space-sm) var(--asa-space-md); border-bottom: 1px solid ${ui.borderControl}; }
.uir-td { padding: var(--asa-space-sm) var(--asa-space-md); border-bottom: 1px solid ${ui.borderSubtle}; }
.uir-td:first-child { font-weight: 500; }
.uir-row:last-child .uir-td { border-bottom: 0; }
.uir-row { transition: background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-row:hover { background: ${ui.fillHover}; }
.uir-c-number { text-align: right; font-variant-numeric: tabular-nums; }
.uir-td.uir-c-date { color: var(--asa-color-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }

/* Toned badge pill — status dot + text. */
.uir-badge { display: inline-flex; align-items: center; gap: 6px; padding: 2px 10px;
  border-radius: 999px; font-size: var(--asa-typography-scale-xs); white-space: nowrap;
  background: color-mix(in oklab, currentColor 10%, transparent);
  border: 1px solid color-mix(in oklab, currentColor 26%, transparent); }
.uir-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; }

/* Footer — count left, pager right (Prev renders disabled). */
.uir-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--asa-space-sm);
  flex-wrap: wrap; padding: var(--asa-space-sm) var(--asa-space-md);
  border-top: 1px solid ${ui.borderSubtle}; }
.uir-foot-count { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  letter-spacing: 0.08em; font-variant-numeric: tabular-nums; color: var(--asa-color-muted); }
.uir-foot-nav { display: flex; gap: var(--asa-space-xs); }

/* Empty state — a real one: dashed panel, title, body, primary action. */
.uir-empty { display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; gap: var(--asa-space-sm);
  padding: var(--asa-space-2xl) var(--asa-space-lg);
  border: 1px dashed ${ui.borderControl}; border-radius: var(--asa-radius-lg); }
.uir-empty-title { margin: 0; font-family: var(--asa-typography-displayFamily);
  font-size: var(--asa-typography-scale-lg); font-weight: var(--asa-typography-weightBold);
  line-height: 1.2; }
.uir-empty-body { margin: 0; max-width: 44ch; color: var(--asa-color-muted);
  font-size: var(--asa-typography-scale-sm); line-height: 1.55; }
.uir-empty .uir-btn-primary { margin-top: var(--asa-space-sm); }

@media (max-width: 900px) {
  .uir-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 480px) {
  .uir-kpis { grid-template-columns: 1fr; }
  .uir-kpi { padding: var(--asa-space-md); }
  .uir-search { flex-basis: 100%; max-width: none; }
  .uir-foot { justify-content: center; }
  .uir-foot-count { flex-basis: 100%; text-align: center; }
}
`;
    return { html, css };
  },
};
