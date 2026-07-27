/**
 * ASA V5 — the template FAMILY + deterministic selection + zero-LLM content derivation.
 *
 * Two hand-authored skeletons for v0 (an editorial centre-column and a split showcase). Both are
 * authored entirely against `var(--asa-*)` tokens, so `render(ds, …)` re-themes for free. `pickTemplate`
 * rotates within the stance's family by a variant index — the same "don't hand everyone the identical
 * one" discipline as the palette families.
 */

import type { LayoutStance } from "../archetypes/types.js";
import type { DesignSystem, Density, LayoutStructure } from "../design-system/types.js";
import { toCssVars } from "../design-system/project.js";
import type { Template, TemplateContent } from "./types.js";

// ─── Shared render helpers ───────────────────────────────────────────────────────────────────────

/** HTML-escape untrusted text (content may originate from a user prompt). */
export function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"));
}

/** A token-driven hero panel. Precedence: a code-native SVG motif (composite) → a real photo →
 *  an on-identity gradient block (never a broken image, never an external request in the SVG case). */
function heroPanel(content: TemplateContent, extraClass = ""): string {
  if (content.heroSvg) {
    return `<div class="hero-media hero-svg ${extraClass}" role="img" aria-label="${esc(content.headline)}">${content.heroSvg}</div>`;
  }
  if (content.heroImageUrl) {
    return `<img class="hero-media ${extraClass}" src="${esc(content.heroImageUrl)}" alt="${esc(content.headline)}" />`;
  }
  return `<div class="hero-media hero-fallback ${extraClass}" role="img" aria-label="${esc(content.headline)}"></div>`;
}

/** The header brand: a composite's templated logo lockup when present (trusted markup), else a wordmark. */
function brandLockup(content: TemplateContent): string {
  return content.brandMarkSvg ?? `<span class="brand">${esc(content.brandName)}</span>`;
}

function ctas(content: TemplateContent): string {
  const parts: string[] = [];
  if (content.ctaPrimary) parts.push(`<a class="btn btn-primary" href="#get-started">${esc(content.ctaPrimary)}</a>`);
  if (content.ctaSecondary) parts.push(`<a class="btn btn-ghost" href="#learn-more">${esc(content.ctaSecondary)}</a>`);
  return parts.length ? `<div class="cta-row">${parts.join("")}</div>` : "";
}

function featureCells(content: TemplateContent, limit: number): string {
  return content.features
    .slice(0, limit)
    .map(
      (f) =>
        `<article class="feature"><h3>${esc(f.title)}</h3><p>${esc(f.body)}</p></article>`,
    )
    .join("");
}

