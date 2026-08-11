/**
 * ASA V5 — deterministic layout TEMPLATES (the cheap end of the generation spectrum).
 *
 * A template is a reusable layout SKELETON authored once, entirely against the design-token CSS
 * variables. Because it references `var(--asa-*)` and never hardcodes colour/type, re-theming it to a
 * different palette-family member (or a whole new identity) is a pure re-render — no LLM. That makes a
 * template render the ~$0.00 counterpart to the multi-turn composition agent:
 *
 *   layout   → the template function (deterministic)
 *   palette  → the resolved DesignSystem tokens (deterministic — resolve.ts)
 *   text     → content slots, filled deterministically OR by a cheap copy pass (not the full agent)
 *
 * Templates do NOT replace the composition agent — they're a second generation MODE for the fan-out to
 * mix in (e.g. 1 agent-composed "hero" vibe + N template re-skins), which is what makes a "decent number
 * of generations for $20/mo" feasible. Distinctiveness is preserved the same way palettes handle it: a
 * FAMILY of skeletons per layout-stance, rotated by a variant index, not one template for everyone.
 */
import type { LayoutStance } from "../archetypes/types.js";
import type { DesignSystem } from "../design-system/types.js";
/** One feature/value cell (a small titled blurb). */
export interface TemplateFeature {
    title: string;
    body: string;
}
/**
 * The content slots a template fills. A fully-deterministic render supplies these from the prompt +
 * design system (see deriveTemplateContent); a higher-quality render swaps in a cheap copy pass. Text
 * fields are treated as UNTRUSTED and HTML-escaped at render time.
 */
export interface TemplateContent {
    /** The identity's name (brand mark / wordmark text). */
    brandName: string;
    /** Small uppercase kicker above the headline. */
    eyebrow?: string;
    /** The hero headline — the one required slot. */
    headline: string;
    /** Supporting sentence under the headline. */
    subhead?: string;
    /** Primary call-to-action label. */
    ctaPrimary?: string;
    /** Secondary call-to-action label. */
    ctaSecondary?: string;
    /** Feature/value cells (templates render as many as they have room for). */
    features: TemplateFeature[];
    /** Hero image/illustration URL. Absent → the template draws a token-driven placeholder panel. */
    heroImageUrl?: string;
    /** Footer line (defaults to the brand name + a tagline when omitted). */
    footer?: string;
    /**
     * Inline logo lockup (HTML/SVG) for the header, set by a composite template's logo-mark asset. When
     * present it replaces the plain text wordmark. TRUSTED (engine-generated) — injected without escaping.
     */
    brandMarkSvg?: string;
    /**
     * Inline SVG hero art (design-as-code), set by a composite template's hero-motif asset. When present
     * it takes precedence over heroImageUrl. TRUSTED (engine-generated) — injected without escaping.
     */
    heroSvg?: string;
}
/**
 * A layout skeleton. `render` is PURE: same (ds, content) → identical HTML, no LLM, no I/O. The output
 * is a complete standalone HTML document whose <style> injects the ds tokens as `:root` variables, so
 * every colour/type/space value flows from the identity and re-themes for free.
 */
export interface Template {
    /** Stable machine id (used in logs + the deterministic pick). */
    id: string;
    /** Human name. */
    name: string;
    /** Which layout stances this skeleton suits — drives deterministic selection. */
    fitsLayoutStances: LayoutStance[];
    /** Render a complete standalone HTML document from tokens + content. */
    render(ds: DesignSystem, content: TemplateContent): string;
}
//# sourceMappingURL=types.d.ts.map