/**
 * Interactive lens fragment (ASA V5, Lens Track B — the "bounded interactive lens").
 *
 * The page-filter registry (lens.ts, Track A) bakes STATIC optical post-FX into the page. This is the
 * INTERACTIVE sibling: a cursor-following circular loupe that magnifies the art beneath it — the
 * premium, tactile "thousand-dollar" interaction (think Awwwards product zoom / editorial hero loupe).
 *
 * Honest cross-browser bound (from the roadmap): a LIVE full-page fisheye of the real DOM is NOT
 * achievable cross-browser (Safari taints foreignObject; backdrop-filter can't geometrically displace
 * arbitrary DOM). So Track B is scoped to a BOUNDED IMAGE: a magnifier over a hero still. That is a
 * genuine optical zoom (a second, zoomed copy of the image painted inside the glass) — robust in every
 * browser, no GPU, no key, no canvas. The glass rim tints from the identity's accent token.
 *
 * The fragment mirrors the cinemagraph-fragment pattern: a self-contained <figure> + a tiny IIFE keyed
 * to a unique id, so multiple lenses coexist on one page with no global collisions.
 *
 * A11y + input safety:
 *   - The loupe activates ONLY for fine pointers with hover (matchMedia '(hover: hover) and
 *     (pointer: fine)') — on touch/coarse pointers it never shows, so it never hijacks scrolling; the
 *     base image simply displays normally.
 *   - The base <img> carries alt text; the glass is aria-hidden (pure decoration).
 *   - The follow is instantaneous (no autonomous motion); only the opacity fade-in is a transition, and
 *     it is dropped under prefers-reduced-motion.
 */

import { jsonForScript } from "./embed-util.js";

/** Escape a value for safe use inside a double-quoted HTML attribute. */
function escAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export interface LensFragmentOptions {
  /** Unique id (drives the element id + IIFE scoping) so multiple lenses coexist on one page. */
  id: string;
  /** Accent hex for the glass rim (from the identity's --asa-color-accent token). Default a neutral. */
  accent?: string;
  /** Magnification factor of the loupe. Default 2.4 (clamped to [1.4, 4]). */
  zoom?: number;
  /** Loupe diameter in CSS px. Default 190 (clamped to [90, 340]). */
  diameter?: number;
  /**
   * CSS `aspect-ratio` (e.g. "16 / 9"). When set the figure is width:100% at that aspect and the base
   * image is object-fit:cover; the loupe magnify math is cover-aware, so the zoom stays exact. Omit →
   * the image's natural aspect (width:100%, height:auto).
   */
  aspectCss?: string;
  /** Accessible alt text for the base image. Defaults to "interactive lens". */
  label?: string;
}

/**
 * Build an EMBEDDABLE interactive magnifier-lens fragment over `imageUrl` (a browser-loadable URL — a
 * provider https URL or a data URI). Pure: same inputs → same HTML. The loupe paints a zoomed copy of
 * the SAME image, positioned so the point under the cursor sits at the loupe's centre.
 */
