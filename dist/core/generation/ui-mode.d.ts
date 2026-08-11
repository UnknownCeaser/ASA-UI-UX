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
export declare function detectUiIntent(prompt: string, productType?: string): boolean;
/**
 * Share of a UI-intent fan-out produced by the deterministic UI templates (0..1). Unlike
 * ASA_TEMPLATE_RATIO (marketing-page templates, default OFF because generic template copy on a
 * narrative page reads as filler), this defaults ON at 1/3: the UI content derivation is
 * domain-aware (food→Orders, game→Players, finance→Invoices), so ui-template vibes ship real
 * surfaces. Read per call so tests/ops can flip it without a restart.
 */
export declare function uiTemplateRatio(): number;
//# sourceMappingURL=ui-mode.d.ts.map