/**
 * UI-mode detection — is this prompt asking for an OPERABLE SURFACE (an admin, dashboard, console,
 * settings screen, internal tool) rather than a narrative page?
 *
 * When it is, the fan-out mixes deterministic UI-template vibes (src/core/templates/ui — shell ×
 * region renders on the same resolved identity) into the run: instant, ~$0, and stronger than the
 * agent exactly where UI quality lives (empty states, focus rings, tabular numerals — encoded once
 * in the templates). The hero index stays the agent; the templates ride the stride.
 *
 * Pure keyword heuristic with a productType assist: cheap, deterministic, testable. A narrative-page
 * ask ("landing page for a CRM") VETOES a weak UI hit — the page is about the product, not the
 * product's surface.
 */
const UI_ASK = /\b(admin(?:\s+(?:panel|dashboard|console|ui|app|tool|page))?|dashboard|console|back\s*office|internal\s+tool|crm|erp|control\s+panel|settings\s+(?:page|screen|ui)|kanban|crud|data\s+table|analytics\s+(?:dashboard|tool|app|view)|ops\s+(?:console|tool|dashboard)|management\s+(?:tool|app|ui|console)|order\s+management|invoice\s+track(?:er|ing)|inventory\s+(?:tool|app|manager|system)|saas\s+app)\b/i;
/** Words that read as a NARRATIVE page ask — they veto UI hits ("landing page for a CRM"). */
const PAGE_ASK = /\b(landing\s+page|home\s*page|marketing\s+(?:site|page)|web\s*site|portfolio|blog|brochure|splash\s+page|storefront)\b/i;
export function detectUiIntent(prompt, productType) {
    if (PAGE_ASK.test(prompt))
        return false;
    if (UI_ASK.test(prompt))
        return true;
    const t = (productType ?? "").toLowerCase();
    return /\b(dashboard|admin|console|tool)\b/.test(t);
}
/**
 * Share of a UI-intent fan-out produced by the deterministic UI templates (0..1). Unlike
 * ASA_TEMPLATE_RATIO (marketing-page templates, default OFF because generic template copy on a
 * narrative page reads as filler), this defaults ON at 1/3: the UI content derivation is
 * domain-aware (food→Orders, game→Players, finance→Invoices), so ui-template vibes ship real
 * surfaces. Read per call so tests/ops can flip it without a restart.
 */
export function uiTemplateRatio() {
    const raw = process.env["ASA_UI_TEMPLATE_RATIO"];
    if (raw === undefined || raw === "")
        return 1 / 3;
    const r = Number(raw);
    return Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : 1 / 3;
}
//# sourceMappingURL=ui-mode.js.map