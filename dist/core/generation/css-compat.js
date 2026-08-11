/**
 * CSS Safari-compatibility pass (ASA V5).
 *
 * ASA's generated designs lean hard on modern CSS the agent AND the templates emit — above all
 * `color-mix(in oklab, …)` (22–65× per page: muted text, borders, surface tints, gradient stops).
 * `color-mix()` needs Safari 16.2+ (robust only from 16.4); on older Safari EVERY such declaration
 * is dropped, collapsing the colour system — while Chromium/Edge (always current) is unaffected.
 *
 * Fix: for every declaration whose value contains `color-mix()`, emit a STATIC fallback declaration
 * (the mix resolved to a concrete colour) IMMEDIATELY BEFORE the original. Modern browsers parse both
 * and keep the last one — so the live `color-mix()` + `var()` still drive the workbench re-theme —
 * while old Safari drops the unknown declaration and lands on the resolved hex. We also mirror
 * `backdrop-filter` to `-webkit-backdrop-filter`. Pure, deterministic, and a no-op when nothing matches.
 *
 * Scope is intentionally conservative: only `color-mix()` expressions whose colours fully resolve to
 * concrete values (hex / rgb(a) / named / a resolvable custom property) get a fallback; anything with an
 * unresolvable input is left exactly as-is (no worse than today).
 */
import { injectRevealFailsafe } from "./reveal-failsafe.js";
import { repairNakedRuntime } from "./repair-runtime.js";
import { auditSlop, injectSlopComment, injectSectionIds } from "./slop-lint.js";
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
function srgbToLinear(c) {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}
function linearToSrgb(c) {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(clamp01(v) * 255);
}
function rgbaToOklab(c) {
    const lr = srgbToLinear(c.r), lg = srgbToLinear(c.g), lb = srgbToLinear(c.b);
    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
    const l_ = Math.cbrt(l), m_ = Math.cbrt(m), s_ = Math.cbrt(s);
    return {
        L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
        a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
        b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
        alpha: c.a,
    };
}
function oklabToRgba(o) {
    const l_ = o.L + 0.3963377774 * o.a + 0.2158037573 * o.b;
    const m_ = o.L - 0.1055613458 * o.a - 0.0638541728 * o.b;
    const s_ = o.L - 0.0894841775 * o.a - 1.2914855480 * o.b;
    const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
    return {
        r: linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        g: linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        b: linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
        a: clamp01(o.alpha),
    };
}
// ─── Colour parsing / formatting ─────────────────────────────────────────────────
const NAMED = {
    black: { r: 0, g: 0, b: 0, a: 1 },
    white: { r: 255, g: 255, b: 255, a: 1 },
    transparent: { r: 0, g: 0, b: 0, a: 0 },
};
/** Parse a concrete colour token to RGBA, or null if it isn't one we can resolve. */
export function parseColor(input) {
    const s = input.trim().toLowerCase();
    if (s in NAMED)
        return { ...NAMED[s] };
    if (s.startsWith("#")) {
        const h = s.slice(1);
        const hex = (a, b) => parseInt(a + b, 16);
        if (h.length === 3 || h.length === 4) {
            const r = hex(h[0], h[0]), g = hex(h[1], h[1]), b = hex(h[2], h[2]);
            const a = h.length === 4 ? hex(h[3], h[3]) / 255 : 1;
            return { r, g, b, a };
        }
        if (h.length === 6 || h.length === 8) {
            const r = hex(h[0], h[1]), g = hex(h[2], h[3]), b = hex(h[4], h[5]);
            const a = h.length === 8 ? hex(h[6], h[7]) / 255 : 1;
            if ([r, g, b].some(Number.isNaN))
                return null;
            return { r, g, b, a };
        }
        return null;
    }
    const rgb = s.match(/^rgba?\(([^)]+)\)$/);
    if (rgb) {
        const parts = rgb[1].split(/[,\/\s]+/).filter(Boolean);
        if (parts.length < 3)
            return null;
        const num = (p) => (p.endsWith("%") ? (parseFloat(p) / 100) * 255 : parseFloat(p));
        const r = num(parts[0]), g = num(parts[1]), b = num(parts[2]);
        let a = 1;
        if (parts[3] !== undefined)
            a = parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
        if ([r, g, b, a].some((n) => Number.isNaN(n)))
            return null;
        return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a };
    }
    return null;
}
const hx = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
/** Format RGBA as #rrggbb (opaque) or #rrggbbaa (translucent) — universally supported. */
export function formatColor(c) {
    const base = `#${hx(c.r)}${hx(c.g)}${hx(c.b)}`;
    if (c.a >= 1)
        return base;
    return `${base}${hx(clamp01(c.a) * 255)}`;
}
// ─── color-mix() evaluation ──────────────────────────────────────────────────────
/** Split a color-mix argument list on top-level commas (parens-aware). */
function splitTopLevel(s, sep = ",") {
    const out = [];
    let depth = 0, cur = "";
    for (const ch of s) {
        if (ch === "(")
            depth++;
        else if (ch === ")")
            depth--;
        if (ch === sep && depth === 0) {
            out.push(cur);
            cur = "";
        }
        else
            cur += ch;
    }
    out.push(cur);
    return out;
}
/** A colour term + optional explicit percentage, e.g. "var(--x) 75%" or "black". */
function parseColorTerm(term, resolve) {
    const t = term.trim();
    const pm = t.match(/\s(\d*\.?\d+)%\s*$/);
    const pct = pm ? parseFloat(pm[1]) : null;
    const colorRaw = (pm ? t.slice(0, pm.index).trim() : t).trim();
    const resolved = resolve(colorRaw);
    if (resolved === null)
        return null;
    const rgba = parseColor(resolved);
    if (!rgba)
        return null;
    return { rgba, pct };
}
/**
 * Evaluate a single `color-mix(in <space>, c1 [p1%], c2 [p2%])` to a concrete colour string.
 * `resolve` maps a raw colour token (hex/named/`var(--x)`) to a concrete colour string or null.
 * Supports the oklab / oklch / srgb / lab spaces (all mixed in OKLab — a close, always-legible
 * approximation for a fallback; the live color-mix still governs modern browsers). Null if unresolvable.
 */
