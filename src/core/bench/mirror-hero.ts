/**
 * WebGL mirror hero (ASA V5, Lens Wave 3) — a kaleidoscopic, palette-native hero banner rendered by a
 * live fragment shader. The "wow" hero: a slowly-turning mirror-pattern in the identity's own colours.
 *
 * Self-contained fragment (mirrors the cinemagraph-fragment pattern): a <div> with a <canvas> + a tiny
 * IIFE keyed to a unique id, so multiple heroes coexist on one page. The palette (bg/accent/fg) is baked
 * into the shader as constants, so the hero IS the identity — no post-tint.
 *
 * Robustness ladder (the honest cross-browser contract):
 *   • WebGL present → the kaleidoscope shader animates (rAF, dpr-aware, resize-handled).
 *   • prefers-reduced-motion → the shader renders exactly ONE frame (no loop) — a still kaleidoscope.
 *   • No WebGL / context-loss / shader-compile failure → a CSS conic/radial palette gradient fallback
 *     layer shows through (the canvas stays transparent). The hero always reads as intentional.
 *
 * Exposes window.__asaMirror[id] = { webgl, frames, reduced } for testing/observability.
 */

/** Convert "#rrggbb" (or "#rgb") to a GLSL `vec3(r,g,b)` literal with normalized components. */
function hexToVec3(hex: string, fallback: [number, number, number]): string {
  const m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  let r = fallback[0], g = fallback[1], b = fallback[2];
  if (m) {
    let h = m[1]!;
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    r = parseInt(h.slice(0, 2), 16) / 255;
    g = parseInt(h.slice(2, 4), 16) / 255;
    b = parseInt(h.slice(4, 6), 16) / 255;
  }
  const f = (n: number): string => n.toFixed(4);
  return `vec3(${f(r)},${f(g)},${f(b)})`;
}

/** Escape a hex for safe use in a double-quoted CSS/attr context (defensive; hexes are token-derived). */
function safeHex(hex: string, fallback: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(hex.trim()) ? hex.trim() : fallback;
}

export interface MirrorHeroOptions {
  /** Unique id (drives the canvas id + IIFE scoping). */
  id: string;
  /** Background hex (the base the kaleidoscope sits on + the vignette + the CSS fallback base). */
  bg?: string;
  /** Accent hex (the dominant kaleidoscope colour). */
  accent?: string;
  /** Foreground hex (the highlight glints). */
  fg?: string;
  /** Number of mirror segments in the kaleidoscope. Default 8 (clamped [4, 16]). */
  segments?: number;
  /** Display height in CSS px (width fills the container). Default 460. Ignored when `aspectCss` is set. */
  height?: number;
  /**
   * CSS `aspect-ratio` value (e.g. "16 / 9"). When set the band is width:100% with height derived from
   * the aspect (the shader canvas fills it via its ResizeObserver, so no distortion) — this is how the
   * tool honours a requested aspect. Omit → fixed `height`.
   */
  aspectCss?: string;
  /** Render with a TRANSPARENT background: the kaleidoscope's dark regions become see-through (alpha from
   *  the filament coverage) so it composites over page content, not a solid block. Default false. */
  transparent?: boolean;
  /** Accessible label. Defaults to "animated hero pattern". */
  label?: string;
}

/**
 * Build an EMBEDDABLE WebGL mirror-hero fragment. Pure: same inputs → same HTML. The kaleidoscope
 * shader bakes the palette; the CSS gradient fallback is also palette-native, so every path is on-brand.
 */