function docShell(title: string, ds: DesignSystem, css: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<style>
${toCssVars(ds, { selector: ":root" }).trim()}
${css}
</style>
</head>
<body>
${body}
</body>
</html>
`;
}

/** Base component CSS shared by both templates — everything derives from the token variables. */
const BASE_CSS = `
* { box-sizing: border-box; }
body { margin: 0; background: var(--asa-color-bg); color: var(--asa-color-fg);
  font-family: var(--asa-typography-bodyFamily); line-height: 1.55; -webkit-font-smoothing: antialiased; }
.wrap { max-width: var(--asa-grid-maxWidth); margin: 0 auto; padding: 0 var(--asa-space-lg); }
h1, h2, h3 { font-family: var(--asa-typography-displayFamily); font-weight: var(--asa-typography-weightBold);
  line-height: 1.05; margin: 0; text-wrap: balance; }
a { color: inherit; }
.eyebrow { font-family: var(--asa-typography-bodyFamily); text-transform: uppercase; letter-spacing: .16em;
  font-size: var(--asa-typography-scale-sm); color: var(--asa-color-accent); margin: 0 0 var(--asa-space-md); }
.site-header { display: flex; align-items: center; justify-content: space-between;
  padding: var(--asa-space-lg) 0; }
.brand { font-family: var(--asa-typography-displayFamily); font-weight: var(--asa-typography-weightBold);
  font-size: var(--asa-typography-scale-lg); letter-spacing: -.01em; }
.btn { display: inline-block; padding: calc(var(--asa-space-sm) + 2px) var(--asa-space-lg);
  border-radius: var(--asa-radius-md); text-decoration: none; font-weight: 600;
  font-size: var(--asa-typography-scale-base); border: 2px solid var(--asa-color-accent); }
.btn-primary { background: var(--asa-color-accent); color: var(--asa-color-bg); }
.btn-ghost { background: transparent; color: var(--asa-color-fg); border-color: var(--asa-color-muted); }
.cta-row { display: flex; flex-wrap: wrap; gap: var(--asa-space-md); margin-top: var(--asa-space-xl); }
.hero-media { width: 100%; height: 100%; object-fit: cover; border-radius: var(--asa-radius-lg); display: block; }
.hero-fallback { min-height: 320px;
  background:
    radial-gradient(120% 120% at 80% 0%, color-mix(in oklab, var(--asa-color-accent) 55%, transparent), transparent 60%),
    linear-gradient(160deg, var(--asa-color-surface), var(--asa-color-bg)); }
.hero-svg { min-height: 320px; overflow: hidden; }
.hero-media > svg { width: 100%; height: 100%; display: block; }
.feature h3 { font-size: var(--asa-typography-scale-lg); margin-bottom: var(--asa-space-sm); }
.feature p { margin: 0; color: color-mix(in oklab, var(--asa-color-fg) 78%, var(--asa-color-bg)); font-size: var(--asa-typography-scale-base); }
.site-footer { border-top: 1px solid color-mix(in oklab, var(--asa-color-fg) 15%, var(--asa-color-bg));
  padding: var(--asa-space-xl) 0; color: var(--asa-color-muted); font-size: var(--asa-typography-scale-sm); }
:focus-visible { outline: 2px solid var(--asa-color-accent); outline-offset: 2px; }
`;

// ─── Template A: editorial centre-column ─────────────────────────────────────────────────────────

const editorialHero: Template = {
  id: "editorial-hero",
  name: "Editorial Centre-Column",
  fitsLayoutStances: ["editorial-scroll", "broadsheet-columns", "swiss-grid", "symmetrical-ornament", "centered-with-interactive-zones", "greenhouse-triptych"],
  render(ds, content) {
    const css = `${BASE_CSS}
.hero { text-align: center; padding: var(--asa-space-2xl) 0; max-width: 46rem; margin: 0 auto; }
.hero h1 { font-size: var(--asa-typography-scale-4xl); }
.hero .subhead { font-size: var(--asa-typography-scale-xl); color: color-mix(in oklab, var(--asa-color-fg) 75%, var(--asa-color-bg)); margin-top: var(--asa-space-lg); }
.hero .cta-row { justify-content: center; }
.showcase { margin: var(--asa-space-lg) 0 var(--asa-space-2xl); height: 340px; }
.features { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--asa-space-xl); padding-bottom: var(--asa-space-2xl); }
@media (max-width: 720px) { .features { grid-template-columns: 1fr; } .hero h1 { font-size: var(--asa-typography-scale-3xl); } }`;
    const body = `<div class="wrap">
<header class="site-header">${brandLockup(content)}${content.ctaPrimary ? `<a class="btn btn-ghost" href="#get-started">${esc(content.ctaPrimary)}</a>` : ""}</header>
<main>
<section class="hero">
${content.eyebrow ? `<p class="eyebrow">${esc(content.eyebrow)}</p>` : ""}
<h1>${esc(content.headline)}</h1>
${content.subhead ? `<p class="subhead">${esc(content.subhead)}</p>` : ""}
${ctas(content)}
</section>
<section class="showcase">${heroPanel(content)}</section>
<section class="features" aria-label="Highlights">${featureCells(content, 3)}</section>
</main>
<footer class="site-footer"><div>${esc(content.footer ?? `${content.brandName} — ${content.headline}`)}</div></footer>
</div>`;
    return docShell(content.brandName, ds, css, body);
  },
};

// ─── Template B: split showcase ──────────────────────────────────────────────────────────────────

const splitShowcase: Template = {
  id: "split-showcase",
  name: "Split Showcase",
  fitsLayoutStances: ["broken-grid", "hard-shadow-cards", "dashboard-modular", "hud-overlay", "diagonal-constructivist", "full-bleed-3d", "blob-organic", "parallax-diorama"],
  render(ds, content) {
    const css = `${BASE_CSS}