export function evaluateColorMix(expr, resolve) {
    const m = expr.match(/^color-mix\(\s*in\s+[\w-]+\s*,\s*([\s\S]+)\)$/i);
    if (!m)
        return null;
    const args = splitTopLevel(m[1]);
    if (args.length !== 2)
        return null; // only the two-colour form
    const t1 = parseColorTerm(args[0], resolve);
    const t2 = parseColorTerm(args[1], resolve);
    if (!t1 || !t2)
        return null;
    // CSS percentage normalisation.
    let p1 = t1.pct, p2 = t2.pct;
    if (p1 === null && p2 === null) {
        p1 = 50;
        p2 = 50;
    }
    else if (p1 === null)
        p1 = 100 - p2;
    else if (p2 === null)
        p2 = 100 - p1;
    const sum = p1 + p2;
    if (sum === 0)
        return null;
    const alphaScale = sum < 100 ? sum / 100 : 1; // sum<100 → result alpha scaled down
    const w1 = p1 / sum, w2 = p2 / sum;
    const o1 = rgbaToOklab(t1.rgba), o2 = rgbaToOklab(t2.rgba);
    // Premultiplied-alpha interpolation (per spec) so mixing with `transparent` behaves correctly.
    const a1 = o1.alpha, a2 = o2.alpha;
    const outA = a1 * w1 + a2 * w2;
    const pm = (c1, c2) => {
        const v = c1 * a1 * w1 + c2 * a2 * w2;
        return outA === 0 ? 0 : v / outA;
    };
    const mixed = { L: pm(o1.L, o2.L), a: pm(o1.a, o2.a), b: pm(o1.b, o2.b), alpha: outA * alphaScale };
    return formatColor(oklabToRgba(mixed));
}
// ─── Value + declaration rewriting ───────────────────────────────────────────────
/** Find the `color-mix( … )` substring starting at `from`, returning [start, end) or null (parens-matched). */
function findColorMix(value, from = 0) {
    const idx = value.toLowerCase().indexOf("color-mix(", from);
    if (idx === -1)
        return null;
    let depth = 0;
    for (let i = idx + "color-mix".length; i < value.length; i++) {
        if (value[i] === "(")
            depth++;
        else if (value[i] === ")") {
            depth--;
            if (depth === 0)
                return [idx, i + 1];
        }
    }
    return null;
}
/**
 * Replace every resolvable `color-mix()` in a property value with its concrete colour.
 * Returns the rewritten value and whether ALL color-mix()es resolved (so a nested/gradient value
 * only becomes a fallback when it is fully concrete). Innermost-first so nested mixes resolve.
 */
