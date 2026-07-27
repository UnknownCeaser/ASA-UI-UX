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

import { esc } from "../registry.js";
import type { UIContent, UIShellTemplate, UITone, UiTokens } from "./types.js";
import type { NavModel } from "../../design-system/types.js";

// ─── Shared render helpers ───────────────────────────────────────────────────────────────────────

/** Naive singular-ish form of the entity for the "New {entity}" primary action. */
function singularish(entity: string): string {
  const e = entity.trim();
  if (/ies$/i.test(e)) return e.replace(/ies$/i, "y");
  if (/(ses|xes|zes|ches|shes)$/i.test(e)) return e.replace(/es$/i, "");
  if (/s$/i.test(e) && !/ss$/i.test(e)) return e.replace(/s$/i, "");
  return e;
}

/** Map a semantic tone to its `uis-tone-*` class (colours live in the chrome CSS, not inline). */
const toneClass = (tone: UITone | undefined): string =>
  tone === "success" || tone === "warn" || tone === "danger" ? `uis-tone-${tone}` : "uis-tone-muted";

/** Breadcrumb trail — every crumb but the current page is a real (focusable) link. */
function crumbs(content: UIContent): string {
  if (content.breadcrumb.length === 0) return "";
  const sep = `<span class="uis-crumb-sep" aria-hidden="true">›</span>`;
  const items = content.breadcrumb.map((c, i) =>
    i === content.breadcrumb.length - 1
      ? `<span class="uis-crumb-here" aria-current="page">${esc(c)}</span>`
      : `<a class="uis-crumb" href="#">${esc(c)}</a>`,
  );
  return `<nav class="uis-crumbs" aria-label="Breadcrumb">${items.join(sep)}</nav>`;
}

/** Brand lockup: accent initial tile + product wordmark. */
function brand(content: UIContent): string {
  const initial = content.product.trim().charAt(0) || "•";
  return `<a class="uis-brand" href="#"><span class="uis-brand-tile" aria-hidden="true">${esc(initial)}</span><span class="uis-brand-name">${esc(content.product)}</span></a>`;
}

/** User chip — initials tile + name; `compact` collapses to the tile alone. */
function userChip(content: UIContent, compact = false): string {
  return `<button class="uis-user${compact ? " uis-user-compact" : ""}" type="button" aria-label="Account: ${esc(content.user.name)}">
<span class="uis-user-init" aria-hidden="true">${esc(content.user.initials)}</span>
<span class="uis-user-meta"><span class="uis-user-name">${esc(content.user.name)}</span><span class="uis-user-role">Account</span></span>
</button>`;
}

const navLinks = (content: UIContent, cls: string): string =>
  content.nav
    .map(
      (n) =>
        `<a class="${cls}${n.active ? " uis-active" : ""}" href="#"${n.active ? ` aria-current="page"` : ""}>${esc(n.label)}</a>`,
    )
    .join("");

const newButton = (content: UIContent): string =>
  `<button class="uis-btn" type="button">New ${esc(singularish(content.entity))}</button>`;

/**
 * Chrome CSS shared by all three shells — page ground, brand, buttons, user chip, breadcrumbs,
 * tone colours and the single focus-visible rule for every interactive `uis-` element.
 */