.hero { display: grid; grid-template-columns: 1.1fr 1fr; gap: var(--asa-space-2xl); align-items: center; padding: var(--asa-space-2xl) 0; }
.hero h1 { font-size: var(--asa-typography-scale-4xl); }
.hero .subhead { font-size: var(--asa-typography-scale-lg); color: color-mix(in oklab, var(--asa-color-fg) 75%, var(--asa-color-bg)); margin-top: var(--asa-space-lg); }
.hero-art { height: 100%; min-height: 380px; }
.features { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--asa-space-lg); padding: var(--asa-space-xl) 0 var(--asa-space-2xl); }
.feature { background: var(--asa-color-surface); border-radius: var(--asa-radius-md); padding: var(--asa-space-lg); }
@media (max-width: 760px) { .hero { grid-template-columns: 1fr; } .hero-art { min-height: 260px; } .features { grid-template-columns: 1fr; } .hero h1 { font-size: var(--asa-typography-scale-3xl); } }`;
    const body = `<div class="wrap">
<header class="site-header">${brandLockup(content)}${ctas(content)}</header>
<main>
<section class="hero">
<div class="hero-copy">
${content.eyebrow ? `<p class="eyebrow">${esc(content.eyebrow)}</p>` : ""}
<h1>${esc(content.headline)}</h1>
${content.subhead ? `<p class="subhead">${esc(content.subhead)}</p>` : ""}
${ctas(content)}
</div>
<div class="hero-art">${heroPanel(content)}</div>
</section>
<section class="features" aria-label="Highlights">${featureCells(content, 3)}</section>
</main>
<footer class="site-footer"><div>${esc(content.footer ?? `${content.brandName} — ${content.headline}`)}</div></footer>
</div>`;
    return docShell(content.brandName, ds, css, body);
  },
};

// ─── Template C: feature-stack (editorial long-scroll bands) ─────────────────────────────────────

const featureStack: Template = {
  id: "feature-stack",
  name: "Feature Stack",
  fitsLayoutStances: ["editorial-scroll", "centered-with-interactive-zones", "broadsheet-columns", "symmetrical-ornament"],
  render(ds, content) {
    const css = `${BASE_CSS}
.fs-hero { text-align: center; padding: var(--asa-space-2xl) 0 var(--asa-space-xl); max-width: 48rem; margin: 0 auto; }
.fs-hero h1 { font-size: var(--asa-typography-scale-4xl); }
.fs-hero .subhead { font-size: var(--asa-typography-scale-xl); color: color-mix(in oklab, var(--asa-color-fg) 75%, var(--asa-color-bg)); margin-top: var(--asa-space-lg); }
.fs-hero .cta-row { justify-content: center; }
.fs-show { height: 300px; margin-bottom: var(--asa-space-xl); }
.fs-band { padding: var(--asa-space-2xl) 0; border-top: 1px solid color-mix(in oklab, var(--asa-color-fg) 12%, var(--asa-color-bg)); }
.fs-band:nth-of-type(even) { background: var(--asa-color-surface); }
.fs-in { max-width: 46rem; margin: 0 auto; padding: 0 var(--asa-space-lg); }
.fs-band .rule { display: block; width: 2.5rem; height: .28rem; background: var(--asa-color-accent); margin-bottom: var(--asa-space-md); }
.fs-band h3 { font-size: var(--asa-typography-scale-2xl); }
.fs-band p { margin-top: var(--asa-space-sm); color: color-mix(in oklab, var(--asa-color-fg) 80%, var(--asa-color-bg)); font-size: var(--asa-typography-scale-lg); }
@media (max-width: 640px) { .fs-hero h1 { font-size: var(--asa-typography-scale-3xl); } }`;
    const bands = content.features
      .map((f) => `<section class="fs-band"><div class="fs-in"><span class="rule"></span><h3>${esc(f.title)}</h3><p>${esc(f.body)}</p></div></section>`)
      .join("");
    const body = `<div class="wrap">
<header class="site-header">${brandLockup(content)}${ctas(content)}</header>
<main><section class="fs-hero">${content.eyebrow ? `<p class="eyebrow">${esc(content.eyebrow)}</p>` : ""}<h1>${esc(content.headline)}</h1>${content.subhead ? `<p class="subhead">${esc(content.subhead)}</p>` : ""}${ctas(content)}</section>
<section class="fs-show">${heroPanel(content)}</section></main>
</div>
${bands}
<div class="wrap"><footer class="site-footer">${esc(content.footer ?? content.brandName)}</footer></div>`;
    return docShell(content.brandName, ds, css, body);
  },
};

// ─── Template D: bento-grid (modular tiles) ──────────────────────────────────────────────────────

const bentoGrid: Template = {
  id: "bento-grid",
  name: "Bento Grid",
  fitsLayoutStances: ["dashboard-modular", "hud-overlay", "hard-shadow-cards", "blob-organic", "riveted-panel-gauge", "titleblock-schematic"],
  render(ds, content) {
    const css = `${BASE_CSS}