export function resolveColorMixInValue(value, resolve) {
    let out = value, changed = false, fullyResolved = true;
    // Repeatedly resolve the LAST (deepest-rightmost) color-mix so nested ones collapse inside-out.
    for (let guard = 0; guard < 64; guard++) {
        let span = null;
        // pick the color-mix whose body contains no further color-mix (innermost)
        let scan = 0;
        while (true) {
            const s = findColorMix(out, scan);
            if (!s)
                break;
            const body = out.slice(s[0] + "color-mix(".length, s[1] - 1);
            if (!body.toLowerCase().includes("color-mix(")) {
                span = s;
                break;
            }
            scan = s[0] + "color-mix(".length; // descend into this one to find an inner
        }
        if (!span)
            break;
        const expr = out.slice(span[0], span[1]);
        const resolved = evaluateColorMix(expr, resolve);
        if (resolved === null) {
            fullyResolved = false;
            break;
        }
        out = out.slice(0, span[0]) + resolved + out.slice(span[1]);
        changed = true;
    }
    if (findColorMix(out, 0))
        fullyResolved = false;
    return { value: out, fullyResolved, changed };
}
/** Split a declaration block body into `prop: value` decls on top-level `;` (parens/string-aware). */
function splitDeclarations(body) {
    const out = [];
    let depth = 0, cur = "", inStr = null;
    for (const ch of body) {
        if (inStr) {
            cur += ch;
            if (ch === inStr)
                inStr = null;
            continue;
        }
        if (ch === '"' || ch === "'")
            inStr = ch;
        else if (ch === "(")
            depth++;
        else if (ch === ")")
            depth--;
        if (ch === ";" && depth === 0) {
            out.push(cur);
            cur = "";
        }
        else
            cur += ch;
    }
    if (cur.trim())
        out.push(cur);
    return out;
}
/** Add Safari fallbacks to a set of declarations (the body between `{ }`), preserving order + whitespace-ish. */
function patchDeclarations(body, resolve) {
    const decls = splitDeclarations(body);
    // Idempotency: finalize now runs on every refine turn, so the body may already carry the
    // fallbacks a previous pass emitted — re-emitting them would grow the HTML every turn.
    const existing = new Set(decls.map((d) => d.trim().toLowerCase()));
    return decls
        .map((decl) => {
        const ci = decl.indexOf(":");
        if (ci === -1)
            return decl;
        const prop = decl.slice(0, ci);
        const val = decl.slice(ci + 1);
        const propTrim = prop.trim().toLowerCase();
        let prefix = "";
        // backdrop-filter → also emit the -webkit- prefixed twin (before, so it's the base).
        if (propTrim === "backdrop-filter") {
            const twin = `-webkit-backdrop-filter:${val}`;
            if (!existing.has(twin.trim().toLowerCase()))
                prefix += `${twin};`;
        }
        if (val.toLowerCase().includes("color-mix(")) {
            const { value: resolved, fullyResolved, changed } = resolveColorMixInValue(val, resolve);
            if (changed && fullyResolved) {
                // static fallback FIRST, then the live declaration (modern browsers keep the live one).
                const fallback = `${prop}:${resolved}`;
                if (!existing.has(fallback.trim().toLowerCase()))
                    prefix += `${fallback};`;
            }
        }
        return prefix + decl;
    })
        .join(";");
}
/** Build a `var(--x)` resolver from a token→colour map, resolving one level of var() indirection. */
export function makeResolver(vars) {
    const direct = (name) => {
        const v = vars[name];
        if (v === undefined)
            return null;
        const inner = v.trim().match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)$/);
        if (inner)
            return vars[inner[1]] ?? inner[2]?.trim() ?? null;
        return v;
    };
    return (raw) => {
        const t = raw.trim();
        const vm = t.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)$/);
        if (vm)
            return direct(vm[1]) ?? (vm[2] ? vm[2].trim() : null);
        if (t.toLowerCase().startsWith("color-mix("))
            return evaluateColorMix(t, (r) => (r.trim().startsWith("var(") ? direct(r.trim().replace(/^var\(\s*(--[\w-]+).*$/, "$1")) : r));
        return parseColor(t) ? t : null;
    };
}
/** Collect every `--name: <value>;` custom property defined anywhere in the HTML (for var resolution). */
export function collectCssVars(html) {
    const vars = {};
    const re = /(--[\w-]+)\s*:\s*([^;{}]+)[;}]/g;
    let m;
    while ((m = re.exec(html))) {
        const name = m[1], val = m[2].trim();
        if (!(name in vars))
            vars[name] = val; // first definition wins (usually :root)
    }
    return vars;
}
/**
 * Add old-Safari fallbacks to a full generated HTML document: every `color-mix()` declaration in a
 * `<style>` block or an inline `style="…"` gets a resolved-hex sibling before it, and `backdrop-filter`
 * gets its `-webkit-` twin. `extraVars` (e.g. the DesignSystem palette) augments the vars scraped from
 * the HTML. Deterministic; returns the HTML unchanged when there is nothing to patch.
 */