function chromeCss(ui: UiTokens): string {
  return `
[class^="uis-"], [class*=" uis-"] { box-sizing: border-box; }
.uis-root { min-height: 100vh; background: var(--asa-color-bg); color: var(--asa-color-fg);
  font-family: var(--asa-typography-bodyFamily); font-size: var(--asa-typography-scale-base);
  font-weight: var(--asa-typography-weightRegular); line-height: 1.5; -webkit-font-smoothing: antialiased; }
.uis-kicker { margin: 0; font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  text-transform: uppercase; letter-spacing: 0.08em; color: var(--asa-color-muted); }
.uis-brand { display: flex; align-items: center; gap: var(--asa-space-sm); flex: none;
  color: inherit; text-decoration: none; border-radius: var(--asa-radius-sm); }
.uis-brand-tile { width: 28px; height: 28px; flex: none; display: grid; place-items: center;
  border-radius: var(--asa-radius-sm); background: var(--asa-color-accent); color: var(--asa-color-bg);
  font-family: var(--asa-typography-displayFamily); font-weight: var(--asa-typography-weightBold);
  font-size: var(--asa-typography-scale-sm); }
.uis-brand-name { font-family: var(--asa-typography-displayFamily); font-weight: var(--asa-typography-weightBold);
  font-size: var(--asa-typography-scale-base); letter-spacing: -0.01em; white-space: nowrap; }
.uis-btn { display: inline-flex; align-items: center; justify-content: center; gap: var(--asa-space-xs);
  height: ${ui.controlH}; padding: 0 var(--asa-space-md); flex: none;
  border: 1px solid var(--asa-color-accent); border-radius: var(--asa-radius-md);
  background: var(--asa-color-accent); color: var(--asa-color-bg);
  font-family: var(--asa-typography-bodyFamily); font-size: var(--asa-typography-scale-sm);
  font-weight: var(--asa-typography-weightBold); white-space: nowrap; cursor: pointer;
  transition: box-shadow var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
              transform var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uis-btn:hover { box-shadow: inset 0 0 0 99px ${ui.fillHover}; }
.uis-btn:active { transform: translateY(1px); }
.uis-btn:disabled { opacity: 0.5; cursor: not-allowed; box-shadow: none; transform: none; }
.uis-user { display: flex; align-items: center; gap: var(--asa-space-sm); max-width: 100%;
  padding: var(--asa-space-xs); border: 1px solid transparent; border-radius: var(--asa-radius-md);
  background: transparent; color: inherit; font-family: inherit; text-align: left; cursor: pointer;
  transition: background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
              border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uis-user:hover { background-color: ${ui.fillHover}; border-color: ${ui.borderSubtle}; }
.uis-user-init { width: ${ui.controlHSm}; height: ${ui.controlHSm}; flex: none; display: grid; place-items: center;
  border-radius: var(--asa-radius-sm); background: ${ui.fillHover}; border: 1px solid ${ui.borderControl};
  font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs); letter-spacing: 0.08em; }
.uis-user-meta { display: flex; flex-direction: column; min-width: 0; }
.uis-user-name { font-size: var(--asa-typography-scale-sm); font-weight: var(--asa-typography-weightBold);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.uis-user-role { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  text-transform: uppercase; letter-spacing: 0.08em; color: var(--asa-color-muted); }
.uis-user-compact .uis-user-meta { display: none; }
.uis-crumbs { display: flex; align-items: center; flex-wrap: wrap; gap: var(--asa-space-xs); min-width: 0;
  font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  text-transform: uppercase; letter-spacing: 0.08em; }
.uis-crumb { color: var(--asa-color-muted); text-decoration: none; border-radius: var(--asa-radius-sm);
  transition: color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uis-crumb:hover { color: var(--asa-color-fg); }
.uis-crumb-sep { color: var(--asa-color-muted); opacity: 0.6; }
.uis-crumb-here { color: var(--asa-color-fg); }
.uis-tone-success { color: ${ui.success}; }
.uis-tone-warn { color: ${ui.warn}; }
.uis-tone-danger { color: ${ui.danger}; }
.uis-tone-muted { color: var(--asa-color-muted); }
.uis-region { min-width: 0; }
.uis-brand:focus-visible, .uis-btn:focus-visible, .uis-user:focus-visible, .uis-crumb:focus-visible,
.uis-nav-link:focus-visible, .uis-tab:focus-visible, .uis-spine-link:focus-visible {
  outline: none; box-shadow: ${ui.focusRing}; }
`;
}

// ─── Shell 0: rail-admin ─────────────────────────────────────────────────────────────────────────

