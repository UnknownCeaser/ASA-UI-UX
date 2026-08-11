// VENDORED from ascii-video/src/engine @ 5f322ab (the upgraded ASCII engine).
// Pure/DOM-free subset for headless image→ASCII in ASA. Do not edit here — sync from source.
// @ts-nocheck — vendored, type-checked upstream in ascii-video; ASA's stricter flags don't re-lint it.
//
// ASA uses only the DECLARATIVE half of this file (PostPass/PostChain types, POSTFX_PASSES, makePass,
// normalizeChain). The Canvas-2D apply functions below reference `document` and are NEVER called in
// Node — they're kept verbatim so this stays a faithful sync of the source, and the actual pixel work
// runs in the browser via an EMBEDDED runtime that screen-fx.ts emits (mirroring this exact logic).
//
// Tier B — raster post-processing: bloom, CRT scanlines, chromatic aberration, film grain. The thesis is
// preserved at the SPEC level: the finish is a declarative, JSON-serializable `PostChain` of typed passes.
import { PALETTES } from './colors.js';
// Canonical pipeline ORDER + defaults. togglePass inserts a kind at its canonical slot.
export const POSTFX_PASSES = [
    {
        kind: 'bloom',
        label: 'Bloom',
        defaults: { kind: 'bloom', threshold: 0.5, radius: 6, strength: 0.7 },
        params: [
            { key: 'threshold', label: 'Threshold', min: 0, max: 1, step: 0.01 },
            { key: 'radius', label: 'Radius', min: 0, max: 24, step: 1 },
            { key: 'strength', label: 'Strength', min: 0, max: 1.5, step: 0.05 },
        ],
    },
    {
        kind: 'chromatic',
        label: 'Chromatic',
        defaults: { kind: 'chromatic', offset: 3, angle: 0 },
        params: [
            { key: 'offset', label: 'Offset', min: 0, max: 20, step: 0.5 },
            { key: 'angle', label: 'Angle', min: 0, max: 6.28, step: 0.05 },
        ],
    },
    {
        kind: 'scanlines',
        label: 'Scanlines',
        defaults: { kind: 'scanlines', intensity: 0.3, period: 4 },
        params: [
            { key: 'intensity', label: 'Intensity', min: 0, max: 1, step: 0.02 },
            { key: 'period', label: 'Period', min: 2, max: 16, step: 1 },
        ],
    },
    {
        kind: 'vignette',
        label: 'Vignette',
        defaults: { kind: 'vignette', amount: 0.6, softness: 0.5 },
        params: [
            { key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.02 },
            { key: 'softness', label: 'Softness', min: 0, max: 1, step: 0.02 },
        ],
    },
    {
        kind: 'grain',
        label: 'Film grain',
        defaults: { kind: 'grain', amount: 0.25 },
        params: [{ key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.02 }],
    },
    {
        kind: 'gradientOverlay',
        label: 'Gradient grade',
        defaults: { kind: 'gradientOverlay', palette: 'sunset', blend: 'soft-light', opacity: 0.4 },
        params: [{ key: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.02 }],
    },
];
const META = new Map(POSTFX_PASSES.map((m) => [m.kind, m]));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
/** A fresh default pass for a kind (deep-cloned so callers never share the registry object). */
export function makePass(kind) {
    const meta = META.get(kind);
    if (!meta)
        throw new Error(`unknown post pass "${kind}"`);
    return { ...meta.defaults };
}
/** Clamp a pass's numeric params into their declared ranges and drop unknown kinds → null. */
export function normalizePass(pass) {
    const meta = META.get(pass.kind);
    if (!meta)
        return null;
    const out = { ...pass };
    for (const p of meta.params) {
        const raw = out[p.key];
        out[p.key] = typeof raw === 'number' && Number.isFinite(raw) ? clamp(raw, p.min, p.max) : meta.defaults[p.key];
    }
    return out;
}
/** Normalize a whole chain (drop unknowns, clamp params). */
export function normalizeChain(chain) {
    return chain.map(normalizePass).filter((p) => p !== null);
}
/** Add or remove a pass kind, keeping the chain in canonical POSTFX_PASSES order. */
export function togglePass(chain, kind, on) {
    const without = chain.filter((p) => p.kind !== kind);
    if (!on)
        return without;
    const next = [...without, makePass(kind)];
    const order = POSTFX_PASSES.map((m) => m.kind);
    return next.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
/** Replace the params of an existing pass (by kind), clamped. */
export function updatePass(chain, kind, patch) {
    return chain.map((p) => (p.kind === kind ? (normalizePass({ ...p, ...patch }) ?? p) : p));
}
/** The x/y offset the chromatic pass shifts the R/B channels by. */
export function chromaticOffsets(offset, angle) {
    return { dx: Math.cos(angle) * offset, dy: Math.sin(angle) * offset };
}
// mulberry32: a tiny, seedable PRNG (deterministic film grain).
export function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const newCanvas = () => typeof document !== 'undefined' ? document.createElement('canvas') : null;
let scratchA = null;
let scratchB = null;
let noiseTile = null;
const NOISE = 128;
function sized(c, w, h) {
    if (!c)
        return null;
    if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
    }
    return c;
}
function ensureNoiseTile() {
    if (noiseTile)
        return noiseTile;
    const c = newCanvas();
    if (!c)
        return null;
    c.width = NOISE;
    c.height = NOISE;
    const ctx = c.getContext('2d');
    if (!ctx)
        return null;
    const img = ctx.createImageData(NOISE, NOISE);
    const rnd = mulberry32(0x9e3779b9);
    for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(rnd() * 256);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    noiseTile = c;
    return c;
}
function passBloom(ctx, canvas, p) {
    const s = sized(scratchA ?? (scratchA = newCanvas()), canvas.width, canvas.height);
    const sctx = s?.getContext('2d');
    if (!s || !sctx)
        return;
    sctx.clearRect(0, 0, s.width, s.height);
    sctx.filter = `contrast(${(1 + p.threshold * 4).toFixed(2)}) brightness(1.1) blur(${p.radius}px)`;
    sctx.drawImage(canvas, 0, 0);
    sctx.filter = 'none';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = p.strength;
    ctx.drawImage(s, 0, 0);
    ctx.restore();
}
function passChromatic(ctx, canvas, p) {
    const w = canvas.width;
    const h = canvas.height;
    const src = sized(scratchA ?? (scratchA = newCanvas()), w, h);
    const chan = sized(scratchB ?? (scratchB = newCanvas()), w, h);
    const srcCtx = src?.getContext('2d');
    const chanCtx = chan?.getContext('2d');
    if (!src || !chan || !srcCtx || !chanCtx)
        return;
    srcCtx.clearRect(0, 0, w, h);
    srcCtx.drawImage(canvas, 0, 0);
    const { dx, dy } = chromaticOffsets(p.offset, p.angle);
    const channels = [
        ['#ff0000', dx, dy],
        ['#00ff00', 0, 0],
        ['#0000ff', -dx, -dy],
    ];
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [color, ox, oy] of channels) {
        chanCtx.globalCompositeOperation = 'source-over';
        chanCtx.clearRect(0, 0, w, h);
        chanCtx.drawImage(src, 0, 0);
        chanCtx.globalCompositeOperation = 'multiply';
        chanCtx.fillStyle = color;
        chanCtx.fillRect(0, 0, w, h);
        chanCtx.globalCompositeOperation = 'source-over';
        ctx.drawImage(chan, ox, oy);
    }
    ctx.restore();
}
function passVignette(ctx, canvas, p) {
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const outer = Math.hypot(cx, cy);
    const g = ctx.createRadialGradient(cx, cy, outer * (0.35 + p.softness * 0.5), cx, cy, outer);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = p.amount;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
}
function passScanlines(ctx, canvas, p) {
    const w = canvas.width;
    const h = canvas.height;
    const band = Math.max(1, Math.floor(p.period / 2));
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0,0,0,${p.intensity})`;
    for (let y = 0; y < h; y += p.period)
        ctx.fillRect(0, y, w, band);
    ctx.restore();
}
function passGrain(ctx, canvas, p, frame) {
    const tile = ensureNoiseTile();
    if (!tile)
        return;
    const pat = ctx.createPattern(tile, 'repeat');
    if (!pat)
        return;
    const ox = (frame * 7) % NOISE;
    const oy = (frame * 13) % NOISE;
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = p.amount;
    ctx.fillStyle = pat;
    ctx.translate(-ox, -oy);
    ctx.fillRect(ox, oy, canvas.width, canvas.height);
    ctx.restore();
}
function passGradientOverlay(ctx, canvas, p) {
    const stops = PALETTES[p.palette] ?? PALETTES.sunset;
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    const n = stops.length;
    stops.forEach((rgb, i) => g.addColorStop(n === 1 ? 0 : i / (n - 1), `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`));
    ctx.save();
    ctx.globalCompositeOperation = p.blend;
    ctx.globalAlpha = p.opacity;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
}
/** Composite a declarative PostChain onto a rendered canvas, IN PLACE, in array order. */
export function applyPostChain(canvas, chain, frame) {
    if (!chain || chain.length === 0)
        return;
    if (!canvas.width || !canvas.height)
        return;
    const ctx = canvas.getContext('2d');
    if (!ctx)
        return;
    for (const pass of chain) {
        switch (pass.kind) {
            case 'bloom':
                passBloom(ctx, canvas, pass);
                break;
            case 'chromatic':
                passChromatic(ctx, canvas, pass);
                break;
            case 'vignette':
                passVignette(ctx, canvas, pass);
                break;
            case 'scanlines':
                passScanlines(ctx, canvas, pass);
                break;
            case 'grain':
                passGrain(ctx, canvas, pass, frame);
                break;
            case 'gradientOverlay':
                passGradientOverlay(ctx, canvas, pass);
                break;
        }
    }
}
//# sourceMappingURL=postfx.js.map