.bento { display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: minmax(150px, auto); gap: var(--asa-space-md); padding: var(--asa-space-xl) 0 var(--asa-space-2xl); }
.tile { border: 1px solid color-mix(in oklab, var(--asa-color-fg) 14%, var(--asa-color-bg)); border-radius: var(--asa-radius-lg); padding: var(--asa-space-lg); background: var(--asa-color-surface); display: flex; flex-direction: column; justify-content: space-between; gap: var(--asa-space-sm); }
.tile-lead { grid-column: span 2; background: var(--asa-color-accent); color: var(--asa-color-bg); }
.tile-lead h1 { font-size: var(--asa-typography-scale-2xl); color: var(--asa-color-bg); }
.tile-lead p { color: color-mix(in oklab, var(--asa-color-bg) 85%, var(--asa-color-accent)); }
.tile-hero { grid-column: span 2; grid-row: span 2; padding: 0; overflow: hidden; position: relative; }
.tile-hero .cap { position: absolute; inset: auto 0 0 0; padding: var(--asa-space-md) var(--asa-space-lg); font-family: var(--asa-typography-bodyFamily); text-transform: uppercase; letter-spacing: .12em; font-size: var(--asa-typography-scale-sm); color: var(--asa-color-bg); background: linear-gradient(transparent, color-mix(in oklab, var(--asa-color-fg) 82%, transparent)); }
.tile h3 { font-size: var(--asa-typography-scale-lg); }
.tile p { color: color-mix(in oklab, var(--asa-color-fg) 78%, var(--asa-color-bg)); font-size: var(--asa-typography-scale-sm); }
.tile-cta { background: var(--asa-color-fg); color: var(--asa-color-bg); justify-content: center; }
.tile-cta a { color: var(--asa-color-bg); border-color: var(--asa-color-bg); }
@media (max-width: 720px) { .bento { grid-template-columns: 1fr 1fr; } .tile-hero, .tile-lead { grid-column: span 2; } }`;
    const cells = content.features.slice(0, 3).map((f) => `<article class="tile"><h3>${esc(f.title)}</h3><p>${esc(f.body)}</p></article>`).join("");
    const body = `<div class="wrap">
<header class="site-header">${brandLockup(content)}${content.ctaSecondary ? `<a class="btn btn-ghost" href="#learn-more">${esc(content.ctaSecondary)}</a>` : ""}</header>
<main class="bento">
<section class="tile tile-lead">${content.eyebrow ? `<p class="eyebrow" style="color:inherit;opacity:.85">${esc(content.eyebrow)}</p>` : ""}<h1>${esc(content.headline)}</h1>${content.subhead ? `<p>${esc(content.subhead)}</p>` : ""}</section>
<div class="tile tile-hero">${heroPanel(content)}<span class="cap">${esc(content.brandName)}</span></div>
${cells}
<div class="tile tile-cta">${content.ctaPrimary ? `<a class="btn btn-primary" href="#get-started" style="background:var(--asa-color-accent);border-color:var(--asa-color-accent);color:var(--asa-color-bg)">${esc(content.ctaPrimary)}</a>` : `<span>${esc(content.brandName)}</span>`}</div>
</main>
<footer class="site-footer">${esc(content.footer ?? content.brandName)}</footer>
</div>`;
    return docShell(content.brandName, ds, css, body);
  },
};

// ─── Template E: poster-hero (type-as-hero) ──────────────────────────────────────────────────────

const posterHero: Template = {
  id: "poster-hero",
  name: "Poster Hero",
  fitsLayoutStances: ["full-bleed-3d", "symmetrical-ornament", "fractured", "broken-grid", "swiss-grid", "letterboxed-hero", "mythic-tableau", "parallax-diorama", "greenhouse-triptych"],
  render(ds, content) {
    const css = `${BASE_CSS}