export function buildLensFragment(imageUrl: string, opts: LensFragmentOptions): string {
  if (!imageUrl) throw new Error("buildLensFragment: no imageUrl");
  const rootId = `asa-lens-${opts.id}`;
  const zoom = clamp(opts.zoom ?? 2.4, 1.4, 4);
  const D = Math.round(clamp(opts.diameter ?? 190, 90, 340));
  const accent = opts.accent && /^#|^var\(|^rgb|^hsl|^color/.test(opts.accent) ? opts.accent : "#8b8b8b";
  const label = (opts.label ?? "interactive lens").replace(/[<>&"]/g, "");

  const srcJson = jsonForScript(imageUrl);
  // The glass rim: an accent ring + a soft cast shadow + an inner specular highlight so it reads as a
  // physical piece of glass. Colours derive from the accent token (color-mix keeps it on-brand).
  const glassStyle = [
    "position:absolute",
    "top:0",
    "left:0",
    `width:${D}px`,
    `height:${D}px`,
    "border-radius:50%",
    "pointer-events:none",
    "opacity:0",
    "background-repeat:no-repeat",
    "background-color:inherit",
    `box-shadow:0 0 0 2px color-mix(in oklab, ${accent} 62%, transparent),0 10px 34px rgba(0,0,0,.38),inset 0 2px 18px rgba(255,255,255,.32),inset 0 -8px 20px rgba(0,0,0,.22)`,
  ].join(";");

  // aspectCss → a fixed-aspect figure with a cover-fit base image; else the image's natural aspect.
  const figExtra = opts.aspectCss ? `;aspect-ratio:${opts.aspectCss}` : "";
  const baseStyle = opts.aspectCss ? "display:block;width:100%;height:100%;object-fit:cover" : "display:block;width:100%;height:auto";
  return `<figure class="asa-lens" id="${rootId}" style="position:relative;margin:0;max-width:100%;overflow:hidden;line-height:0${figExtra}">
<style>#${rootId} .asa-lens-glass{transition:opacity .18s ease}#${rootId}{cursor:crosshair}@media (prefers-reduced-motion: reduce){#${rootId} .asa-lens-glass{transition:none}}</style>
<img class="asa-lens-base" src="${escAttr(imageUrl)}" alt="${label}" loading="lazy" style="${baseStyle}"/>
<div class="asa-lens-glass" aria-hidden="true" style="${glassStyle}"></div>
<script>(function(){
var SRC=${srcJson};var Z=${zoom};var D=${D};
var root=document.getElementById(${JSON.stringify(rootId)});if(!root)return;
var base=root.querySelector('.asa-lens-base');var glass=root.querySelector('.asa-lens-glass');
if(!base||!glass)return;
var fine=(window.matchMedia&&matchMedia('(hover: hover) and (pointer: fine)').matches);
if(!fine)return;
glass.style.backgroundImage='url("'+SRC.replace(/"/g,'%22')+'")';
function hide(){glass.style.opacity='0';}
function move(e){
  var r=base.getBoundingClientRect();
  var x=e.clientX-r.left,y=e.clientY-r.top;
  if(x<0||y<0||x>r.width||y>r.height){hide();return;}
  // Cover-aware magnify: account for object-fit:cover's scale + centre-crop offset so the loupe frames
  // exactly what's under the cursor. Reduces to the identity mapping when the base is at natural aspect.
  var natW=base.naturalWidth||r.width,natH=base.naturalHeight||r.height;
  var s=Math.max(r.width/natW,r.height/natH);
  var dispW=natW*s,dispH=natH*s;
  var offX=(r.width-dispW)/2,offY=(r.height-dispH)/2;
  glass.style.backgroundSize=(dispW*Z)+'px '+(dispH*Z)+'px';
  glass.style.left=(x-D/2)+'px';
  glass.style.top=(y-D/2)+'px';
  glass.style.backgroundPosition='-'+((x-offX)*Z-D/2)+'px -'+((y-offY)*Z-D/2)+'px';
  glass.style.opacity='1';
}
root.addEventListener('pointermove',move);
root.addEventListener('pointerleave',hide);
})();</script>
</figure>`;
}

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

// ─── Token pattern fallback ────────────────────────────────────────────────────────────────────
//
// When no semantic image provider is configured (so no subject photo can be sourced), the lens still
// needs SOMETHING with magnifiable detail beneath it — a smooth gradient would magnify to nothing. This
// emits an on-brand procedural pattern (a fine dot-grid + concentric rings in the palette) as a data
// URI: always available (no key, no network), deterministic, and rich enough that the loupe reads as a
// real magnifier. Landscape 1600×900 so it seats like a hero.

export interface LensPatternColors {
  bg: string;
  accent: string;
  fg: string;
}

/**
 * A deterministic, magnifiable SVG pattern (dot-grid + rings) in the identity's palette, as a
 * `data:image/svg+xml,` URI. Pure. Colours are the token hexes (no hardcoded palette).
 */
export function tokenLensPatternDataUri(colors: LensPatternColors): string {
  const bg = colors.bg || "#0a0a0a";
  const accent = colors.accent || "#8b8b8b";
  const fg = colors.fg || "#f5f5f5";
  const W = 1600;
  const H = 900;

  // A dot every 40px (rows offset for a denser weave) + a few large rings for macro structure. Enough
  // high-frequency detail that a 2.4× loupe reveals crisp, satisfying edges.
  let dots = "";
  for (let y = 40, r = 0; y < H; y += 40, r++) {
    for (let x = r % 2 === 0 ? 40 : 60; x < W; x += 40) {
      dots += `<circle cx="${x}" cy="${y}" r="4"/>`;
    }
  }

  const rings = [
    `<circle cx="400" cy="450" r="210"/>`,
    `<circle cx="400" cy="450" r="140"/>`,
    `<circle cx="1180" cy="300" r="170"/>`,
    `<circle cx="1180" cy="640" r="120"/>`,
  ].join("");

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<rect width="${W}" height="${H}" fill="${bg}"/>` +
    `<g fill="${accent}" opacity="0.85">${dots}</g>` +
    `<g fill="none" stroke="${fg}" stroke-width="2" opacity="0.28">${rings}</g>` +
    `</svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
