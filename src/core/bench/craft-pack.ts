/**
 * Award-craft pack (ASA V5, Lens Track B follow-on) — the visible "thousand-dollar" motion layer.
 *
 * Sibling to the page-filter registry (lens.ts): where that injects STATIC optical post-FX, this injects
 * the INTERACTION-craft that reads as an Awwwards-tier site — kinetic type, a bespoke cursor, scroll-in
 * reveals, smooth anchor scrolling, and infinite marquees. Like the filter registry it is OPT-IN and
 * byte-lean: requesting no features returns empty css/js, so a page that wants none pays nothing.
 *
 * Contract (mirrors buildPageFilterRegistry): buildCraftPack(features) → { features, css, js }.
 *   • css — a block of `.asa-craft-*` / `.asa-<feature>` rules, injected into the skeleton <style>.
 *   • js  — ONE idempotent IIFE (only the requested sub-scripts) injected before </body>. Every
 *           sub-script is a NO-OP when its classes are absent, so shipping the pack never breaks a page
 *           that didn't use a given feature.
 *
 * Every animated feature ships a prefers-reduced-motion fallback (static / instant), and colour comes
 * from the identity's --asa-* tokens (never hardcoded), so a Tier-1 re-theme flows through for free.
 * The real, accessible DOM stays live under every effect — these enhance semantic HTML, never replace it.
 */

export type CraftFeature = "kinetic-type" | "magnetic-cursor" | "scroll-reveal" | "smooth-scroll" | "marquee";

export const CRAFT_FEATURES: CraftFeature[] = [
  "kinetic-type",
  "magnetic-cursor",
  "scroll-reveal",
  "smooth-scroll",
  "marquee",
];

export function isCraftFeature(s: unknown): s is CraftFeature {
  return typeof s === "string" && (CRAFT_FEATURES as string[]).includes(s);
}

/** The class the agent adds to opt an element into a feature (kebab feature name). */
export function craftClass(feature: CraftFeature): string {
  return `asa-${feature}`;
}

export interface CraftPack {
  /** The requested features (request order, de-duplicated, unknowns dropped). */
  features: CraftFeature[];
  /** CSS rules for the requested features — inject into the skeleton <style>. */
  css: string;
  /** ONE idempotent IIFE for the requested features — inject before </body>. Empty when none need JS. */
  js: string;
}

// ─── Per-feature CSS ─────────────────────────────────────────────────────────────────────────────

const CSS: Record<CraftFeature, string> = {
  // Kinetic type: each word is wrapped (by the JS) in .asa-word and staggered in on scroll-in. The word
  // spans start hidden + nudged down; the parent gaining .asa-in releases them. Reduced-motion → visible,
  // no transform, no transition.
  "kinetic-type": `.asa-kinetic-type{overflow:hidden}
.asa-kinetic-type .asa-word{display:inline-block;will-change:transform,opacity;opacity:0;transform:translateY(0.7em) rotate(2deg);transition:opacity .6s ease,transform .7s cubic-bezier(.22,1,.36,1);transition-delay:calc(var(--asa-i,0)*45ms)}
.asa-kinetic-type.asa-in .asa-word{opacity:1;transform:none}
@media (prefers-reduced-motion: reduce){.asa-kinetic-type .asa-word{opacity:1;transform:none;transition:none}}`,

  // Magnetic cursor: a bespoke dot + trailing ring, tinted from the accent token. The JS creates the two
  // nodes; this styles them + hides the native cursor ONLY where the custom one is active (fine pointers).
  "magnetic-cursor": `.asa-cursor-dot,.asa-cursor-ring{position:fixed;top:0;left:0;pointer-events:none;z-index:9999;border-radius:50%;transform:translate(-50%,-50%);opacity:0;transition:opacity .3s ease}
.asa-cursor-dot{width:7px;height:7px;background:var(--asa-color-accent,#fff)}
.asa-cursor-ring{width:34px;height:34px;border:1.5px solid color-mix(in oklab, var(--asa-color-accent,#fff) 70%, transparent);transition:width .25s ease,height .25s ease,opacity .3s ease}
.asa-cursor-active{width:52px;height:52px;background:color-mix(in oklab, var(--asa-color-accent,#fff) 14%, transparent)}
@media (hover: hover) and (pointer: fine){body.asa-magnetic-cursor{cursor:none}}
@media (prefers-reduced-motion: reduce){.asa-cursor-ring{transition:opacity .3s ease}}`,

  // Scroll reveal: any element fades + slides up when it enters the viewport (one shared observer with
  // kinetic-type). Reduced-motion → visible immediately, no transition.
  "scroll-reveal": `.asa-scroll-reveal{opacity:0;transform:translateY(26px);transition:opacity .7s ease,transform .8s cubic-bezier(.22,1,.36,1);transition-delay:var(--asa-reveal-delay,0ms)}
.asa-scroll-reveal.asa-in{opacity:1;transform:none}
@media (prefers-reduced-motion: reduce){.asa-scroll-reveal{opacity:1;transform:none;transition:none}}`,

  // Smooth scroll: purely CSS, gated on no-preference so reduced-motion users get instant jumps. scroll-
  // padding leaves room for a sticky header. No JS, no class — a page-wide behaviour.
  "smooth-scroll": `@media (prefers-reduced-motion: no-preference){html{scroll-behavior:smooth}}
html{scroll-padding-top:5rem}`,

  // Marquee: an infinite horizontal ticker. The JS duplicates the track once so the loop is seamless; the
  // keyframe slides the (doubled) track by -50%. Reduced-motion → paused + horizontally scrollable.
  marquee: `.asa-marquee{overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}
.asa-marquee-track{display:inline-flex;flex-wrap:nowrap;gap:var(--asa-marquee-gap,2.5rem);white-space:nowrap;will-change:transform;animation:asa-marquee-scroll var(--asa-marquee-dur,26s) linear infinite}
.asa-marquee:hover .asa-marquee-track{animation-play-state:paused}
@keyframes asa-marquee-scroll{to{transform:translateX(-50%)}}
@media (prefers-reduced-motion: reduce){.asa-marquee{overflow-x:auto}.asa-marquee-track{animation:none}}`,
};

