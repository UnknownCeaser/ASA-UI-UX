/**
 * ASA V5 — the click-in RESOLVE step: an Archetype (categorical stances) → a concrete DesignSystem.
 *
 * This is the moment ASA commits an identity. The cheap N-vibe fan-out chooses a DIRECTION (an
 * archetype); selecting one resolves it into concrete tokens + a brief that every page and every
 * bench asset then reads from. Pure + deterministic: same archetype (+ prompt) → same DesignSystem.
 */
import { COLOR_BY_MOOD, TYPE_BY_STANCE, TYPE_SCALE_REM, LAYOUT_BY_STANCE, SPACE_PX, MOTION_DEFAULT, ILLUSTRATION_DEFAULT, resolveLayoutStructure, } from "./tables.js";
import { perturbTokens } from "./perturb.js";
import { displaySiblingsFor } from "./font-vocab.js";
// ─── Token constructors (omit `description` rather than set it undefined — exactOptionalProperty) ─
const color = (hex, description) => description === undefined ? { kind: "color", hex } : { kind: "color", hex, description };
const dim = (value, unit, description) => description === undefined ? { kind: "dimension", value, unit } : { kind: "dimension", value, unit, description };
const fam = (family, description) => description === undefined ? { kind: "fontFamily", family } : { kind: "fontFamily", family, description };
const wt = (weight) => ({ kind: "fontWeight", weight });
const dur = (value, unit) => ({ kind: "duration", value, unit });
const bez = (value) => ({ kind: "cubicBezier", value });
const num = (value) => ({ kind: "number", value });
/** Positive modulo — wrap any (even negative) index into [0, n). */
const wrapIndex = (i, n) => ((Math.trunc(i) % n) + n) % n;
/** Resolve an archetype into a concrete DesignSystem (the click-in step). */
export function resolveDesignSystem(identity, opts = {}) {
    // Pick a member of the mood's curated palette family (index 0 = canonical, wraps modulo size).
    const family = COLOR_BY_MOOD[identity.colorMood];
    const pal = family[wrapIndex(opts.paletteVariant ?? 0, family.length)];
    const type = TYPE_BY_STANCE[identity.typographyStance];
    const layout = LAYOUT_BY_STANCE[identity.layoutStance];
    const scale = {
        xs: dim(TYPE_SCALE_REM.xs, "rem"),
        sm: dim(TYPE_SCALE_REM.sm, "rem"),
        base: dim(TYPE_SCALE_REM.base, "rem"),
        lg: dim(TYPE_SCALE_REM.lg, "rem"),
        xl: dim(TYPE_SCALE_REM.xl, "rem"),
        "2xl": dim(TYPE_SCALE_REM["2xl"], "rem"),
        "3xl": dim(TYPE_SCALE_REM["3xl"], "rem"),
        "4xl": dim(TYPE_SCALE_REM["4xl"], "rem"),
    };
    const baseTokens = {
        color: {
            bg: color(pal.bg, "Page background"),
            fg: color(pal.fg, "Primary text / foreground"),
            accent: color(pal.accent, "Primary accent"),
            muted: color(pal.muted, "Muted / secondary"),
            surface: color(pal.surface, "Raised surface"),
        },
        typography: {
            displayFamily: fam(type.display, "Display / headline face"),
            bodyFamily: fam(type.body, "Body copy face"),
            monoFamily: fam(type.mono ?? ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"], "Monospace face"),
            weightRegular: wt(type.weightRegular),
            weightBold: wt(type.weightBold),
            scale,
        },
        space: {
            xs: dim(SPACE_PX.xs, "px"),
            sm: dim(SPACE_PX.sm, "px"),
            md: dim(SPACE_PX.md, "px"),
            lg: dim(SPACE_PX.lg, "px"),
            xl: dim(SPACE_PX.xl, "px"),
            "2xl": dim(SPACE_PX["2xl"], "px"),
        },
        radius: {
            sm: dim(layout.radius.sm, "px"),
            md: dim(layout.radius.md, "px"),
            lg: dim(layout.radius.lg, "px"),
        },
        motion: {
            durationFast: dur(MOTION_DEFAULT.durationFast, "ms"),
            durationBase: dur(MOTION_DEFAULT.durationBase, "ms"),
            durationSlow: dur(MOTION_DEFAULT.durationSlow, "ms"),
            easeStandard: bez(MOTION_DEFAULT.easeStandard),
            easeEmphasized: bez(MOTION_DEFAULT.easeEmphasized),
        },
        grid: {
            columns: num(layout.columns),
            gutter: dim(layout.gutter, "px"),
            maxWidth: dim(layout.maxWidth, "px"),
        },
        illustration: {
            lineWeight: dim(ILLUSTRATION_DEFAULT.lineWeight, "px", "Illustration stroke weight"),
            cornerRadius: dim(layout.radius.md, "px", "Illustration corner rounding"),
            detail: num(ILLUSTRATION_DEFAULT.detail),
        },
    };
    // Intra-archetype divergence: seed 0/undefined leaves baseTokens untouched (identity). A non-zero
    // seed may also swap the display face to a sibling within the archetype's typographic voice.
    const tokens = perturbTokens(baseTokens, opts.variantSeed ?? 0, {
        displaySiblings: displaySiblingsFor(identity.typographyStance),
    });
    // Explicit palette (a user style-seed or an authored take): the provided roles are PINNED — applied
    // AFTER perturbation so they ship byte-exact (a pinned reference must actually appear in the page,
    // and the author's WCAG bg/fg gate must hold in what ships). The divergence still varies everything
    // else (type drama, spacing, radius, faces, and any color roles the palette didn't provide).
    if (opts.palette) {
        for (const k of ["bg", "fg", "accent", "muted", "surface"]) {
            const v = opts.palette[k];
            if (v)
                tokens.color[k] = { ...tokens.color[k], hex: v.toLowerCase() };
        }
    }
    return {
        meta: {
            id: opts.id ?? identity.id,
            name: opts.name ?? identity.name,
            archetypeId: identity.id,
            version: 1,
            ...(opts.prompt !== undefined ? { prompt: opts.prompt } : {}),
        },
        brief: buildBrief(identity, opts.prompt),
        tokens,
        assets: {},
        layout: resolveLayoutStructure(identity.layoutStance, opts.layoutVariant ?? 0),
    };
}
/** Collapse a string to a single trimmed, length-capped line so interpolated (esp. user-supplied)
 *  text can't inject markdown STRUCTURE — a heading/fence/list needs its own line, and there are
 *  none left after newlines collapse. The brief later feeds an asset-generation LLM, so the user
 *  prompt is untrusted text, not markdown source. */
function sanitizeInline(s, max = 280) {
    const collapsed = s.replace(/\s+/g, " ").trim();
    return collapsed.length > max ? `${collapsed.slice(0, max - 1)}…` : collapsed;
}
/** The art-direction brief — markdown prose (the "why" layer). Drives on-thesis asset regeneration. */
function buildBrief(a, prompt) {
    const lines = [];
    lines.push(`# ${a.name}`);
    lines.push("");
    lines.push(sanitizeInline(a.description));
    lines.push("");
    if (prompt) {
        lines.push(`**Prompt:** ${sanitizeInline(prompt)}`);
        lines.push("");
    }
    lines.push(`**Mood:** ${a.colorMood} · **Type:** ${a.typographyStance} · **Layout:** ${a.layoutStance}`);
    lines.push("");
    if (a.techniques.length) {
        lines.push("## Direction");
        for (const t of a.techniques)
            lines.push(`- ${sanitizeInline(t)}`);
        lines.push("");
    }
    if (a.permissions.length) {
        lines.push("## Permissions (rules this identity may break)");
        for (const p of a.permissions)
            lines.push(`- ${sanitizeInline(p)}`);
        lines.push("");
    }
    return lines.join("\n").trimEnd() + "\n";
}
//# sourceMappingURL=resolve.js.map