export function addSafariCssFallbacks(html, extraVars = {}) {
    if (!/color-mix\(|backdrop-filter/i.test(html))
        return html;
    const vars = { ...collectCssVars(html), ...extraVars };
    const resolve = makeResolver(vars);
    // 1) <style> … </style> blocks — patch each rule's declaration body.
    let out = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (full, css) => {
        const patched = css.replace(/\{([^{}]*)\}/g, (_m, decls) => `{${patchDeclarations(decls, resolve)}}`);
        return full.replace(css, patched);
    });
    // 2) inline style="…" attributes.
    out = out.replace(/\sstyle=("|')([\s\S]*?)\1/gi, (full, q, decls) => {
        if (!/color-mix\(|backdrop-filter/i.test(decls))
            return full;
        return ` style=${q}${patchDeclarations(decls, resolve)}${q}`;
    });
    return out;
}
/** The palette custom-property → hex map from a DesignSystem, for resolving color-mix() fallbacks. */
export function paletteVars(ds) {
    if (!ds)
        return {};
    const c = ds.tokens.color;
    return {
        "--asa-color-bg": c.bg.hex,
        "--asa-color-fg": c.fg.hex,
        "--asa-color-accent": c.accent.hex,
        "--asa-color-muted": c.muted.hex,
        "--asa-color-surface": c.surface.hex,
    };
}
/** A 1×1 fully-transparent GIF — the placeholder src for a deduped <img>, so its own content box is
 *  transparent and the shared background-image shows through. */
const TRANSPARENT_PX = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
/** djb2 → unsigned base36; stable, filename/CSS-ident safe. Used to key a duplicated payload → var. */
function hashPayload(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++)
        h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
}
/** Intrinsic pixel size of a base64 raster, from its header only (dependency-free). Returns null for an
 *  unrecognized/short payload — the caller then just omits the width/height hint and lets CSS size the box.
 *  Covers the formats the bench asset tools emit (PNG / GIF / JPEG / WebP: VP8, VP8L, VP8X). */