const railAdmin: UIShellTemplate = {
  id: "rail-admin",
  variant: 0,
  render(ui, content, region) {
    const css = `${chromeCss(ui)}
.uis-root { display: grid; grid-template-columns: 232px minmax(0, 1fr); height: 100vh; }
.uis-rail { display: flex; flex-direction: column; gap: var(--asa-space-md); min-height: 0;
  padding: var(--asa-space-md); overflow-y: auto;
  background: var(--asa-color-surface); border-right: 1px solid ${ui.borderSubtle}; }
.uis-rail .uis-brand { padding: var(--asa-space-xs); }
.uis-rail-label { padding: 0 var(--asa-space-sm); margin-top: var(--asa-space-sm); }
.uis-rail-nav { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-height: 0; }
.uis-nav-link { display: flex; align-items: center; height: ${ui.controlH}; flex: none;
  padding: 0 var(--asa-space-sm); border-left: 2px solid transparent; border-radius: var(--asa-radius-sm);
  color: var(--asa-color-muted); text-decoration: none; font-size: var(--asa-typography-scale-sm);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  transition: background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
              color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
              border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uis-nav-link:hover { background-color: ${ui.fillHover}; color: var(--asa-color-fg); }
.uis-nav-link.uis-active { border-left-color: var(--asa-color-accent); background-color: ${ui.fillHover};
  color: var(--asa-color-fg); font-weight: var(--asa-typography-weightBold); }
.uis-rail .uis-user { margin-top: auto; flex: none; }
.uis-workspace { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.uis-header { flex: none; min-height: 56px; display: flex; align-items: center; justify-content: space-between;
  gap: var(--asa-space-md); padding: var(--asa-space-xs) var(--asa-space-lg);
  border-bottom: 1px solid ${ui.borderSubtle}; background: var(--asa-color-bg); }
.uis-header-lead { display: flex; flex-direction: column; justify-content: center; gap: 1px; min-width: 0; }
.uis-title { margin: 0; font-family: var(--asa-typography-displayFamily);
  font-weight: var(--asa-typography-weightBold); font-size: var(--asa-typography-scale-base);
  line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.uis-content { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: var(--asa-space-lg); }
@media (max-width: 900px) {
  .uis-root { grid-template-columns: minmax(0, 1fr); height: auto; min-height: 100vh; }
  .uis-rail { flex-direction: row; align-items: center; gap: var(--asa-space-md); overflow: visible;
    padding: var(--asa-space-sm) var(--asa-space-md);
    border-right: none; border-bottom: 1px solid ${ui.borderSubtle}; }
  .uis-rail-label { display: none; }
  .uis-rail-nav { flex-direction: row; gap: var(--asa-space-xs); min-width: 0; overflow-x: auto;
    scrollbar-width: none; }
  .uis-rail-nav::-webkit-scrollbar { display: none; }
  .uis-nav-link { height: ${ui.controlHSm}; border-left: none; border-bottom: 2px solid transparent;
    border-radius: var(--asa-radius-sm) var(--asa-radius-sm) 0 0; overflow: visible; }
  .uis-nav-link.uis-active { border-bottom-color: var(--asa-color-accent); }
  .uis-rail .uis-user { margin-top: 0; }
  .uis-rail .uis-user-meta { display: none; }
  .uis-content { overflow: visible; }
}
@media (max-width: 480px) {
  .uis-rail .uis-brand-name { display: none; }
  .uis-header { flex-wrap: wrap; padding: var(--asa-space-sm) var(--asa-space-md); }
  .uis-content { padding: var(--asa-space-md); }
}`;
    const html = `<div class="uis-root uis-rail-admin">
<aside class="uis-rail">
${brand(content)}
<p class="uis-kicker uis-rail-label">Navigate</p>
<nav class="uis-rail-nav" aria-label="Primary">${navLinks(content, "uis-nav-link")}</nav>
${userChip(content)}
</aside>
<div class="uis-workspace">
<header class="uis-header">
<div class="uis-header-lead">${crumbs(content)}<h1 class="uis-title">${esc(content.pageTitle)}</h1></div>
${newButton(content)}
</header>
<main class="uis-content"><div class="uis-region">${region.html}</div></main>
</div>
</div>`;
    return { html, css: `${css}\n${region.css}` };
  },
};