.poster { min-height: 74vh; display: flex; flex-direction: column; justify-content: center; padding: var(--asa-space-2xl) 0; }
.poster h1 { font-size: clamp(3rem, 12vw, 9rem); line-height: .9; letter-spacing: -.03em; text-transform: uppercase; }
.poster .eyebrow { font-size: var(--asa-typography-scale-lg); }
.poster .subhead { max-width: 40rem; font-size: var(--asa-typography-scale-xl); margin-top: var(--asa-space-xl); color: color-mix(in oklab, var(--asa-color-fg) 78%, var(--asa-color-bg)); }
.poster .cta-row { margin-top: var(--asa-space-xl); }
.poster-media { height: 44vh; min-height: 320px; margin: var(--asa-space-xl) 0; }
.poster-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--asa-space-xl); padding: var(--asa-space-2xl) 0; border-top: 3px solid var(--asa-color-fg); }
@media (max-width: 640px) { .poster-strip { grid-template-columns: 1fr; } }`;
    const body = `<div class="wrap">
<header class="site-header">${brandLockup(content)}${ctas(content)}</header>
<main>
<section class="poster">${content.eyebrow ? `<p class="eyebrow">${esc(content.eyebrow)}</p>` : ""}<h1>${esc(content.headline)}</h1>${content.subhead ? `<p class="subhead">${esc(content.subhead)}</p>` : ""}${ctas(content)}</section>
<section class="poster-media">${heroPanel(content)}</section>
<section class="poster-strip" aria-label="Highlights">${featureCells(content, 3)}</section>
</main>
<footer class="site-footer">${esc(content.footer ?? content.brandName)}</footer>
</div>`;
    return docShell(content.brandName, ds, css, body);
  },
};

// ─── Template F: console-frame (OS-window + scanline chrome) ─────────────────────────────────────

const consoleFrame: Template = {
  id: "console-frame",
  name: "Console Frame",
  fitsLayoutStances: ["scan-lines-chrome-frame", "hud-overlay", "riveted-panel-gauge"],
  render(ds, content) {
    const css = `${BASE_CSS}
.console { max-width: 70rem; margin: var(--asa-space-2xl) auto; border: 1px solid color-mix(in oklab, var(--asa-color-fg) 30%, var(--asa-color-bg)); border-radius: var(--asa-radius-md); overflow: hidden; background: var(--asa-color-surface); box-shadow: 0 24px 70px -34px rgba(0,0,0,.55); }
.titlebar { display: flex; align-items: center; gap: .5rem; padding: .6rem var(--asa-space-md); border-bottom: 1px solid color-mix(in oklab, var(--asa-color-fg) 20%, var(--asa-color-bg)); background: color-mix(in oklab, var(--asa-color-fg) 8%, var(--asa-color-bg)); }
.tb-dot { width: 11px; height: 11px; border-radius: 50%; background: var(--asa-color-muted); }
.tb-dot.a { background: var(--asa-color-accent); }
.titlebar .t { font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-sm); color: var(--asa-color-muted); margin-left: .5rem; }
.screen { padding: var(--asa-space-2xl); position: relative; }
.screen > * { position: relative; z-index: 1; }
.screen::after { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none; background: repeating-linear-gradient(color-mix(in oklab, var(--asa-color-fg) 7%, transparent) 0 1px, transparent 1px 3px); }
.screen .prompt { font-family: var(--asa-typography-monoFamily); color: var(--asa-color-accent); }
.screen h1 { font-size: var(--asa-typography-scale-3xl); margin-top: var(--asa-space-sm); }
.screen .subhead { color: color-mix(in oklab, var(--asa-color-fg) 82%, var(--asa-color-bg)); margin-top: var(--asa-space-md); max-width: 44rem; }
.screen .features { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--asa-space-lg); margin-top: var(--asa-space-2xl); }
@media (max-width: 640px) { .screen .features { grid-template-columns: 1fr; } }`;
    const body = `<div class="wrap">