export function rasterSize(dataUri) {
    const comma = dataUri.indexOf(",");
    if (comma < 0)
        return null;
    let b;
    try {
        b = Buffer.from(dataUri.slice(comma + 1), "base64");
    }
    catch {
        return null;
    }
    if (b.length < 26)
        return null;
    // PNG — IHDR width/height are big-endian at 16/20.
    if (b[0] === 0x89 && b[1] === 0x50)
        return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    // GIF — logical-screen width/height are little-endian at 6/8.
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46)
        return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
    // WebP — RIFF <size> WEBP <fourcc> …
    if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
        const fmt = b.toString("ascii", 12, 16);
        if (fmt === "VP8X")
            return { w: (b.readUIntLE(24, 3) & 0xffffff) + 1, h: (b.readUIntLE(27, 3) & 0xffffff) + 1 };
        if (fmt === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a)
            return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
        if (fmt === "VP8L" && b[20] === 0x2f) {
            const bits = b.readUInt32LE(21);
            return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
        }
        return null;
    }
    // JPEG — scan segment markers for the first SOF (frame header carries the dimensions).
    if (b[0] === 0xff && b[1] === 0xd8) {
        let o = 2;
        while (o + 9 < b.length) {
            if (b[o] !== 0xff) {
                o++;
                continue;
            }
            const marker = b[o + 1] ?? 0;
            if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
                return { h: b.readUInt16BE(o + 5), w: b.readUInt16BE(o + 7) };
            o += 2 + b.readUInt16BE(o + 2);
        }
    }
    return null;
}
const INLINE_IMG_RE = /<img\b[^>]*?\ssrc=("|')(data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+)\1[^>]*>/gi;
/** Collapse byte-identical inlined rasters that appear more than once. When an agent reuses the same
 *  bench-asset placeholder in two spots, `inlineAssets` embeds the FULL base64 at each — one coffee
 *  landing page carried three illustrations twice over, doubling the file to 2.2MB and blanking the
 *  scaled gallery preview under memory pressure. We hoist each DUPLICATED payload into a single `:root`
 *  var and drive every use as a `background-image`, keeping the `<img>` element (alt/role/class) and
 *  no-JS rendering; a parsed intrinsic width/height keeps the box from collapsing onto the 1×1 src.
 *  Payloads that appear once are left untouched (no benefit, no risk); duplicate DOM ids are stripped. */
export function dedupeInlineImages(html) {
    const matches = [...html.matchAll(INLINE_IMG_RE)];
    if (matches.length < 2)
        return html;
    const count = new Map();
    for (const m of matches) {
        const payload = m[2];
        if (payload)
            count.set(payload, (count.get(payload) ?? 0) + 1);
    }
    const varOf = new Map();
    const defs = [];
    for (const [payload, n] of count) {
        if (n < 2)
            continue;
        const v = `--asa-img-${hashPayload(payload)}`;
        varOf.set(payload, v);
        defs.push(`${v}:url("${payload}")`);
    }
    if (varOf.size === 0)
        return html;
    const seenId = new Set();
    const out = html.replace(INLINE_IMG_RE, (tag, _q, payload) => {
        const v = varOf.get(payload);
        if (!v)
            return tag; // unique payload — leave it exactly as-is
        let t = tag.replace(/\ssrc=("|')data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+\1/i, ` src="${TRANSPARENT_PX}"`);
        const dim = rasterSize(payload);
        if (dim && !/\swidth\s*=/i.test(t))
            t = t.replace(/<img\b/i, `<img width="${dim.w}" height="${dim.h}"`);
        const bg = `background-image:var(${v});background-size:contain;background-repeat:no-repeat;background-position:center`;
        t = /\sstyle=("|')/i.test(t)
            ? t.replace(/\sstyle=("|')([\s\S]*?)\1/i, (_s, sq, decls) => ` style=${sq}${decls.replace(/\s*;?\s*$/, "")};${bg}${sq}`)
            : t.replace(/<img\b/i, `<img style="${bg}"`);
        // A reused placeholder carries a duplicate id="…"; keep it on the first, strip it on repeats (valid DOM).
        t = t.replace(/\sid=("|')([^"']+)\1/i, (full, _iq, idv) => {
            if (seenId.has(idv))
                return "";
            seenId.add(idv);
            return full;
        });
        return t;
    });
    const styleBlock = `<style id="asa-img-dedup">:root{${defs.join(";")}}</style>`;
    return /<body[^>]*>/i.test(out)
        ? out.replace(/(<body[^>]*>)/i, `$1\n${styleBlock}`)
        : styleBlock + out;
}
/** Drop an SVG reference (`url(#id)`) token from a CSS `filter` value, keeping any real filter FUNCTIONS
 *  (blur/contrast/…) that sat alongside it. Returns "none" if the SVG ref was the whole value. */
function stripSvgFilterRef(value) {
    const kept = value
        .replace(/url\(\s*['"]?#[^)]*\)/gi, " ")
        .replace(/\s{2,}/g, " ")
        .replace(/^[\s,]+|[\s,]+$/g, "")
        .trim();
    return kept === "" ? "none" : kept;
}
/** Neutralize a whole-page SVG filter (`filter: url(#id)` on `html`/`body`, inline OR via a class those
 *  roots carry). WHY: WebKit/Safari renders a page-root element BLANK when a live SVG `feTurbulence`/
 *  `feDisplacementMap` filter is applied to it — a coffee page authored a `body.asa-fx-grain{filter:
 *  url(#asa-fx-grain)}` grain and Safari showed nothing while Chrome rendered fine (the composer is even
 *  taught to reach for `filter:url(#…)`, so this recurs). It ALSO breaks IntersectionObserver geometry on
 *  the same page, so scroll-reveal content never un-hides. We strip only the `url(#…)` term (any co-located
 *  blur/contrast survives), scoped to root-level selectors — section-scoped SVG filters are left intact.
 *  Deterministic; no-op when the page has no root SVG filter. The grain is decorative; correctness wins. */
export function neutralizeRootSvgFilters(html) {
    // Cheap early-out: no SVG-ref filter anywhere → nothing to do.
    if (!/filter\s*:[^;}"']*url\(\s*['"]?#/i.test(html))
        return html;
    // Classes carried by <html>/<body> — a rule targeting one of these paints the whole page.
    const rootClasses = new Set();
    for (const m of html.matchAll(/<(?:html|body)\b[^>]*\sclass=("|')([^"']*)\1/gi))
        for (const c of (m[2] ?? "").split(/\s+/))
            if (c)
                rootClasses.add(c);
    const patchDecls = (decls) => decls.replace(/(^|;)\s*(-webkit-)?filter\s*:([^;]*)/gi, (whole, sep, wk, val) => /url\(\s*['"]?#/i.test(val) ? `${sep}${wk ?? ""}filter:${stripSvgFilterRef(val)}` : whole);
    // 1) inline style on <html>/<body>
    let out = html.replace(/(<(?:html|body)\b[^>]*\sstyle=)("|')([\s\S]*?)\2/gi, (full, pre, q, decls) => /filter\s*:[^;]*url\(\s*['"]?#/i.test(decls) ? `${pre}${q}${patchDecls(decls)}${q}` : full);
    // 2) CSS rules whose selector targets a root (html/body/:root or a class html/body carries).
    const targetsRoot = (selector) => selector.split(",").some((s) => {
        const sel = s.trim();
        if (/^(html|body|:root)\b/i.test(sel))
            return true;
        const classes = [...sel.matchAll(/\.([-\w]+)/g)].map((m) => m[1]);
        // A bare class selector (no descendant/combinator) that html/body actually carries.
        return classes.length > 0 && classes.every((c) => rootClasses.has(c)) && !/[ >~+]/.test(sel.replace(/^\.[-\w]+/, ""));
    });
    out = out.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (block, css) => {
        if (!/url\(\s*['"]?#/i.test(css))
            return block;
        const patched = css.replace(/([^{}]+)\{([^{}]*)\}/g, (rule, sel, body) => /filter\s*:[^;}]*url\(\s*['"]?#/i.test(body) && targetsRoot(sel) ? `${sel}{${patchDecls(body)}}` : rule);
        return block.replace(css, patched);
    });
    return out;
}
/** Finalize a generated design's HTML for delivery: (1) Safari CSS fallbacks (resolving vars from the
 *  palette), (2) the reveal failsafe so a hand-rolled scroll-reveal that errors can't ship a blank void,
 *  (3) V6 comment-mode section ids, (4) the V6 always-on anti-slop lint (findings ride along as an
 *  inspectable HTML comment), (5) dedup of byte-identical inlined rasters so a reused asset can't bloat
 *  the file (and blank the preview), and (6) neutralizing whole-page SVG filters that blank Safari. All
 *  passes are deterministic and no-op when nothing matches. */
export function finalizeDesignHtml(html, ds) {
    // Structural repair FIRST: an agent edit can eat the runtime <script>'s opening tag and leave the
    // bundle rendering as visible text — heal that before anything else reads the document.
    const { html: healed, repaired } = repairNakedRuntime(html);
    if (repaired > 0)
        console.warn(`[asa] repaired ${repaired} naked runtime script segment(s) at finalize`);
    let out = injectRevealFailsafe(addSafariCssFallbacks(healed, paletteVars(ds)));
    out = injectSectionIds(out);
    out = injectSlopComment(out, auditSlop(out, ds));
    out = dedupeInlineImages(out);
    out = neutralizeRootSvgFilters(out);
    return out;
}
//# sourceMappingURL=css-compat.js.map