export function buildMirrorHeroFragment(opts: MirrorHeroOptions): string {
  const cid = `asa-mirror-${opts.id}`;
  const height = opts.height && opts.height > 0 ? Math.round(opts.height) : 460;
  const segments = Math.max(4, Math.min(16, Math.round(opts.segments ?? 8)));
  const label = (opts.label ?? "animated hero pattern").replace(/[<>&"]/g, "");

  const bgHex = safeHex(opts.bg ?? "#0a0a0a", "#0a0a0a");
  const accentHex = safeHex(opts.accent ?? "#6d5efc", "#6d5efc");
  const fgHex = safeHex(opts.fg ?? "#f5f5f7", "#f5f5f7");

  const BG = hexToVec3(bgHex, [0.04, 0.04, 0.04]);
  const AC = hexToVec3(accentHex, [0.43, 0.37, 0.99]);
  const FG = hexToVec3(fgHex, [0.96, 0.96, 0.97]);

  // The fragment shader: fold UV into `segments` mirrored wedges (kaleidoscope), flow a few sine bands
  // through it over time, and map the pattern onto the palette with a bg vignette at the rim.
  const frag = `precision highp float;
uniform vec2 u_res;uniform float u_time;
const vec3 BG=${BG};const vec3 AC=${AC};const vec3 FG=${FG};
void main(){
vec2 uv=(gl_FragCoord.xy-0.5*u_res)/min(u_res.x,u_res.y);
float a=atan(uv.y,uv.x);float r=length(uv);
float seg=6.2831853/${segments}.0;
a=mod(a,seg);a=abs(a-seg*0.5);
vec2 p=vec2(cos(a),sin(a))*r;
float t=u_time*0.12;
float band=sin(p.x*7.0+t)+sin(p.y*7.0-t)+sin((p.x+p.y)*4.5+t*1.3);
band=fract((band*0.5+0.5)*0.5+r*0.8-t*0.08);
// Thin, ridged bands: bg dominates, the accent reads as luminous filaments (a triangle-wave keeps the
// accent narrow so the palette breathes instead of flooding to a solid disc), with sparse fg glints.
float ridge=abs(band-0.5)*2.0;
float lit=1.0-smoothstep(0.30,0.9,ridge);
float glint=smoothstep(0.05,0.0,ridge)*0.7;
float rim=smoothstep(0.45,1.15,r);
vec3 col=mix(AC,BG,smoothstep(0.30,0.9,ridge));
col=mix(col,FG,glint);
col=mix(col,BG,rim);
${
    opts.transparent
      ? // Premultiplied-alpha: the filament coverage (lit + glints), faded at the rim, IS the alpha, so the
        // dark bg is see-through. col drops the BG mixes and is emitted premultiplied.
        `vec3 tcol=mix(AC,FG,glint);
float alpha=clamp(max(lit,glint)*(1.0-rim),0.0,1.0);
gl_FragColor=vec4(tcol*alpha,alpha);`
      : `gl_FragColor=vec4(col,1.0);`
  }
}`;

  // CSS palette-native fallback (shown when WebGL is unavailable): a conic + radial blend of the tokens.
  // Transparent → an accent-only radial that fades to see-through (no opaque bg block).
  const fallbackBg = opts.transparent
    ? `radial-gradient(120% 90% at 50% 40%, color-mix(in oklab, ${accentHex} 45%, transparent) 0%, transparent 68%)`
    : `radial-gradient(120% 90% at 50% 40%, color-mix(in oklab, ${accentHex} 55%, ${bgHex}) 0%, ${bgHex} 70%), conic-gradient(from 210deg at 50% 50%, ${bgHex}, ${accentHex}, ${fgHex}, ${accentHex}, ${bgHex})`;

  // The IIFE: init WebGL, compile, render (loop unless reduced-motion / hidden), degrade to the CSS layer.
  const js = `(function(){
var host=document.getElementById(${JSON.stringify(cid)});if(!host)return;
var cv=host.querySelector('canvas');var fb=host.querySelector('.asa-mirror-fallback');
var reduce=(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
var reg=(window.__asaMirror=window.__asaMirror||{});
var state={webgl:false,frames:0,reduced:!!reduce};reg[${JSON.stringify(opts.id)}]=state;
function fail(){if(fb)fb.style.opacity='1';if(cv)cv.style.display='none';}
var GLO=${opts.transparent ? "{premultipliedAlpha:true,alpha:true}" : "undefined"};
var gl=null;try{gl=cv.getContext('webgl',GLO)||cv.getContext('experimental-webgl',GLO);}catch(e){}
if(!gl){fail();return;}
function sh(type,src){var s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){return null;}return s;}
var vs=sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}');
var fs=sh(gl.FRAGMENT_SHADER,${JSON.stringify(frag)});
if(!vs||!fs){fail();return;}
var prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);
if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){fail();return;}
gl.useProgram(prog);
var buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
var loc=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
var uRes=gl.getUniformLocation(prog,'u_res');var uTime=gl.getUniformLocation(prog,'u_time');
state.webgl=true;
function resize(){var dpr=Math.min(window.devicePixelRatio||1,2);var w=host.clientWidth||host.offsetWidth||640;var h=host.clientHeight||${height};cv.width=Math.max(1,Math.round(w*dpr));cv.height=Math.max(1,Math.round(h*dpr));gl.viewport(0,0,cv.width,cv.height);}
resize();if(window.ResizeObserver){try{new ResizeObserver(resize).observe(host);}catch(e){}}else{addEventListener('resize',resize);}
var t0=null;
function draw(ts){if(t0===null)t0=ts;gl.uniform2f(uRes,cv.width,cv.height);gl.uniform1f(uTime,(ts-t0)/1000.0);gl.drawArrays(gl.TRIANGLES,0,3);state.frames++;}
draw(0);
if(!reduce){(function loop(ts){draw(ts||0);requestAnimationFrame(loop);})(0);}
})();`;

  // aspectCss → a width:100% box whose height comes from the aspect (the shader canvas fills it via its
  // ResizeObserver). Otherwise a fixed height. `sizing` is the one differing chunk of the container style.
  const sizing = opts.aspectCss ? `width:100%;aspect-ratio:${opts.aspectCss}` : `width:100%;max-width:100%;height:${height}px;max-height:80vh`;
  const bgStyle = opts.transparent ? "" : `;background:${bgHex}`;
  return `<div class="asa-mirror-hero" id="${cid}" role="img" aria-label="${label}" style="position:relative;${sizing};overflow:hidden;line-height:0${bgStyle}">
<div class="asa-mirror-fallback" aria-hidden="true" style="position:absolute;inset:0;opacity:0;transition:opacity .3s ease;background:${fallbackBg}"></div>
<canvas style="position:absolute;inset:0;width:100%;height:100%;display:block"></canvas>
<script>${js}</script>
</div>`;
}