// ─── Shell 1: topbar-tabs ────────────────────────────────────────────────────────────────────────

const topbarTabs: UIShellTemplate = {
  id: "topbar-tabs",
  variant: 1,
  render(ui, content, region) {
    const css = `${chromeCss(ui)}
.uis-root { display: flex; flex-direction: column; min-height: 100vh; }
.uis-topbar { flex: none; height: 64px; display: flex; align-items: center; gap: var(--asa-space-xl);
  padding: 0 var(--asa-space-lg); background: var(--asa-color-bg);
  border-bottom: 1px solid ${ui.borderSubtle}; position: sticky; top: 0; z-index: 10; }
.uis-tabs { display: flex; align-items: stretch; align-self: stretch; gap: var(--asa-space-xs);
  flex: 1 1 auto; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.uis-tabs::-webkit-scrollbar { display: none; }
.uis-tab { display: flex; align-items: center; flex: none; padding: 0 var(--asa-space-md);
  border-top: 2px solid transparent; border-bottom: 2px solid transparent;
  color: var(--asa-color-muted); text-decoration: none; font-size: var(--asa-typography-scale-sm);
  white-space: nowrap;
  transition: color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
              background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
              border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uis-tab:hover { color: var(--asa-color-fg); background-color: ${ui.fillHover}; }
.uis-tab.uis-active { color: var(--asa-color-fg); border-bottom-color: var(--asa-color-accent);
  font-weight: var(--asa-typography-weightBold); }
.uis-band { background: var(--asa-color-surface); border-bottom: 1px solid ${ui.borderSubtle}; }
.uis-band-in { max-width: 1120px; margin: 0 auto; padding: var(--asa-space-xl) var(--asa-space-lg);
  display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: var(--asa-space-md); }
.uis-band-lead { display: flex; flex-direction: column; gap: var(--asa-space-sm); min-width: 0; }
.uis-band-title { margin: 0; font-family: var(--asa-typography-displayFamily);
  font-weight: var(--asa-typography-weightBold); font-size: var(--asa-typography-scale-2xl);
  line-height: 1.1; letter-spacing: -0.01em; text-wrap: balance; }
.uis-column { width: 100%; max-width: 1120px; margin: 0 auto; flex: 1 1 auto; min-width: 0;
  padding: var(--asa-space-xl) var(--asa-space-lg) var(--asa-space-2xl); }
@media (max-width: 900px) {
  .uis-topbar { gap: var(--asa-space-md); }
  .uis-band-in { padding: var(--asa-space-lg); }
}
@media (max-width: 480px) {
  .uis-topbar { padding: 0 var(--asa-space-md); }
  .uis-topbar .uis-user-meta { display: none; }
  .uis-brand-name { display: none; }
  .uis-band-in { padding: var(--asa-space-md); }
  .uis-band-title { font-size: var(--asa-typography-scale-xl); }
  .uis-column { padding: var(--asa-space-md) var(--asa-space-md) var(--asa-space-xl); }
}`;
    const html = `<div class="uis-root uis-topbar-tabs">
<header class="uis-topbar">
${brand(content)}
<nav class="uis-tabs" aria-label="Primary">${navLinks(content, "uis-tab")}</nav>
${userChip(content)}
</header>
<div class="uis-band">
<div class="uis-band-in">
<div class="uis-band-lead">${crumbs(content)}<h1 class="uis-band-title">${esc(content.pageTitle)}</h1></div>
${newButton(content)}
</div>
</div>
<main class="uis-column"><div class="uis-region">${region.html}</div></main>
</div>`;
    return { html, css: `${css}\n${region.css}` };
  },
};

// ─── Shell 2: dual-pane (spine + content + KPI inspector) ────────────────────────────────────────

