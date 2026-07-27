/**
 * Self-contained embeddable cinemagraph widget (ASA V5, Phase 6 — the engineering lift).
 *
 * Scopper renders a seamless loop to a frame sequence headlessly (CPU, no GPU, no key), but ships no
 * SELF-CONTAINED player — its runtime is a 36KB regl module. Inlining a WebGL runtime is fragile; the
 * robust embed is to BAKE the (already GPU-free) frames into one HTML file: each frame as a data URI,
 * plus a tiny vanilla-JS <canvas> loop. Zero external refs, works offline, drops into any page —
 * exactly the poster-now / render-later shape ASA's Remotion primitive uses, but for motion heroes.
 *
 * Reduced motion: holds the poster frame (no animation) under prefers-reduced-motion.
 */

import { jsonForScript } from "./embed-util.js";

export interface CinemagraphOptions {
  /** Frames per second of the loop (from the MotionSpec; default 30). */
  fps?: number;
  /** Render width/height in CSS px (the canvas backing store uses the frame's natural size). */
  width: number;
  height: number;
  /** Background behind the canvas (e.g. the design system's bg) — shown before the first frame loads. */
  background?: string;
  /**
   * Brand accent hex — overlaid (blend) at 22% on each frame. FALLBACK ONLY: this is the demo-scene
   * tint, used when the generic showcase motion must borrow the identity's colour post-render. When the
   * frames come from a palette-baked MotionDocument (toScopperSpec: colorGrade + lens read the palette
   * NATIVELY in-shader), omit `tint` — the identity is already in the pixels, no overlay needed.
   */
  tint?: string;
  /** Accessible label for the widget. */
  label?: string;
  /** Poster frame index (the still shown first / under reduced-motion). Defaults to the middle frame. */
  posterIndex?: number;
}

const b64 = (png: Uint8Array): string => Buffer.from(png).toString("base64");

/**
 * Build a standalone HTML document that plays the frame sequence as a seamless looping cinemagraph.
 * Pure: same frames + opts → same HTML. `frames` are PNG byte buffers (Scopper's frame_*.png).
 */
