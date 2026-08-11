/**
 * ASA V5 — templated HERO MOTIF (a design-as-code asset template).
 *
 * The bench's illustration agent (Picasso) draws bespoke SVG art via an LLM. Because generative art is
 * structured code, it can also be a TEMPLATE: a deterministic geometric composition seeded from the
 * design + drawn from the palette tokens. Zero LLM, scalable, on-identity — a code-native alternative to
 * a stock photo. The shape vocabulary echoes the identity's geometry (sharp archetypes → rectangles,
 * rounded → circles), so the motif reads as part of the same system.
 */
/** Seeded PRNG (mulberry32) — pure, deterministic per seed. */
function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const W = 400;
const H = 320;
const FILLS = ["var(--asa-color-accent)", "var(--asa-color-fg)", "var(--asa-color-muted)"];
/**
 * Render an inline SVG hero motif. `seed` makes it reproducible-but-varied per design. Fills the hero
 * container (preserveAspectRatio slice = cover). Sharp identities get rectangles, rounded get circles.
 */
export function renderHeroMotif(ds, seed = 1) {
    const rng = mulberry32(seed);
    const sharp = ds.tokens.radius.md.value <= 1;
    const shapes = [];
    const count = 6;
    for (let i = 0; i < count; i++) {
        const fill = FILLS[i % FILLS.length];
        const opacity = (0.35 + rng() * 0.5).toFixed(2);
        const cx = Math.round(rng() * W);
        const cy = Math.round(rng() * H);
        const size = Math.round(60 + rng() * 130);
        if (sharp) {
            const rot = Math.round(rng() * 45);
            shapes.push(`<rect x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" ` +
                `transform="rotate(${rot} ${cx} ${cy})" style="fill:${fill};opacity:${opacity}"/>`);
        }
        else {
            shapes.push(`<circle cx="${cx}" cy="${cy}" r="${Math.round(size / 2)}" style="fill:${fill};opacity:${opacity}"/>`);
        }
    }
    return (`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" ` +
        `aria-hidden="true" style="display:block">` +
        `<rect width="${W}" height="${H}" style="fill:var(--asa-color-surface)"/>` +
        shapes.join("") +
        `</svg>`);
}
//# sourceMappingURL=hero-motif.js.map