<header class="site-header">${brandLockup(content)}${ctas(content)}</header>
<main class="console">
<div class="titlebar"><span class="tb-dot a"></span><span class="tb-dot"></span><span class="tb-dot"></span><span class="t">${esc(content.brandName)} — session</span></div>
<div class="screen">
<p class="prompt">&gt; ${esc(content.eyebrow ?? content.brandName)}</p>
<h1>${esc(content.headline)}</h1>
${content.subhead ? `<p class="subhead">${esc(content.subhead)}</p>` : ""}
${ctas(content)}
<div class="features" aria-label="Highlights">${featureCells(content, 3)}</div>
</div>
</main>
<footer class="site-footer">${esc(content.footer ?? content.brandName)}</footer>
</div>`;
    return docShell(content.brandName, ds, css, body);
  },
};

// ─── Template G: dense-index (brutalist packed grid) ─────────────────────────────────────────────

const denseIndex: Template = {
  id: "dense-index",
  name: "Dense Index",
  fitsLayoutStances: ["packed-info-overload", "broadsheet-columns", "fractured", "swiss-grid", "titleblock-schematic"],
  render(ds, content) {
    const css = `${BASE_CSS}
.masthead { border-bottom: 4px solid var(--asa-color-fg); padding: var(--asa-space-lg) 0 var(--asa-space-md); }
.masthead h1 { font-size: clamp(2.5rem, 7vw, 5rem); line-height: .95; text-transform: uppercase; letter-spacing: -.02em; }
.masthead .subhead { max-width: 44rem; margin-top: var(--asa-space-sm); color: color-mix(in oklab, var(--asa-color-fg) 80%, var(--asa-color-bg)); }
.meta-row { display: flex; flex-wrap: wrap; gap: var(--asa-space-lg); font-family: var(--asa-typography-monoFamily); font-size: var(--asa-typography-scale-sm); color: var(--asa-color-muted); padding: var(--asa-space-sm) 0; border-bottom: 1px solid var(--asa-color-fg); }
.meta-row a { color: var(--asa-color-accent); text-decoration: none; }
.dense-media { height: 280px; border-bottom: 1px solid var(--asa-color-fg); }
.grid-dense { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); border-left: 1px solid var(--asa-color-fg); }
.cell { border-right: 1px solid var(--asa-color-fg); border-bottom: 1px solid var(--asa-color-fg); padding: var(--asa-space-lg); }
.cell h3 { font-size: var(--asa-typography-scale-lg); text-transform: uppercase; }
.cell p { font-size: var(--asa-typography-scale-sm); color: color-mix(in oklab, var(--asa-color-fg) 78%, var(--asa-color-bg)); margin-top: var(--asa-space-xs); }
.cell.wide { grid-column: 1 / -1; background: var(--asa-color-accent); color: var(--asa-color-bg); display: flex; align-items: center; justify-content: space-between; gap: var(--asa-space-lg); }
.cell.wide a { color: var(--asa-color-bg); border-color: var(--asa-color-bg); }`;
    const cells = content.features.map((f) => `<article class="cell"><h3>${esc(f.title)}</h3><p>${esc(f.body)}</p></article>`).join("");
    const body = `<div class="wrap">
<header class="site-header">${brandLockup(content)}${content.ctaSecondary ? `<a class="btn btn-ghost" href="#learn-more">${esc(content.ctaSecondary)}</a>` : ""}</header>
<main>
<section class="masthead"><h1>${esc(content.headline)}</h1>${content.subhead ? `<p class="subhead">${esc(content.subhead)}</p>` : ""}</section>
<div class="meta-row"><span>${esc(content.eyebrow ?? content.brandName)}</span><span>${esc(content.brandName)}</span>${content.ctaPrimary ? `<a href="#get-started">${esc(content.ctaPrimary)} →</a>` : ""}</div>
<section class="dense-media">${heroPanel(content)}</section>
<section class="grid-dense" aria-label="Highlights">
${cells}
<div class="cell wide"><h3>${esc(content.brandName)}</h3>${content.ctaPrimary ? `<a class="btn" href="#get-started">${esc(content.ctaPrimary)}</a>` : ""}</div>
</section>
</main>
<footer class="site-footer">${esc(content.footer ?? content.brandName)}</footer>
</div>`;
    return docShell(content.brandName, ds, css, body);
  },
};

// ─── Template H: collage-stack (rotated, layered blocks) ─────────────────────────────────────────

const collageStack: Template = {
  id: "collage-stack",
  name: "Collage Stack",
  fitsLayoutStances: ["torn-layered-collage", "diagonal-constructivist", "fractured"],
  render(ds, content) {
    const css = `${BASE_CSS}
