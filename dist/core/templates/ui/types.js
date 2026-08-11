/**
 * ASA — UI templates (the "AI UI designer" surface).
 *
 * A UI template is a different species from a page template: a page is a narrative scroll toward one
 * CTA; a UI is an OPERABLE SURFACE with regions, density and states. The unit here is a SHELL (app
 * frame: nav/header/content) whose named content region is filled by a REGION template (data table,
 * settings form, master-detail). Both levels are authored purely against `var(--asa-*)` identity
 * tokens plus the derived `UiTokens` below, so any resolved DesignSystem re-themes them for free —
 * ASA's identity pipeline is what keeps these from looking like every AI generator's default admin.
 *
 * Templates encode ONCE what agents reliably forget: empty states, focus-visible rings, hover rows,
 * tabular-nums, keyboard affordances. All static HTML/CSS — no JS, no external assets.
 */
export {};
//# sourceMappingURL=types.js.map