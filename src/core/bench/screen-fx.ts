/**
 * Screen FX (ASA V5) — the ascii-video PostFX pass-stack, as an ASA design-agent tool.
 *
 * The bench's Tier-B finish (bloom / chromatic aberration / vignette / CRT scanlines / film grain /
 * gradient grade) is a declarative, JSON-serializable `PostChain` of typed passes (ascii-engine/postfx).
 * Those passes composite onto a Canvas-2D, so — exactly like generate_cinemagraph / add_mirror_hero — a
 * screen-fx becomes a self-contained <canvas> fragment: it loads a hero image, draws it, and runs the
 * chain in the browser via an EMBEDDED runtime that mirrors postfx.ts's apply logic pass-for-pass.
 *
 * The SPEC is the editable artifact (the chain is emitted as JSON in the fragment); the raster is just its
 * render target — the same thesis postfx.ts holds. Robustness ladder: canvas 2D present → the chain runs
 * (grain animates via rAF); prefers-reduced-motion → ONE static pass; image/context failure → the plain
 * <img> shows through (the hero always reads).
 *
 * NOTE: barrel/CRT-curvature warp is intentionally absent — it needs a per-pixel mesh remap (WebGL) and
 * was never built in the bench. "CRT" here is scanlines + chroma + vignette (+ bloom), not screen curvature.
 */

import { normalizeChain, type BlendMode, type PostChain, type PostPass } from "./ascii-engine/postfx.js";
import { PALETTES, type PaletteName } from "./ascii-engine/colors.js";
import { jsonForScript } from "./embed-util.js";

export type ScreenFxPreset = "crt" | "bloom" | "film" | "vhs" | "dreamy" | "grade";

/** Well-tuned pass-stacks per preset (each a real PostChain; the agent picks by name). */
export const SCREEN_FX_PRESETS: Record<ScreenFxPreset, PostChain> = {
  // A CRT monitor: bright halo, RGB fringing, dark scanlines, a rounded-off vignette. (No curvature — see file note.)
  crt: [
    { kind: "bloom", threshold: 0.55, radius: 5, strength: 0.5 },
    { kind: "chromatic", offset: 2.5, angle: 0 },
    { kind: "scanlines", intensity: 0.28, period: 4 },
    { kind: "vignette", amount: 0.5, softness: 0.55 },
  ],
  // Dreamy glow: a strong soft bloom + a gentle vignette.
  bloom: [
    { kind: "bloom", threshold: 0.45, radius: 10, strength: 0.85 },
    { kind: "vignette", amount: 0.4, softness: 0.6 },
  ],
  // Analog film: warm grade, gentle vignette, fine grain.
  film: [
    { kind: "gradientOverlay", palette: "ember", blend: "soft-light", opacity: 0.35 },
    { kind: "vignette", amount: 0.5, softness: 0.5 },
    { kind: "grain", amount: 0.22 },
  ],
  // VHS: heavy chroma smear, scanlines, coarse grain.
  vhs: [
    { kind: "chromatic", offset: 6, angle: 0 },
    { kind: "scanlines", intensity: 0.35, period: 3 },
    { kind: "grain", amount: 0.35 },
  ],
  // Ethereal: soft bloom + a cool colour wash.
  dreamy: [
    { kind: "bloom", threshold: 0.4, radius: 14, strength: 0.7 },
    { kind: "gradientOverlay", palette: "ice", blend: "screen", opacity: 0.28 },
  ],
  // A pure colour grade (no texture): a diagonal gradient map at soft-light.
  grade: [{ kind: "gradientOverlay", palette: "sunset", blend: "soft-light", opacity: 0.4 }],
};

export const SCREEN_FX_PRESET_NAMES = Object.keys(SCREEN_FX_PRESETS) as ScreenFxPreset[];

/** Keys that read as an effect's "strength", scaled by the intensity knob (then re-clamped by normalize). */
const STRENGTH_KEYS = ["strength", "amount", "intensity", "opacity"] as const;

/** Scale a chain's strength-ish params by `k` (an intensity dial), leaving geometry (radius/offset/period)
 *  alone, then re-clamp to the declared ranges. k=1 is the preset as authored. */
export function scaleChain(chain: PostChain, k: number): PostChain {
  const scaled = chain.map((p) => {
    const q: Record<string, unknown> = { ...p };
    for (const key of STRENGTH_KEYS) if (typeof q[key] === "number") q[key] = (q[key] as number) * k;
    return q as PostPass;
  });
  return normalizeChain(scaled);
}