export function buildCinemagraphHtml(frames: Uint8Array[], opts: CinemagraphOptions): string {
  if (frames.length === 0) throw new Error("buildCinemagraphHtml: no frames");
  const fps = opts.fps && opts.fps > 0 ? opts.fps : 30;
  const poster = clampIndex(opts.posterIndex ?? Math.floor(frames.length / 2), frames.length);
  const bg = opts.background ?? "#000";
  const label = (opts.label ?? "Cinemagraph").replace(/[<>&"]/g, "");

  // The frames, inlined as data URIs. JSON.stringify safely embeds them in the script.
  const uris = frames.map((f) => `data:image/png;base64,${b64(f)}`);
  const framesJson = jsonForScript(uris); // base64 is "<"-free, but escape for defense-in-depth

  // Tiny vanilla-JS player — no deps. Advances by wall-clock so playback is fps-accurate; holds the
  // poster under reduced motion. Exposes window.__cinemagraph for testing/observability.
  const runtime = `
const FRAMES = ${framesJson};
const FPS = ${fps};
const POSTER = ${poster};
const TINT = ${jsonForScript(opts.tint ?? "")};
const cv = document.getElementById('asa-cinemagraph');
const ctx = cv.getContext('2d');
const imgs = FRAMES.map(function (s) { var im = new Image(); im.src = s; return im; });
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let idx = POSTER, last = -1;
window.__cinemagraph = { frames: FRAMES.length, fps: FPS, get frame() { return idx; }, reduced: reduce };
function paint(i) { var im = imgs[i]; if (im && im.complete && im.naturalWidth) { ctx.drawImage(im, 0, 0, cv.width, cv.height); if (TINT) { ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.22; ctx.fillStyle = TINT; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); } } }
function loop(t) {
  if (last < 0 || t - last >= 1000 / FPS) { last = t; idx = (idx + 1) % imgs.length; paint(idx); }
  requestAnimationFrame(loop);
}
if (imgs[POSTER].complete) paint(POSTER); else imgs[POSTER].onload = function () { paint(POSTER); };
if (!reduce) requestAnimationFrame(loop);
`.trim();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${label}</title>
<style>
  html, body { margin: 0; height: 100%; background: ${bg}; }
  body { display: grid; place-items: center; }
  #asa-cinemagraph { max-width: 100%; height: auto; display: block; }
</style>
</head>
<body>
<canvas id="asa-cinemagraph" width="${opts.width}" height="${opts.height}" role="img" aria-label="${label}"></canvas>
<script>
${runtime}
</script>
</body>
</html>
`;
}

function clampIndex(i: number, len: number): number {
  if (!Number.isFinite(i)) return 0;
  return Math.max(0, Math.min(len - 1, Math.floor(i)));
}

export interface CinemagraphFragmentOptions {
  fps?: number;
  width: number;
  height: number;
  /** Unique id (drives the canvas id + scoping) so multiple fragments can coexist on one page. */
  id: string;
  /** CSS `aspect-ratio` (e.g. "16 / 9"). When set the canvas is width:100% at that aspect with
   *  object-fit:cover (the square-rendered frames crop cleanly, no distortion). Omit → intrinsic size. */
  aspectCss?: string;
  /**
   * Brand accent hex — overlaid (blend) at 22% on each frame. FALLBACK ONLY: this is the demo-scene
   * tint, used when the generic showcase motion must borrow the identity's colour post-render. When the
   * frames come from a palette-baked MotionDocument (toScopperSpec: colorGrade + lens read the palette
   * NATIVELY in-shader), omit `tint` — the identity is already in the pixels, no overlay needed.
   */
  tint?: string;
}

/**
 * An EMBEDDABLE cinemagraph fragment (not a standalone doc): a <div> with a canvas + an IIFE-scoped
 * player keyed to a unique id. Multiple fragments coexist on one page with no global collisions — for
 * inlining a Scopper hero directly into a composed vibe.
 */
export function buildCinemagraphFragment(frames: Uint8Array[], opts: CinemagraphFragmentOptions): string {
  if (frames.length === 0) throw new Error("buildCinemagraphFragment: no frames");
  const fps = opts.fps && opts.fps > 0 ? opts.fps : 30;
  const poster = clampIndex(Math.floor(frames.length / 2), frames.length);
  const cid = `asa-cine-${opts.id}`;
  const framesJson = jsonForScript(frames.map((f) => `data:image/png;base64,${b64(f)}`));
  // aspectCss → a responsive width:100% canvas at the requested aspect (cover-cropped); else intrinsic.
  const wrapStyle = opts.aspectCss ? "display:block;width:100%;max-width:100%;line-height:0" : "display:inline-block;max-width:100%;line-height:0";
  const canvasStyle = opts.aspectCss
    ? `width:100%;aspect-ratio:${opts.aspectCss};object-fit:cover;display:block`
    : "max-width:100%;height:auto;display:block";
  return `<div class="asa-cinemagraph" style="${wrapStyle}"><canvas id="${cid}" width="${opts.width}" height="${opts.height}" style="${canvasStyle}" role="img" aria-label="cinemagraph"></canvas><script>(function(){
var FRAMES=${framesJson};var FPS=${fps};var POSTER=${poster};var TINT=${jsonForScript(opts.tint ?? "")};
var cv=document.getElementById(${JSON.stringify(cid)});if(!cv)return;var ctx=cv.getContext('2d');
var imgs=FRAMES.map(function(s){var im=new Image();im.src=s;return im;});
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;var idx=POSTER,last=-1;
function paint(i){var im=imgs[i];if(im&&im.complete&&im.naturalWidth){ctx.drawImage(im,0,0,cv.width,cv.height);if(TINT){ctx.save();ctx.globalCompositeOperation='overlay';ctx.globalAlpha=0.22;ctx.fillStyle=TINT;ctx.fillRect(0,0,cv.width,cv.height);ctx.restore();}}}
function loop(t){if(last<0||t-last>=1000/FPS){last=t;idx=(idx+1)%imgs.length;paint(idx);}requestAnimationFrame(loop);}
if(imgs[POSTER].complete)paint(POSTER);else imgs[POSTER].onload=function(){paint(POSTER);};
if(!reduce)requestAnimationFrame(loop);
})();</script></div>`;
}

export interface VideoCinemagraphFragmentOptions {
  /** Unique id (drives the element id + scoping) so multiple fragments can coexist on one page. */
  id: string;
  /** Optional poster/first-frame image URL — shown before playback + held under reduced-motion. */
  poster?: string;
  /** Accessible label for the widget. Defaults to "cinemagraph". */
  label?: string;
  /** Display height in CSS px (width fills its container). Defaults to a hero-height 480. Ignored when
   *  `aspectCss` is set. */
  height?: number;
  /** CSS `aspect-ratio` (e.g. "16 / 9"). When set the video is width:100% at that aspect with
   *  object-fit:cover — how the tool honours a requested aspect (Wan also generates at that aspect). */
  aspectCss?: string;
  /** Background behind the video (shown before the first frame paints). */
  background?: string;
}

/**
 * An EMBEDDABLE video cinemagraph fragment (the genmedia path): a self-contained
 * <video autoplay muted loop playsinline> hero keyed to a unique id, sourcing a REMOTE video URL (e.g.
 * a fal / Wan 2.2 image-to-video result). Unlike buildCinemagraphFragment (baked PNG frames + a canvas
 * player) this references the video by URL — the genmedia clip is too heavy to inline as base64.
 *
 * Reduced-motion: autoplay/loop are applied by a tiny IIFE ONLY when
 * matchMedia('(prefers-reduced-motion: reduce)') does NOT match; otherwise the poster/first frame is
 * shown and the video never autoplays. object-fit: cover so it fills the hero box cleanly.
 */
export function buildVideoCinemagraphFragment(videoUrl: string, opts: VideoCinemagraphFragmentOptions): string {
  if (!videoUrl) throw new Error("buildVideoCinemagraphFragment: no videoUrl");
  const vid = `asa-video-cine-${opts.id}`;
  const height = opts.height && opts.height > 0 ? opts.height : 480;
  const label = (opts.label ?? "cinemagraph").replace(/[<>&"]/g, "");
  const bg = (opts.background ?? "#000").replace(/[<>"]/g, "");
  const srcJson = jsonForScript(videoUrl);
  const posterJson = jsonForScript(opts.poster ?? "");
  // The poster attribute is inlined only when supplied (attribute is safe as an escaped literal via
  // encodeURI-free escaping of quote/angle chars — the URL is provider-generated, but defend anyway).
  const posterAttr = opts.poster ? ` poster="${opts.poster.replace(/[<>"]/g, "")}"` : "";
  // aspectCss → size by aspect (height derived); else the fixed hero height. Both cover-fit.
  const videoSizing = opts.aspectCss ? `width:100%;aspect-ratio:${opts.aspectCss}` : `width:100%;height:${height}px;max-height:80vh`;
  return `<div class="asa-video-cinemagraph" style="display:block;width:100%;max-width:100%;line-height:0;background:${bg}"><video id="${vid}"${posterAttr} muted loop playsinline preload="metadata" aria-label="${label}" style="${videoSizing};object-fit:cover;display:block"></video><script>(function(){
var SRC=${srcJson};var POSTER=${posterJson};
var v=document.getElementById(${JSON.stringify(vid)});if(!v)return;
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(POSTER&&!v.getAttribute('poster'))v.setAttribute('poster',POSTER);
v.src=SRC;v.muted=true;v.loop=true;v.setAttribute('playsinline','');
if(reduce){v.removeAttribute('autoplay');v.pause();v.load();}
else{v.setAttribute('autoplay','');v.play&&v.play().catch(function(){});}
})();</script></div>`;
}
