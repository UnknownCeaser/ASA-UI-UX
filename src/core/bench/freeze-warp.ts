/**
 * Freeze-warp transition (ASA V5, Lens Wave 3) — a one-shot cinematic warp-in reveal.
 *
 * The honest cross-browser bound (from the roadmap): a LIVE, interactive, selectable full-page fisheye
 * is NOT achievable cross-browser. The fisheye survives only as a ONE-SHOT transition — so this is it:
 * a container settles into place on load with a lens-warp reveal, then the warp is removed entirely (the
 * settled page pays zero filter cost and is fully interactive).
 *
 * Robustness ladder (why this ships where a feImage radial map would not — that shipped invisible in
 * Chromium, the vignette lesson):
 *   • ALWAYS (100% cross-browser): a CSS transform `scale()`-from-centre + opacity settle. This radial
 *     zoom IS the "lens" character and carries the effect everywhere on its own.
 *   • ENHANCEMENT (Chromium/Firefox): a feTurbulence→feDisplacementMap ripple (the SAME primitives as the
 *     verified liquid-glass effect) whose displacement `scale` is JS-ramped peak→0, adding an organic
 *     warp on top of the zoom. If the filter no-ops anywhere, the CSS settle still delivers the reveal.
 *   • prefers-reduced-motion → the target is shown instantly (no zoom, no ripple, no filter).
 *
 * The agent opts a container in by adding class="asa-warp-in" (typically the hero or <main>). Injected
 * into the skeleton like the filter registry / craft pack: { defs, css, js }, all opt-in + byte-lean.
 */

export interface FreezeWarp {
  /** Hidden inline <svg><defs> holding the ripple filter. Empty when disabled. */
  defs: string;
  /** The .asa-warp-in from/to state + settle transition + reduced-motion guard. Empty when disabled. */
  css: string;
  /** The one-shot warp-in IIFE (ramps the ripple, toggles the settle, then clears the filter). */
  js: string;
}

const FILTER_ID = "asa-freeze-warp";

/**
 * Build the freeze-warp transition module. `enabled=false` (default) → all-empty (a page that doesn't
 * want it is byte-identical to baseline). Pure + deterministic.
 *
 * @param enabled  wire the transition into the page.
 */
export function buildFreezeWarp(enabled: boolean): FreezeWarp {
  if (!enabled) return { defs: "", css: "", js: "" };

  // The ripple filter — feTurbulence drives feDisplacementMap, exactly like liquid-glass (proven to
  // paint in Chromium). scale starts at 0; the JS ramps it peak→0 so the ripple settles OUT.
  const defs = `<svg class="asa-warp-defs" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden" xmlns="http://www.w3.org/2000/svg"><defs>
<filter id="${FILTER_ID}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.009 0.013" numOctaves="2" seed="11" result="warpNoise"/>
<feDisplacementMap in="SourceGraphic" in2="warpNoise" scale="0" xChannelSelector="R" yChannelSelector="G"/>
</filter>
</defs></svg>`;

  // The CSS carries the always-on part: a radial zoom + fade from-state that settles when .asa-warp-done
  // is added. Reduced-motion forces the final state immediately (no zoom, no filter, no transition).
  const css = `.asa-warp-in{opacity:0;transform:scale(1.14);transition:opacity .9s ease,transform 1.1s cubic-bezier(.16,1,.3,1);will-change:transform,opacity;transform-origin:center}
.asa-warp-in.asa-warp-done{opacity:1;transform:none}
@media (prefers-reduced-motion: reduce){.asa-warp-in{opacity:1;transform:none;filter:none;transition:none}}`;

  // The IIFE: on DOM-ready, reveal every .asa-warp-in. Reduced-motion → instant. Otherwise apply the
  // shared ripple filter, trigger the CSS settle, ramp the shared displacement scale peak→0 over the
  // duration (easeOutCubic), then strip the filter so the settled page has zero filter cost.
  const js = `<script>(function(){
function __asaWarp(){
var targets=[].slice.call(document.querySelectorAll('.asa-warp-in'));
if(!targets.length)return;
var reduce=(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
if(reduce){targets.forEach(function(el){el.classList.add('asa-warp-done');});return;}
var disp=document.querySelector('#${FILTER_ID} feDisplacementMap');
var PEAK=48,DUR=950;
targets.forEach(function(el){el.style.filter='url(#${FILTER_ID})';});
// force reflow so the from-state paints before we toggle the settle
void document.body.offsetWidth;
requestAnimationFrame(function(){targets.forEach(function(el){el.classList.add('asa-warp-done');});});
var t0=null;
function ramp(ts){if(t0===null)t0=ts;var k=Math.min(1,(ts-t0)/DUR);var e=1-Math.pow(1-k,3);
if(disp)disp.setAttribute('scale',(PEAK*(1-e)).toFixed(2));
if(k<1){requestAnimationFrame(ramp);}else{targets.forEach(function(el){el.style.filter='';});}}
requestAnimationFrame(ramp);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',__asaWarp);else __asaWarp();
})();</script>`;

  return { defs, css, js };
}