function kpiCards(content: UIContent): string {
  if (content.kpis.length === 0) {
    return `<div class="uis-insp-empty">
<p class="uis-insp-empty-title">${esc(content.emptyTitle)}</p>
<p class="uis-insp-empty-body">${esc(content.emptyBody)}</p>
</div>`;
  }
  return content.kpis
    .map((k) => {
      const tone = toneClass(k.tone);
      const delta = k.delta
        ? `<span class="uis-stat-delta ${tone}">${esc(k.delta)}</span>`
        : "";
      return `<article class="uis-stat">
<span class="uis-stat-head"><span class="uis-stat-dot ${tone}" aria-hidden="true"></span><span class="uis-stat-label">${esc(k.label)}</span></span>
<span class="uis-stat-value">${esc(k.value)}</span>
${delta}
</article>`;
    })
    .join("");
}

const dualPane: UIShellTemplate = {
  id: "dual-pane",
  variant: 2,
  render(ui, content, region) {
    const css = `${chromeCss(ui)}
.uis-root { display: grid; grid-template-columns: 64px minmax(0, 1fr) 280px; min-height: 100vh; }
.uis-spine { display: flex; flex-direction: column; align-items: center; gap: var(--asa-space-lg);
  padding: var(--asa-space-md) 0; background: var(--asa-color-surface);
  border-right: 1px solid ${ui.borderSubtle}; }
.uis-spine .uis-brand { padding: 0; }
.uis-spine .uis-brand-name { display: none; }
.uis-spine .uis-brand-tile { width: 32px; height: 32px; }
.uis-spine-nav { display: flex; flex-direction: column; align-items: center; gap: var(--asa-space-md);
  flex: 1 1 auto; min-height: 0; }
.uis-spine-link { writing-mode: vertical-rl; text-orientation: mixed; flex: none;
  padding: var(--asa-space-sm) var(--asa-space-xs); border-left: 2px solid transparent;
  border-radius: var(--asa-radius-sm); color: var(--asa-color-muted); text-decoration: none;
  font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap;
  transition: color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
              background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
              border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uis-spine-link:hover { color: var(--asa-color-fg); background-color: ${ui.fillHover}; }
.uis-spine-link.uis-active { color: var(--asa-color-accent); border-left-color: var(--asa-color-accent);
  font-weight: var(--asa-typography-weightBold); }
.uis-spine .uis-user { margin-top: auto; flex: none; }
.uis-body { display: flex; flex-direction: column; min-width: 0; }
.uis-body-head { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap;
  gap: var(--asa-space-md); padding: var(--asa-space-lg);
  border-bottom: 1px solid ${ui.borderSubtle}; }
.uis-body-lead { display: flex; flex-direction: column; gap: var(--asa-space-xs); min-width: 0; }
.uis-body-title { margin: 0; font-family: var(--asa-typography-displayFamily);
  font-weight: var(--asa-typography-weightBold); font-size: var(--asa-typography-scale-lg); line-height: 1.15; }
.uis-body-main { flex: 1 1 auto; padding: var(--asa-space-lg); min-width: 0; }
.uis-inspector { display: flex; flex-direction: column; gap: var(--asa-space-md);
  padding: var(--asa-space-lg); background: var(--asa-color-surface);
  border-left: 1px solid ${ui.borderSubtle}; }
.uis-stat { display: flex; flex-direction: column; gap: var(--asa-space-xs);
  padding: var(--asa-space-md); background: var(--asa-color-bg);
  border: 1px solid ${ui.borderSubtle}; border-radius: var(--asa-radius-md); }
.uis-stat-head { display: flex; align-items: center; gap: var(--asa-space-xs); min-width: 0; }
.uis-stat-dot { width: 8px; height: 8px; flex: none; border-radius: 50%; background: currentColor; }
.uis-stat-label { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  text-transform: uppercase; letter-spacing: 0.08em; color: var(--asa-color-muted);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.uis-stat-value { font-family: var(--asa-typography-displayFamily);
  font-weight: var(--asa-typography-weightBold); font-size: var(--asa-typography-scale-lg);
  line-height: 1.1; font-variant-numeric: tabular-nums; }
.uis-stat-delta { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  letter-spacing: 0.08em; font-variant-numeric: tabular-nums; }
.uis-insp-empty { padding: var(--asa-space-lg); text-align: center;
  border: 1px dashed ${ui.borderControl}; border-radius: var(--asa-radius-md); }
.uis-insp-empty-title { margin: 0 0 var(--asa-space-xs); font-size: var(--asa-typography-scale-sm);
  font-weight: var(--asa-typography-weightBold); }
.uis-insp-empty-body { margin: 0; font-size: var(--asa-typography-scale-xs); color: var(--asa-color-muted); }
@media (max-width: 900px) {
  .uis-root { grid-template-columns: 64px minmax(0, 1fr); }
  .uis-inspector { grid-column: 1 / -1; display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); align-items: stretch;
    border-left: none; border-top: 1px solid ${ui.borderSubtle}; }
  .uis-insp-kicker { grid-column: 1 / -1; }
}
@media (max-width: 480px) {
  .uis-root { display: flex; flex-direction: column; }
  .uis-spine { flex-direction: row; gap: var(--asa-space-md); padding: var(--asa-space-sm) var(--asa-space-md);
    border-right: none; border-bottom: 1px solid ${ui.borderSubtle}; }
  .uis-spine-nav { flex-direction: row; min-width: 0; overflow-x: auto; scrollbar-width: none;
    gap: var(--asa-space-xs); align-self: stretch; align-items: center; }
  .uis-spine-nav::-webkit-scrollbar { display: none; }
  .uis-spine-link { writing-mode: horizontal-tb; padding: var(--asa-space-xs) var(--asa-space-sm);
    border-left: none; border-bottom: 2px solid transparent; }
  .uis-spine-link.uis-active { border-bottom-color: var(--asa-color-accent); }
  .uis-spine .uis-user { margin-top: 0; margin-left: auto; }
  .uis-body-head, .uis-body-main, .uis-inspector { padding: var(--asa-space-md); }
  .uis-inspector { grid-template-columns: minmax(0, 1fr); }
}`;
    const html = `<div class="uis-root uis-dual-pane">
<aside class="uis-spine">
${brand(content)}
<nav class="uis-spine-nav" aria-label="Primary">${navLinks(content, "uis-spine-link")}</nav>
${userChip(content, true)}
</aside>
<div class="uis-body">
<header class="uis-body-head">
<div class="uis-body-lead">${crumbs(content)}<h1 class="uis-body-title">${esc(content.pageTitle)}</h1></div>
${newButton(content)}
</header>
<main class="uis-body-main"><div class="uis-region">${region.html}</div></main>
</div>
<aside class="uis-inspector" aria-label="${esc(content.entity)} at a glance">
<p class="uis-kicker uis-insp-kicker">At a glance</p>
${kpiCards(content)}
</aside>
</div>`;
    return { html, css: `${css}\n${region.css}` };
  },
};

