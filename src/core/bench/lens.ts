/**
 * Lens (ASA V5, Phase 7) — a cross-cutting optical post-effect expressed as deterministic SVG
 * filters. Two consumers share ONE set of filter builders:
 *
 *   1. ASSET SCOPE (the original) — `applyLens(svg, preset)` wraps ONE SVG document's content in a
 *      filtered <g>. No-key, no-GPU, embeds with the SVG. Used by the workbench asset-lens endpoint.
 *
 *   2. PAGE SCOPE (W0+W1) — `buildPageFilterRegistry()` emits a single hidden <defs> block of NAMED
 *      filters plus the CSS that maps `.asa-fx-<name>` classes to `filter: url(#id)`, so the composer
 *      agent can apply an effect to ANY container by adding a class. Effects TINT from the page's
 *      `--asa-*` design-token CSS vars (accent / bg), never hardcoded hex, so a Tier-1 re-theme flows
 *      through them for free.
 *
 * (Scopper's regl Lens is the live/interactive optics primitive; this is the bake-into-SVG/CSS
 * sibling for static pages + brand assets — the same magnify/refract/chroma family, expressed as
 * SVG filter ops.)
 */

// ─── Asset-scope lens presets (unchanged public surface) ──────────────────────────────────────

export type LensPreset = "chroma" | "bloom" | "halo";

export const LENS_PRESETS: LensPreset[] = ["chroma", "bloom", "halo"];

/** Chromatic aberration: split the R/B channels apart, keep G centered. */
function chromaFilter(id: string): string {
  return `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
  <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
  <feOffset in="r" dx="3" dy="0" result="ro"/>
  <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
  <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
  <feOffset in="b" dx="-3" dy="0" result="bo"/>
  <feMerge><feMergeNode in="ro"/><feMergeNode in="bo"/><feMergeNode in="g"/></feMerge>
</filter>`;
}

/** Bloom / halation: a soft glow merged under the crisp source. */
function bloomFilter(id: string): string {
  return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur"/>
  <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>`;
}

/** Halo: chromatic aberration with a bloom over it. */
function haloFilter(id: string): string {
  return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
  <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
  <feOffset in="r" dx="3" dy="0" result="ro"/>
  <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
  <feOffset in="b" dx="-3" dy="0" result="bo"/>
  <feMerge result="split"><feMergeNode in="ro"/><feMergeNode in="bo"/><feMergeNode in="SourceGraphic"/></feMerge>
  <feGaussianBlur in="split" stdDeviation="4" result="blur"/>
  <feMerge><feMergeNode in="blur"/><feMergeNode in="split"/></feMerge>
</filter>`;
}

const FILTERS: Record<LensPreset, (id: string) => string> = {
  chroma: chromaFilter,
  bloom: bloomFilter,
  halo: haloFilter,
};

export function isLensPreset(s: unknown): s is LensPreset {
  return typeof s === "string" && (LENS_PRESETS as string[]).includes(s);
}

/**
 * Apply a lens to an SVG string: inject the filter into <defs> and wrap the asset's content in a
 * filtered group. Pure. Returns the SVG unchanged if it isn't a parseable <svg>…</svg> document.
 */