.collage { padding: var(--asa-space-2xl) 0; }
.block { border: 2px solid var(--asa-color-fg); box-shadow: 8px 8px 0 var(--asa-color-fg); background: var(--asa-color-bg); padding: var(--asa-space-xl); }
.b-title { position: relative; z-index: 3; max-width: 34rem; transform: rotate(-2deg); background: var(--asa-color-accent); color: var(--asa-color-bg); }
.b-title h1 { font-size: var(--asa-typography-scale-4xl); color: var(--asa-color-bg); }
.b-title .subhead { margin-top: var(--asa-space-md); color: color-mix(in oklab, var(--asa-color-bg) 88%, var(--asa-color-accent)); }
.b-title .cta-row { margin-top: var(--asa-space-lg); }
.b-title .btn { border-color: var(--asa-color-bg); color: var(--asa-color-bg); }
.b-media { position: relative; z-index: 2; margin: -2.5rem 0 0 auto; width: min(62%, 32rem); height: 300px; transform: rotate(2deg); overflow: hidden; padding: 0; }
.b-cards { display: flex; flex-wrap: wrap; gap: var(--asa-space-lg); margin-top: var(--asa-space-2xl); position: relative; z-index: 4; }
.b-card { flex: 1 1 220px; transform: rotate(-1deg); }
.b-card:nth-child(even) { transform: rotate(1.5deg); background: var(--asa-color-surface); }
.b-card h3 { font-size: var(--asa-typography-scale-lg); }
.b-card p { font-size: var(--asa-typography-scale-sm); margin-top: var(--asa-space-xs); color: color-mix(in oklab, var(--asa-color-fg) 78%, var(--asa-color-bg)); }
@media (max-width: 640px) { .b-title, .b-media, .b-card { transform: none; } .b-media { width: 100%; margin: var(--asa-space-lg) 0 0; } }`;
    const cards = content.features.map((f) => `<article class="block b-card"><h3>${esc(f.title)}</h3><p>${esc(f.body)}</p></article>`).join("");
    const body = `<div class="wrap">
<header class="site-header">${brandLockup(content)}${ctas(content)}</header>
<main class="collage">
<section class="block b-title">${content.eyebrow ? `<p class="eyebrow" style="color:inherit;opacity:.85">${esc(content.eyebrow)}</p>` : ""}<h1>${esc(content.headline)}</h1>${content.subhead ? `<p class="subhead">${esc(content.subhead)}</p>` : ""}${ctas(content)}</section>
<section class="block b-media">${heroPanel(content)}</section>
<section class="b-cards" aria-label="Highlights">${cards}</section>
</main>
<footer class="site-footer">${esc(content.footer ?? content.brandName)}</footer>
</div>`;
    return docShell(content.brandName, ds, css, body);
  },
};

// ─── The family + selection ──────────────────────────────────────────────────────────────────────

export const TEMPLATES: readonly Template[] = [
  editorialHero,
  splitShowcase,
  featureStack,
  bentoGrid,
  posterHero,
  consoleFrame,
  denseIndex,
  collageStack,
];

const byId = new Map(TEMPLATES.map((t) => [t.id, t]));
export const getTemplate = (id: string): Template | undefined => byId.get(id);

/** Positive modulo — wrap any (even negative) index into [0, n). */
const wrapIndex = (i: number, n: number): number => ((Math.trunc(i) % n) + n) % n;

/** Density biases which fitting skeleton lands (airy→densest-last, dense→shift forward). */
const DENSITY_BIAS: Record<Density, number> = { airy: 0, balanced: 1, dense: 2 };

/**
 * Pick a template deterministically for a layout stance. Rotates within the stance's fitting family by
 * `variant` (like paletteVariant) so repeated renders of the same stance don't all land on one skeleton.
 * When the resolved layout grammar is supplied, its `density` biases the pick — so two takes of one
 * stance that resolved different densities render different skeletons. Falls back to the whole set when
 * no skeleton declares the stance.
 */
export function pickTemplate(stance: LayoutStance, variant = 0, structure?: LayoutStructure): Template {
  const fits = TEMPLATES.filter((t) => t.fitsLayoutStances.includes(stance));
  const pool = fits.length > 0 ? fits : TEMPLATES;
  const bias = structure ? DENSITY_BIAS[structure.density] : 0;
  return pool[wrapIndex(variant + bias, pool.length)]!;
}