// ─── The family + selection ──────────────────────────────────────────────────────────────────────

export const UI_SHELLS: readonly UIShellTemplate[] = [railAdmin, topbarTabs, dualPane];

/** Positive modulo — wrap any (even negative) index into [0, n). */
const wrapIndex = (i: number, n: number): number => ((Math.trunc(i) % n) + n) % n;

/** Pick a shell deterministically by variant index (modulo rotation, like `pickTemplate`). */
export function pickUIShell(variant: number): UIShellTemplate {
  return UI_SHELLS[wrapIndex(variant, UI_SHELLS.length)]!;
}

/** The resolved layout grammar's nav model → the shell whose frame embodies it. Nav models with no
 *  app-shell equivalent (centered / none — narrative frames) fall back to the rotation variant so
 *  variety is preserved. This is what lets `ds.layout.navModel` deterministically drive the frame. */
const NAV_TO_SHELL: Partial<Record<NavModel, number>> = { rail: 0, topbar: 1, spine: 2 };

export function pickShellForStructure(navModel: NavModel | undefined, fallbackVariant: number): UIShellTemplate {
  const idx = navModel !== undefined ? NAV_TO_SHELL[navModel] : undefined;
  return idx !== undefined ? UI_SHELLS[idx]! : pickUIShell(fallbackVariant);
}
