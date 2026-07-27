/**
 * ASA UI region — SETTINGS FORM (`region-settings-form`).
 *
 * Each form group renders as a settings card with a left rail (group title + description) and a
 * stacked field column; the region closes with a sticky save bar. Everything is authored against
 * `var(--asa-*)` identity tokens plus the derived UiTokens, so a resolved DesignSystem re-themes it
 * for free. Encodes the states agents forget: focus-visible rings on every control (including the
 * toggle track), hover fills, disabled looks, and a real empty state. Static HTML + CSS only.
 */

import { esc } from "../../registry.js";
import type { UIContent, UIFormField, UIFormGroup, UIFragment, UIRegionTemplate, UiTokens } from "../types.js";

// ─── Field renderers ─────────────────────────────────────────────────────────────────────────────

/** The control element for non-toggle kinds. */
function control(field: UIFormField): string {
  switch (field.kind) {
    case "select": {
      const opts = (field.options ?? [])
        .map((o) => `<option${o === field.value ? " selected" : ""}>${esc(o)}</option>`)
        .join("");
      return `<select class="uir-select">${opts}</select>`;
    }
    case "textarea":
      return `<textarea class="uir-textarea" rows="3">${esc(field.value ?? "")}</textarea>`;
    default:
      return `<input class="uir-input" type="text" value="${esc(field.value ?? "")}" />`;
  }
}

function renderField(field: UIFormField): string {
  const help = field.help ? `<span class="uir-help">${esc(field.help)}</span>` : "";
  if (field.kind === "toggle") {
    // Label + help on the left, CSS-only switch on the right; the whole row is the hit target.
    return `<label class="uir-field uir-field-toggle">
<span class="uir-toggle-copy"><span class="uir-label">${esc(field.label)}</span>${help}</span>
<span class="uir-switch"><input type="checkbox"${field.on ? " checked" : ""} /><span class="uir-track"><span class="uir-thumb"></span></span></span>
</label>`;
  }
  return `<label class="uir-field">
<span class="uir-label">${esc(field.label)}</span>
${control(field)}
${help}
</label>`;
}

function renderGroup(group: UIFormGroup): string {
  return `<section class="uir-card">
<div class="uir-card-rail">
<h3 class="uir-card-title">${esc(group.title)}</h3>
${group.description ? `<p class="uir-card-desc">${esc(group.description)}</p>` : ""}
</div>
<div class="uir-card-fields">
${group.fields.map(renderField).join("\n")}
</div>
</section>`;
}

// ─── CSS ─────────────────────────────────────────────────────────────────────────────────────────