export function applyLens(svg: string, preset: LensPreset): string {
  const open = svg.match(/<svg[^>]*>/i);
  if (!open || open.index === undefined) return svg;
  const closeIdx = svg.lastIndexOf("</svg>");
  if (closeIdx < 0) return svg;

  const openEnd = open.index + open[0].length;
  const head = svg.slice(0, openEnd);
  const body = svg.slice(openEnd, closeIdx);
  const tail = svg.slice(closeIdx);
  const id = `asa-lens-${preset}`;

  // defs live outside the filtered group (defs don't render); the content is wrapped + filtered.
  return `${head}<defs>${FILTERS[preset](id)}</defs><g filter="url(#${id})">${body}</g>${tail}`;
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// PAGE SCOPE (W0+W1) — the named page-effect registry
// ═══════════════════════════════════════════════════════════════════════════════════════════════
//
// A page effect is a filter definition + a `.asa-fx-<name>` class that binds it. The composer agent
// applies an effect by adding the class to a container; no per-effect tool, no canvas — pure paint
// over the live, accessible DOM.
//
// Two SAFETY tiers gate WHERE an effect may land (enforced socially in the prompt, and encoded here
// so the split is a single source of truth the tests assert against):
//   • PAGE_SAFE   — grain, vignette: low-contrast texture/darkening that leaves letterforms intact,
//                   so they may cover a whole <section> or <body>.
//   • MEDIA_ONLY  — chroma, halo, glass: they warp letterforms/edges, so they go ONLY on media
//                   (<img>, <video>, decorative SVG) and LARGE display type — NEVER body copy.

/** Every named page effect. Superset of the asset LensPresets plus the page-only texture effects. */
export type PageEffect = "grain" | "vignette" | "chroma" | "halo" | "glass";

export const PAGE_EFFECTS: PageEffect[] = ["grain", "vignette", "chroma", "halo", "glass"];

/** Effects that are safe over body copy + whole sections (texture/darkening, letterforms intact). */
export const PAGE_SAFE_EFFECTS: PageEffect[] = ["grain", "vignette"];

/** Effects that distort letterforms/edges — media + large display type ONLY, never body copy. */
export const MEDIA_ONLY_EFFECTS: PageEffect[] = ["chroma", "halo", "glass"];

/** Effects that animate (and therefore MUST carry a prefers-reduced-motion static fallback). */
export const ANIMATED_EFFECTS: PageEffect[] = ["grain", "glass"];

export function isPageEffect(s: unknown): s is PageEffect {
  return typeof s === "string" && (PAGE_EFFECTS as string[]).includes(s);
}

/** The stable filter id for a page effect (referenced by CSS `filter: url(#id)`). */
export function pageFilterId(effect: PageEffect): string {
  return `asa-fx-${effect}`;
}

/** The class the agent adds to a container to apply a page effect. */
export function pageFilterClass(effect: PageEffect): string {
  return `asa-fx-${effect}`;
}

/**
 * Grain — animated fractal-noise texture blended over the source. feTurbulence is seeded so the
 * static frame is deterministic; an <animate> drives baseFrequency ONLY when motion is allowed
 * (the class CSS supplies the reduced-motion fallback, so the SVG animation is inert-safe on its
 * own). Grain does not tint from tokens — it is achromatic luminance texture by design.
 */
function grainFilter(id: string): string {
  // Grayscale the noise (type="saturate 0") and soft-light-blend it over the source: soft-light both
  // lightens and darkens by the noise, so the grain reads on a DARK bg (a black-only overlay vanished
  // there). feFuncA dials the strength. Clipped to the source's alpha via feComposite "in" so the grain
  // never spills past the element.
  return `<filter id="${id}" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" seed="7" stitchTiles="stitch" result="noise">
    <animate attributeName="baseFrequency" dur="8s" values="0.8;0.82;0.8" repeatCount="indefinite"/>
  </feTurbulence>
  <feColorMatrix in="noise" type="saturate" values="0" result="mono"/>
  <feComponentTransfer in="mono" result="grain"><feFuncA type="linear" slope="0.6" intercept="0"/></feComponentTransfer>
  <feBlend in="SourceGraphic" in2="grain" mode="soft-light" result="grained"/>
  <feComposite in="grained" in2="SourceGraphic" operator="in"/>
</filter>`;
}

/**
 * Vignette — darken the edges via a radial luminance ramp composited over the source. Static (no
 * animation → no reduced-motion guard needed). The ramp is achromatic so it reads as depth, not
 * as a colour cast, on any palette.
 */
// Vignette is CSS-ONLY (no SVG filter): an SVG feImage of a data-URI radialGradient does NOT paint
// reliably in Chromium, so it shipped invisible. A ::after radial-gradient overlay is robust, renders
// everywhere, and token-tints from --asa-color-bg. See classCss's vignette special-case. Returns "" so
// buildPageFilterRegistry emits no <filter> def for it.
function vignetteFilter(_id: string): string {
  return "";
}

/**
 * Liquid glass — refractive displacement: feTurbulence drives a feDisplacementMap so the source
 * ripples like it is seen through moving glass. Animated (baseFrequency drift) → reduced-motion
 * fallback in the class CSS. Media + large display only (it warps letterforms).
 */
function liquidGlassFilter(id: string): string {
  return `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="2" seed="3" result="turb">
    <animate attributeName="baseFrequency" dur="12s" values="0.012 0.018;0.016 0.014;0.012 0.018" repeatCount="indefinite"/>
  </feTurbulence>
  <feDisplacementMap in="SourceGraphic" in2="turb" scale="14" xChannelSelector="R" yChannelSelector="G" result="warp"/>
  <feGaussianBlur in="warp" stdDeviation="0.4"/>
</filter>`;
}

/**
 * Page chroma — subtle RGB fringing for a PHOTO / large media. The asset chromaFilter stacks the
 * channel-isolated layers with feMerge (source-over) — fine for a transparent shape, but on an opaque
 * full-colour photo the top opaque layer (green) covers everything → a flat green cast. Here the offset
 * red + green + blue channels are recombined ADDITIVELY (feComposite arithmetic k2=k3=1), so the
 * interior stays full-colour and only the offset edges fringe. Media/large-type only.
 */
function pageChromaFilter(id: string): string {
  return `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
  <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
  <feOffset in="r" dx="2.5" dy="0" result="ro"/>
  <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
  <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
  <feOffset in="b" dx="-2.5" dy="0" result="bo"/>
  <feComposite in="ro" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/>
  <feComposite in="rg" in2="bo" operator="arithmetic" k1="0" k2="1" k3="1" k4="0"/>
</filter>`;
}

/** All page-effect filter builders, keyed by effect. (vignette is CSS-only → returns ""). */
const PAGE_FILTERS: Record<PageEffect, (id: string) => string> = {
  grain: grainFilter,
  vignette: vignetteFilter,
  chroma: pageChromaFilter,
  halo: haloFilter,
  glass: liquidGlassFilter,
};

export interface PageFilterRegistry {
  /** The named effects included in this registry (in request order, de-duplicated). */
  effects: PageEffect[];
  /** A hidden inline <svg> containing a <defs> of every requested filter. Inject into <head>/<body>. */
  defs: string;
  /** The CSS that binds each `.asa-fx-<name>` class to `filter: url(#id)`, incl. reduced-motion. */
  css: string;
}

/**
 * A page-effect uses the design-token CSS vars for its colour so it re-themes for free. Grain and
 * vignette are achromatic and take no tint; chroma/halo/glass take an accent-tinted drop-shadow rim
 * (a token-driven flourish that reads even when the filter itself is achromatic displacement).
 */
function classCss(effect: PageEffect): string {
  const cls = pageFilterClass(effect);
  const id = pageFilterId(effect);

  // Vignette is CSS-only — a ::after radial overlay darkens the edges (robust vs the flaky feImage
  // gradient, which shipped invisible). Token-tinted from --asa-color-bg; static → no motion guard.
  if (effect === "vignette") {
    return `.${cls} { position: relative; }
.${cls}::after { content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; background: radial-gradient(ellipse at center, transparent 52%, color-mix(in oklab, var(--asa-color-bg) 92%, black) 100%); }`;
  }

  const base = `.${cls} { filter: url(#${id}); }`;

  // Token tint: chroma/halo/glass gain an accent rim. Grain stays pure texture. Colours come from the
  // page's --asa-* vars (never hardcoded), so a Tier-1 re-theme updates the effect automatically.
  const tint: Partial<Record<PageEffect, string>> = {
    chroma: `.${cls} { filter: url(#${id}) drop-shadow(0 0 2px var(--asa-color-accent)); }`,
    halo: `.${cls} { filter: url(#${id}) drop-shadow(0 0 6px var(--asa-color-accent)); }`,
    glass: `.${cls} { filter: url(#${id}) drop-shadow(0 1px 8px color-mix(in oklab, var(--asa-color-accent) 40%, transparent)); }`,
  };
  const rule = tint[effect] ?? base;

  // Reduced-motion fallback: for the animated effects, swap the animated SVG filter for a cheap
  // static paint so the surface still reads intentional without motion. Non-animated effects need
  // no guard, so we emit none (keeps the output minimal / byte-lean).
  if (!ANIMATED_EFFECTS.includes(effect)) return rule;

  const staticFallback: Partial<Record<PageEffect, string>> = {
    // Static grain: a fixed data-URI noise tile at low opacity — texture without the <animate> churn.
    grain: `  .${cls} {
    filter: none;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' seed='7'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.05'/%3E%3C/svg%3E");
  }`,
    // Static glass: drop the ripple; keep a soft accent rim so the treatment is still legible.
    glass: `  .${cls} {
    filter: drop-shadow(0 1px 8px color-mix(in oklab, var(--asa-color-accent) 40%, transparent));
  }`,
  };

  return `${rule}
@media (prefers-reduced-motion: reduce) {
${staticFallback[effect] ?? `  .${cls} { filter: none; }`}
}`;
}

/**
 * Build a page-scope filter registry from a set of requested effects. Returns the hidden <defs>
 * block + the class-binding CSS (with reduced-motion fallbacks for animated effects). Pure and
 * deterministic. Requesting NO effects returns empty strings so an effect-free page is byte-lean.
 *
 * @param effects  the page effects to include (unknown strings are ignored; order preserved, deduped)
 */
export function buildPageFilterRegistry(effects: readonly PageEffect[]): PageFilterRegistry {
  const seen = new Set<PageEffect>();
  const ordered: PageEffect[] = [];
  for (const e of effects) {
    if (isPageEffect(e) && !seen.has(e)) {
      seen.add(e);
      ordered.push(e);
    }
  }

  if (ordered.length === 0) return { effects: [], defs: "", css: "" };

  // CSS-only effects (vignette) return "" from their builder — drop them so the <defs> holds only real
  // filters (and skip the <svg> wrapper entirely when every requested effect is CSS-only).
  const filterXml = ordered.map((e) => PAGE_FILTERS[e](pageFilterId(e))).filter(Boolean).join("\n");
  const defs = filterXml
    ? `<svg class="asa-fx-defs" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden" xmlns="http://www.w3.org/2000/svg"><defs>
${filterXml}
</defs></svg>`
    : "";

  const css = ordered.map(classCss).join("\n");

  return { effects: ordered, defs, css };
}