// ─── Per-feature JS (each sub-script is an idempotent no-op when its classes are absent) ────────────

// scroll-reveal + kinetic-type share ONE IntersectionObserver. This helper is emitted when EITHER is
// requested; the reveal/kinetic sub-scripts below register their targets against it.
const IO_HELPER = `var __asaIO=window.__asaIO||(window.__asaIO=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('asa-in');__asaIO.unobserve(e.target);}});},{rootMargin:'0px 0px -8% 0px',threshold:0.12}));`;

const JS: Partial<Record<CraftFeature, string>> = {
  "kinetic-type": `document.querySelectorAll('.asa-kinetic-type').forEach(function(el){
if(el.dataset.asaSplit)return;el.dataset.asaSplit='1';
var words=el.textContent.split(/(\\s+)/);el.textContent='';
var i=0;words.forEach(function(w){
if(/^\\s+$/.test(w)){el.appendChild(document.createTextNode(w));return;}
if(!w)return;var s=document.createElement('span');s.className='asa-word';s.style.setProperty('--asa-i',i++);s.textContent=w;el.appendChild(s);
});
__asaIO.observe(el);
});`,
  "scroll-reveal": `document.querySelectorAll('.asa-scroll-reveal').forEach(function(el){__asaIO.observe(el);});`,
  "magnetic-cursor": `(function(){
if(!(window.matchMedia&&matchMedia('(hover: hover) and (pointer: fine)').matches))return;
if(document.querySelector('.asa-cursor-dot'))return;
var dot=document.createElement('div');dot.className='asa-cursor-dot';
var ring=document.createElement('div');ring.className='asa-cursor-ring';
document.body.appendChild(dot);document.body.appendChild(ring);
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
var mx=0,my=0,rx=0,ry=0,shown=false;
addEventListener('pointermove',function(e){mx=e.clientX;my=e.clientY;dot.style.left=mx+'px';dot.style.top=my+'px';if(reduce){ring.style.left=mx+'px';ring.style.top=my+'px';}if(!shown){shown=true;dot.style.opacity='1';ring.style.opacity='1';}},{passive:true});
addEventListener('pointerdown',function(){ring.classList.add('asa-cursor-active');});
addEventListener('pointerup',function(){ring.classList.remove('asa-cursor-active');});
document.querySelectorAll('a,button,.asa-magnetic,[data-asa-magnetic]').forEach(function(t){
t.addEventListener('pointerenter',function(){ring.classList.add('asa-cursor-active');});
t.addEventListener('pointerleave',function(){ring.classList.remove('asa-cursor-active');});
});
if(!reduce){(function loop(){rx+=(mx-rx)*0.18;ry+=(my-ry)*0.18;ring.style.left=rx+'px';ring.style.top=ry+'px';requestAnimationFrame(loop);})();}
})();`,
  marquee: `document.querySelectorAll('.asa-marquee-track').forEach(function(t){
if(t.dataset.asaDoubled)return;t.dataset.asaDoubled='1';
var kids=Array.prototype.slice.call(t.childNodes);
kids.forEach(function(k){t.appendChild(k.cloneNode(true));});
});`,
};

/**
 * Build the opt-in award-craft pack from a set of requested features. Pure + deterministic; order
 * preserved, deduped, unknown features ignored. No features → empty css/js (a craft-free page pays
 * nothing).
 */
export function buildCraftPack(features: readonly CraftFeature[]): CraftPack {
  const seen = new Set<CraftFeature>();
  const ordered: CraftFeature[] = [];
  for (const f of features) {
    if (isCraftFeature(f) && !seen.has(f)) {
      seen.add(f);
      ordered.push(f);
    }
  }
  if (ordered.length === 0) return { features: [], css: "", js: "" };

  const css = ordered.map((f) => CSS[f]).join("\n");

  // Assemble the JS: the shared IntersectionObserver helper first (only when a feature needs it), then
  // each requested feature's sub-script, all inside one DOMContentLoaded-safe IIFE.
  const needsIO = ordered.includes("kinetic-type") || ordered.includes("scroll-reveal");
  const parts: string[] = [];
  if (needsIO) parts.push(IO_HELPER);
  for (const f of ordered) {
    const snippet = JS[f];
    if (snippet) parts.push(snippet);
  }

  const js = parts.length
    ? `<script>(function(){function __asaInit(){\n${parts.join("\n")}\n}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',__asaInit);else __asaInit();})();</script>`
    : "";

  return { features: ordered, css, js };
}