function settingsCss(ui: UiTokens): string {
  // Dark grounds read hairlines; light grounds also carry a soft, identity-tinted shadow.
  const cardShadow = ui.darkGround ? "none" : "0 10px 30px -26px color-mix(in oklab, var(--asa-color-fg) 55%, transparent)";
  const savebarShadow = ui.darkGround ? "none" : "0 -14px 32px -26px color-mix(in oklab, var(--asa-color-fg) 60%, transparent)";
  return `
.uir-settings, .uir-settings *, .uir-settings *::before, .uir-settings *::after { box-sizing: border-box; }
.uir-settings { display: flex; flex-direction: column; gap: var(--asa-space-lg); min-width: 0;
  font-family: var(--asa-typography-bodyFamily); color: var(--asa-color-fg); }

/* ── Group card: rail + field column ── */
.uir-card { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: var(--asa-space-xl);
  background: var(--asa-color-surface); border: 1px solid ${ui.borderSubtle};
  border-radius: var(--asa-radius-lg); padding: var(--asa-space-xl); box-shadow: ${cardShadow}; }
.uir-card-title { margin: 0; font-family: var(--asa-typography-displayFamily);
  font-weight: var(--asa-typography-weightBold); font-size: var(--asa-typography-scale-lg);
  line-height: 1.15; letter-spacing: -0.01em; }
.uir-card-desc { margin: var(--asa-space-sm) 0 0; color: var(--asa-color-muted);
  font-size: var(--asa-typography-scale-sm); line-height: 1.5; max-width: 30ch; }
.uir-card-fields { display: flex; flex-direction: column; gap: var(--asa-space-lg); min-width: 0; }

/* ── Fields ── */
.uir-field { display: flex; flex-direction: column; gap: var(--asa-space-xs); min-width: 0; }
.uir-label { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-xs);
  font-weight: var(--asa-typography-weightRegular); text-transform: uppercase; letter-spacing: 0.08em;
  color: var(--asa-color-fg); }
.uir-help { color: var(--asa-color-muted); font-size: var(--asa-typography-scale-xs); line-height: 1.45; }

.uir-input, .uir-select, .uir-textarea { width: 100%; min-width: 0;
  font-family: var(--asa-typography-bodyFamily); font-size: var(--asa-typography-scale-sm);
  color: var(--asa-color-fg); background: var(--asa-color-surface);
  border: 1px solid ${ui.borderControl}; border-radius: var(--asa-radius-sm);
  padding: 0 var(--asa-space-sm);
  transition: border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    box-shadow var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-input, .uir-select { height: ${ui.controlH}; }
.uir-input { font-variant-numeric: tabular-nums; }
.uir-textarea { padding: var(--asa-space-sm); line-height: 1.5; resize: vertical; }
.uir-input:hover, .uir-select:hover, .uir-textarea:hover {
  border-color: color-mix(in oklab, var(--asa-color-fg) 34%, transparent); }
.uir-input:focus-visible, .uir-select:focus-visible, .uir-textarea:focus-visible {
  outline: none; box-shadow: ${ui.focusRing}; }
.uir-input:disabled, .uir-select:disabled, .uir-textarea:disabled {
  background: ${ui.fillHover}; color: var(--asa-color-muted); cursor: not-allowed; }

/* Select chevron: two gradient wedges, no border-image, no assets. */
.uir-select { appearance: none; -webkit-appearance: none; cursor: pointer; padding-right: 34px;
  background-image: linear-gradient(45deg, transparent 50%, var(--asa-color-muted) 50%),
    linear-gradient(135deg, var(--asa-color-muted) 50%, transparent 50%);
  background-position: calc(100% - 19px) calc(50% - 1px), calc(100% - 14px) calc(50% - 1px);
  background-size: 5px 6px, 5px 6px; background-repeat: no-repeat; }

/* ── Toggle: CSS-only switch, label + help left, track right ── */
.uir-field-toggle { flex-direction: row; align-items: center; justify-content: space-between;
  gap: var(--asa-space-lg); cursor: pointer; }
.uir-toggle-copy { display: flex; flex-direction: column; gap: var(--asa-space-xs); min-width: 0; }
.uir-switch { position: relative; flex: none; display: inline-flex; }
.uir-switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0;
  cursor: pointer; }
.uir-track { display: block; width: 42px; height: 24px; border-radius: 999px;
  background: ${ui.borderControl}; border: 1px solid ${ui.borderSubtle}; position: relative;
  transition: background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    box-shadow var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-thumb { position: absolute; top: 2px; left: 2px; width: 18px; height: 18px; border-radius: 50%;
  background: var(--asa-color-bg);
  transition: transform var(--asa-motion-durationFast) var(--asa-motion-easeEmphasized); }
.uir-switch input:checked + .uir-track { background: var(--asa-color-accent);
  border-color: var(--asa-color-accent); }
.uir-switch input:checked + .uir-track .uir-thumb { transform: translateX(18px); }
.uir-switch input:focus-visible + .uir-track { outline: none; box-shadow: ${ui.focusRing}; }
.uir-switch input:disabled + .uir-track { opacity: 0.5; }
.uir-field-toggle:hover .uir-track { background: color-mix(in oklab, var(--asa-color-fg) 32%, transparent); }
.uir-field-toggle:hover .uir-switch input:checked + .uir-track { background: var(--asa-color-accent); }

/* ── Sticky save bar ── */
.uir-savebar { position: sticky; bottom: 0; z-index: 2; display: flex; align-items: center;
  justify-content: space-between; gap: var(--asa-space-md); flex-wrap: wrap;
  background: var(--asa-color-surface); border-top: 1px solid ${ui.borderSubtle};
  padding: var(--asa-space-sm) var(--asa-space-md); margin-top: var(--asa-space-sm);
  border-radius: var(--asa-radius-sm) var(--asa-radius-sm) 0 0; box-shadow: ${savebarShadow}; }
.uir-savebar-note { display: inline-flex; align-items: center; gap: var(--asa-space-sm);
  color: var(--asa-color-muted); font-size: var(--asa-typography-scale-sm); }
.uir-savebar-dot { width: 8px; height: 8px; border-radius: 50%; background: ${ui.warn}; flex: none; }
.uir-savebar-actions { display: flex; gap: var(--asa-space-sm); }

.uir-btn { display: inline-flex; align-items: center; justify-content: center; height: ${ui.controlH};
  padding: 0 var(--asa-space-lg); border-radius: var(--asa-radius-md); cursor: pointer;
  font-family: var(--asa-typography-bodyFamily); font-size: var(--asa-typography-scale-sm);
  font-weight: var(--asa-typography-weightBold); border: 1px solid transparent;
  transition: background-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    border-color var(--asa-motion-durationFast) var(--asa-motion-easeStandard),
    box-shadow var(--asa-motion-durationFast) var(--asa-motion-easeStandard); }
.uir-btn:focus-visible { outline: none; box-shadow: ${ui.focusRing}; }
.uir-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.uir-btn-primary { background: var(--asa-color-accent); border-color: var(--asa-color-accent);
  color: var(--asa-color-bg); }
.uir-btn-primary:hover { background: color-mix(in oklab, var(--asa-color-accent) 86%, var(--asa-color-fg));
  border-color: color-mix(in oklab, var(--asa-color-accent) 86%, var(--asa-color-fg)); }
.uir-btn-ghost { background: transparent; color: var(--asa-color-fg); border-color: ${ui.borderControl}; }
.uir-btn-ghost:hover { background: ${ui.fillHover}; }

/* ── Empty state ── */
.uir-empty { display: flex; flex-direction: column; align-items: center; text-align: center;
  gap: var(--asa-space-sm); padding: var(--asa-space-2xl) var(--asa-space-lg);
  background: var(--asa-color-surface); border: 1px dashed ${ui.borderControl};
  border-radius: var(--asa-radius-lg); }
.uir-empty-title { margin: 0; font-family: var(--asa-typography-displayFamily);
  font-weight: var(--asa-typography-weightBold); font-size: var(--asa-typography-scale-lg); }
.uir-empty-body { margin: 0; color: var(--asa-color-muted); font-size: var(--asa-typography-scale-sm);
  line-height: 1.5; max-width: 38ch; }

/* ── Responsive ── */
@media (max-width: 900px) {
  .uir-card { grid-template-columns: 1fr; gap: var(--asa-space-lg); }
  .uir-card-desc { max-width: none; }
}
@media (max-width: 480px) {
  .uir-card { padding: var(--asa-space-md); border-radius: var(--asa-radius-md); }
  .uir-savebar { padding: var(--asa-space-sm); }
  .uir-savebar-actions { width: 100%; }
  .uir-savebar-actions .uir-btn { flex: 1 1 0; }
}
`;
}

// ─── The region template ─────────────────────────────────────────────────────────────────────────

export const SETTINGS_FORM: UIRegionTemplate = {
  id: "region-settings-form",
  kind: "settings-form",
  render(ui: UiTokens, content: UIContent): UIFragment {
    const css = settingsCss(ui);
    if (content.formGroups.length === 0) {
      const html = `<div class="uir-settings">
<div class="uir-empty">
<h3 class="uir-empty-title">${esc(content.emptyTitle)}</h3>
<p class="uir-empty-body">${esc(content.emptyBody)}</p>
</div>
</div>`;
      return { html, css };
    }
    const html = `<div class="uir-settings">
${content.formGroups.map(renderGroup).join("\n")}
<div class="uir-savebar">
<span class="uir-savebar-note"><span class="uir-savebar-dot"></span>Unsaved changes</span>
<div class="uir-savebar-actions">
<button class="uir-btn uir-btn-ghost" type="button">Discard</button>
<button class="uir-btn uir-btn-primary" type="button">Save changes</button>
</div>
</div>
</div>`;
    return { html, css };
  },
};
