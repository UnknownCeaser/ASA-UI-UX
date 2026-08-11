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
export type UIRegionKind = "data-table" | "settings-form" | "master-detail";
/** Semantic tone for badges/KPIs/status dots. */
export type UITone = "success" | "warn" | "danger" | "muted";
/**
 * UI-specific tokens DERIVED from the identity (not authored by archetypes — yet). Values are
 * concrete CSS values; semantic colours are pre-blended toward the identity so a warm parchment
 * admin and a neon-void admin get different greens.
 */
export interface UiTokens {
    /** Standard control height (inputs, buttons, select) e.g. "36px". */
    controlH: string;
    /** Small control height (chips, compact rows) e.g. "28px". */
    controlHSm: string;
    /** Focus ring box-shadow value (built on the identity accent). ALWAYS applied via :focus-visible. */
    focusRing: string;
    /** Semantic colours, blended toward the identity's temperature. */
    success: string;
    warn: string;
    danger: string;
    /** Subtle hairline border colour (identity fg at low alpha). */
    borderSubtle: string;
    /** Slightly stronger border for control outlines. */
    borderControl: string;
    /** Row-hover / subtle fill (identity fg at very low alpha). */
    fillHover: string;
    /** Whether the identity reads as dark-ground (affects shadows vs hairlines). */
    darkGround: boolean;
}
export interface UINavItem {
    label: string;
    active?: boolean;
}
export interface UIKpi {
    label: string;
    value: string;
    delta?: string;
    tone?: UITone;
}
export interface UITableColumn {
    label: string;
    /** "number" cells right-align + tabular-nums; "badge" cells render a toned pill. */
    kind: "text" | "number" | "badge" | "date";
}
export interface UITableCell {
    text: string;
    tone?: UITone;
}
export interface UIFormField {
    label: string;
    kind: "text" | "select" | "toggle" | "textarea";
    value?: string;
    help?: string;
    options?: string[];
    on?: boolean;
}
export interface UIFormGroup {
    title: string;
    description?: string;
    fields: UIFormField[];
}
export interface UIListItem {
    title: string;
    meta: string;
    excerpt?: string;
    tone?: UITone;
    active?: boolean;
}
export interface UIDetailSection {
    title: string;
    body: string;
}
/** Content slots for a UI render — fabricated deterministically from the prompt (deriveUIContent)
 *  or filled by a cheap copy pass. All text is UNTRUSTED and must be HTML-escaped at render time. */
export interface UIContent {
    /** Product/app name (topbar brand). */
    product: string;
    /** The domain entity the surface manages, plural — "Orders", "Players", "Invoices". */
    entity: string;
    /** Page title (usually the entity or a settings page name). */
    pageTitle: string;
    user: {
        name: string;
        initials: string;
    };
    nav: UINavItem[];
    breadcrumb: string[];
    kpis: UIKpi[];
    columns: UITableColumn[];
    rows: UITableCell[][];
    formGroups: UIFormGroup[];
    listItems: UIListItem[];
    detail: {
        title: string;
        meta: string;
        sections: UIDetailSection[];
    };
    /** Empty-state copy — every region template must render a real empty state when its data is empty. */
    emptyTitle: string;
    emptyBody: string;
}
/** A rendered fragment: body markup + the CSS that styles it (both later merged into one document). */
export interface UIFragment {
    html: string;
    css: string;
}
export interface UIRegionTemplate {
    id: string;
    kind: UIRegionKind;
    /** Render the region's content fragment. Class names MUST be prefixed `uir-` (region) to avoid
     *  colliding with shell classes (`uis-`). */
    render(ui: UiTokens, content: UIContent): UIFragment;
}
export interface UIShellTemplate {
    id: string;
    /** Rotation index within the family (same discipline as palette variants). */
    variant: number;
    /** Wrap a rendered region in the app frame. The shell owns page ground, nav, header, and the
     *  responsive collapse (rail → topbar at ≤900px; dense paddings at ≤480px). */
    render(ui: UiTokens, content: UIContent, region: UIFragment): UIFragment;
}
//# sourceMappingURL=types.d.ts.map