/** The chain as embedded in the fragment: gradientOverlay's palette NAME is resolved to explicit RGB
 *  `stops` at build time, so the browser runtime needs no palette table. Other passes pass through. */
type EmbeddedPass =
  | Exclude<PostPass, { kind: "gradientOverlay" }>
  | { kind: "gradientOverlay"; stops: number[][]; blend: BlendMode; opacity: number };

function toEmbedded(chain: PostChain): EmbeddedPass[] {
  return chain.map((p) =>
    p.kind === "gradientOverlay"
      ? { kind: "gradientOverlay", stops: (PALETTES[p.palette as PaletteName] ?? PALETTES.sunset) as number[][], blend: p.blend, opacity: p.opacity }
      : p,
  );
}

function escAttr(s: string): string {
  return s.replace(/[<>"]/g, "");
}

export interface ScreenFxOptions {
  /** Unique id (drives the element id + IIFE scoping + the observability key). */
  id: string;
  /** Browser-loadable image URL (http(s) or data:) the effect post-processes. */
  imageUrl: string;
  /** The pass-stack to apply (already scaled/normalized). */
  chain: PostChain;
  /** Display height in CSS px (width fills the container). Default 460. Ignored when aspectCss is set. */
  height?: number;
  /** CSS aspect-ratio value (e.g. "16 / 9"); width:100% with height from the aspect. Omit → fixed height. */
  aspectCss?: string;
  /** Background token shown behind the canvas (and while the image loads). Default #0a0a0a. */
  bg?: string;
  /** Accessible label. */
  label?: string;
}

/**
 * Build an EMBEDDABLE screen-fx fragment. Pure: same inputs → same HTML. The chain is emitted as JSON
 * (the editable spec); an inline runtime draws the image cover-fit and applies the passes each frame.
 */
export function buildScreenFxFragment(opts: ScreenFxOptions): string {
  const cid = `asa-screenfx-${opts.id}`;
  const height = opts.height && opts.height > 0 ? Math.round(opts.height) : 460;
  const label = escAttr(opts.label ?? "screen effect");
  const bg = /^#[0-9a-fA-F]{3,8}$/.test((opts.bg ?? "").trim()) ? opts.bg!.trim() : "#0a0a0a";
  // jsonForScript (not raw JSON.stringify): these values ride inside <script>, so "<" / U+2028 / U+2029
  // must be neutralised or a hostile url could close the tag or break the JS string.
  const chainJson = jsonForScript(toEmbedded(normalizeChain(opts.chain)));
  const urlJson = jsonForScript(opts.imageUrl);
  const cidJs = jsonForScript(cid);
  const idJs = jsonForScript(opts.id);
  const imgSrc = escAttr(opts.imageUrl).replace(/"/g, "&quot;");

  // The embedded runtime — a faithful, compact port of postfx.ts's Canvas-2D passes. Draws the image
  // cover-fit, then applies the chain in order; grain scrolls by frame so it animates. Reduced-motion →
  // one static pass. Any load/context failure reveals the plain <img> fallback.
  const js = `(function(){
var host=document.getElementById(${cidJs});if(!host)return;
var cv=host.querySelector('canvas');var fb=host.querySelector('.asa-screenfx-fallback');
var reduce=(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
var reg=(window.__asaScreenFx=window.__asaScreenFx||{});
var state={ok:false,frames:0,reduced:!!reduce};reg[${idJs}]=state;
var chain=${chainJson};
function fail(){if(fb)fb.style.opacity='1';if(cv)cv.style.display='none';}
var ctx=null;try{ctx=cv.getContext('2d');}catch(e){}
if(!ctx){fail();return;}
var sA=document.createElement('canvas'),sB=document.createElement('canvas'),nz=null;
function sized(c,w,h){if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c;}
function noise(){if(nz)return nz;var c=document.createElement('canvas');c.width=c.height=128;var x=c.getContext('2d');var im=x.createImageData(128,128);var a=0x9e3779b9;function r(){a|=0;a=(a+0x6d2b79f5)|0;var t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;}for(var i=0;i<im.data.length;i+=4){var v=Math.floor(r()*256);im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255;}x.putImageData(im,0,0);nz=c;return c;}
function pass(p,f){var w=cv.width,h=cv.height;
if(p.kind==='bloom'){var s=sized(sA,w,h),sc=s.getContext('2d');sc.clearRect(0,0,w,h);sc.filter='contrast('+(1+p.threshold*4)+') brightness(1.1) blur('+p.radius+'px)';sc.drawImage(cv,0,0);sc.filter='none';ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=p.strength;ctx.drawImage(s,0,0);ctx.restore();}
else if(p.kind==='chromatic'){var s2=sized(sA,w,h),ch=sized(sB,w,h),sx=s2.getContext('2d'),cx=ch.getContext('2d');sx.clearRect(0,0,w,h);sx.drawImage(cv,0,0);var dx=Math.cos(p.angle)*p.offset,dy=Math.sin(p.angle)*p.offset,C=[['#ff0000',dx,dy],['#00ff00',0,0],['#0000ff',-dx,-dy]];ctx.clearRect(0,0,w,h);ctx.save();ctx.globalCompositeOperation='lighter';for(var i=0;i<3;i++){cx.globalCompositeOperation='source-over';cx.clearRect(0,0,w,h);cx.drawImage(s2,0,0);cx.globalCompositeOperation='multiply';cx.fillStyle=C[i][0];cx.fillRect(0,0,w,h);cx.globalCompositeOperation='source-over';ctx.drawImage(ch,C[i][1],C[i][2]);}ctx.restore();}
else if(p.kind==='vignette'){var cxp=w/2,cyp=h/2,o=Math.hypot(cxp,cyp),g=ctx.createRadialGradient(cxp,cyp,o*(0.35+p.softness*0.5),cxp,cyp,o);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(1,'rgba(0,0,0,1)');ctx.save();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=p.amount;ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.restore();}
else if(p.kind==='scanlines'){var band=Math.max(1,Math.floor(p.period/2));ctx.save();ctx.fillStyle='rgba(0,0,0,'+p.intensity+')';for(var y=0;y<h;y+=p.period)ctx.fillRect(0,y,w,band);ctx.restore();}
else if(p.kind==='grain'){var t=noise(),pt=ctx.createPattern(t,'repeat');if(pt){var ox=(f*7)%128,oy=(f*13)%128;ctx.save();ctx.globalCompositeOperation='overlay';ctx.globalAlpha=p.amount;ctx.fillStyle=pt;ctx.translate(-ox,-oy);ctx.fillRect(ox,oy,w,h);ctx.restore();}}
else if(p.kind==='gradientOverlay'){var st=p.stops||[[0,0,0],[255,255,255]],g2=ctx.createLinearGradient(0,0,w,h),n=st.length;for(var j=0;j<n;j++)g2.addColorStop(n===1?0:j/(n-1),'rgb('+st[j][0]+','+st[j][1]+','+st[j][2]+')');ctx.save();ctx.globalCompositeOperation=p.blend||'soft-light';ctx.globalAlpha=p.opacity;ctx.fillStyle=g2;ctx.fillRect(0,0,w,h);ctx.restore();}}
var img=new Image();img.crossOrigin='anonymous';var iw=1,ih=1;
function render(f){var w=cv.width,h=cv.height,s=Math.max(w/iw,h/ih),dw=iw*s,dh=ih*s;ctx.clearRect(0,0,w,h);ctx.drawImage(img,(w-dw)/2,(h-dh)/2,dw,dh);for(var i=0;i<chain.length;i++)pass(chain[i],f);state.frames++;}
function resize(){var dpr=Math.min(window.devicePixelRatio||1,2),w=host.clientWidth||host.offsetWidth||640,h=host.clientHeight||${height};cv.width=Math.max(1,Math.round(w*dpr));cv.height=Math.max(1,Math.round(h*dpr));}
img.onload=function(){iw=img.naturalWidth||1;ih=img.naturalHeight||1;state.ok=true;resize();if(window.ResizeObserver){try{new ResizeObserver(function(){resize();render(state.frames);}).observe(host);}catch(e){}}render(0);if(!reduce){(function loop(){render(state.frames);requestAnimationFrame(loop);})();}};
img.onerror=fail;img.src=${urlJson};
})();`;

  const sizing = opts.aspectCss
    ? `width:100%;aspect-ratio:${opts.aspectCss}`
    : `width:100%;max-width:100%;height:${height}px;max-height:80vh`;
  return `<div class="asa-screen-fx" id="${cid}" role="img" aria-label="${label}" style="position:relative;${sizing};overflow:hidden;line-height:0;background:${bg}">
<img class="asa-screenfx-fallback" src="${imgSrc}" alt="" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0" />
<canvas style="position:absolute;inset:0;width:100%;height:100%;display:block"></canvas>
<script>${js}</script>
</div>`;
}
