/**
 * ASCII motion (ASA V5, Phase 7) — terminal / glitch text animation, baked into a self-contained,
 * embeddable widget.
 *
 * The ascii-video project is a browser-only Vite app (no CLI / headless render), so unlike svg-agent
 * and scopper it can't be a subprocess transport. ASCII motion is just TEXT, though — fully generable
 * deterministically (no key, no GPU) and the most trivially embeddable asset of all: inline the text
 * frames + a tiny <pre> cycler. No images, no base64 bloat.
 */

import { jsonForScript } from "./embed-util.js";

export type AsciiEffect = "typewriter" | "glitch";

export interface AsciiMotionOptions {
  effect: AsciiEffect;
  /** Total frames in the loop. Default 48. */
  frames?: number;
  /** Deterministic seed (so the same text+effect always yields the same animation). Default 1. */
  seed?: number;
}

const GLITCH_GLYPHS = "!<>-_\\/[]{}—=+*^?#________";

/** mulberry32 — tiny deterministic PRNG (no Math.random, so frames are reproducible + testable). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Generate ASCII motion frames for a line of text. Each frame is a string (one line here). */
export function generateAsciiMotion(text: string, opts: AsciiMotionOptions): string[] {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, 48) || "ASA";
  const n = Math.max(2, opts.frames ?? 48);
  const rand = rng(opts.seed ?? 1);
  const frames: string[] = [];

  if (opts.effect === "typewriter") {
    // Reveal the text, then hold with a blinking block cursor.
    const revealFrames = Math.min(n - 8, clean.length);
    for (let i = 0; i < n; i++) {
      const shown = i < revealFrames ? Math.ceil(((i + 1) / revealFrames) * clean.length) : clean.length;
      const cursor = i % 2 === 0 ? "█" : " ";
      frames.push(clean.slice(0, shown) + cursor);
    }
    return frames;
  }

  // glitch: the text resolves out of corruption, flickers, settles.
  for (let i = 0; i < n; i++) {
    const settle = i / (n - 1); // 0 → 1
    const noise = Math.max(0, 1 - settle * 1.3); // corruption fades as it settles
    let out = "";
    for (let c = 0; c < clean.length; c++) {
      const ch = clean[c]!;
      out += ch !== " " && rand() < noise ? GLITCH_GLYPHS[Math.floor(rand() * GLITCH_GLYPHS.length)]! : ch;
    }
    frames.push(out);
  }
  return frames;
}

export interface AsciiWidgetOptions {
  fps?: number;
  /** Text colour (e.g. the design system's accent or fg). */
  fg?: string;
  /** Background. */
  bg?: string;
  /** Monospace font stack. */
  fontFamily?: string;
  label?: string;
}

/** Build a standalone HTML document that plays the ASCII frames in a <pre>. Pure. */
export function buildAsciiMotionHtml(frames: string[], opts: AsciiWidgetOptions = {}): string {
  if (frames.length === 0) throw new Error("buildAsciiMotionHtml: no frames");
  const fps = opts.fps && opts.fps > 0 ? opts.fps : 12;
  const fg = opts.fg ?? "#33ff66";
  const bg = opts.bg ?? "#000";
  const font = (opts.fontFamily ?? "ui-monospace, SFMono-Regular, Menlo, monospace").replace(/[<>]/g, "");
  const label = (opts.label ?? "ASCII motion").replace(/[<>&"]/g, "");
  const framesJson = jsonForScript(frames); // user-derived text → escape for safe <script> inlining

  const runtime = `
const FRAMES = ${framesJson};
const FPS = ${fps};
const POSTER = FRAMES.length - 1;
const pre = document.getElementById('asa-ascii');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let idx = POSTER, last = -1;
window.__asciimotion = { frames: FRAMES.length, fps: FPS, get frame() { return idx; }, reduced: reduce };
function paint(i) { pre.textContent = FRAMES[i]; }
function loop(t) {
  if (last < 0 || t - last >= 1000 / FPS) { last = t; idx = (idx + 1) % FRAMES.length; paint(idx); }
  requestAnimationFrame(loop);
}
paint(POSTER);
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
  #asa-ascii { margin: 0; color: ${fg}; font: clamp(14px, 6vw, 48px)/1.1 ${font}; letter-spacing: 0.05em; white-space: pre; }
</style>
</head>
<body>
<pre id="asa-ascii" role="img" aria-label="${label}"></pre>
<script>
${runtime}
</script>
</body>
</html>
`;
}

export interface AsciiFragmentOptions {
  fps?: number;
  fg?: string;
  fontFamily?: string;
  /** Unique id (drives the element id + scoping) so multiple fragments coexist on one page. */
  id: string;
  /** Max font size (px) for the responsive clamp — the scale knob. Default 40. */
  fontMax?: number;
}

/**
 * An EMBEDDABLE ascii-motion fragment (not a standalone doc): a <pre> + an IIFE-scoped cycler keyed to
 * a unique id, for inlining ascii motion directly into a composed vibe. Inherits the page background.
 */
export function buildAsciiMotionFragment(frames: string[], opts: AsciiFragmentOptions): string {
  if (frames.length === 0) throw new Error("buildAsciiMotionFragment: no frames");
  const fps = opts.fps && opts.fps > 0 ? opts.fps : 12;
  const fg = opts.fg ?? "#33ff66";
  const font = (opts.fontFamily ?? "ui-monospace, SFMono-Regular, Menlo, monospace").replace(/[<>]/g, "");
  const pid = `asa-ascii-${opts.id}`;
  const fontMax = opts.fontMax && opts.fontMax > 0 ? Math.round(opts.fontMax) : 40;
  const framesJson = jsonForScript(frames);
  return `<pre id="${pid}" class="asa-ascii-motion" style="margin:0;color:${fg};font:clamp(12px,4vw,${fontMax}px)/1.1 ${font};letter-spacing:0.05em;white-space:pre" role="img" aria-label="ascii motion"></pre><script>(function(){
var FRAMES=${framesJson};var FPS=${fps};var POSTER=FRAMES.length-1;
var pre=document.getElementById(${JSON.stringify(pid)});if(!pre)return;
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;var idx=POSTER,last=-1;
function paint(i){pre.textContent=FRAMES[i];}
function loop(t){if(last<0||t-last>=1000/FPS){last=t;idx=(idx+1)%FRAMES.length;paint(idx);}requestAnimationFrame(loop);}
paint(POSTER);if(!reduce)requestAnimationFrame(loop);
})();</script>`;
}
