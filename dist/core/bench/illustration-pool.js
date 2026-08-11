/**
 * Illustration pool (Phase 2) — generate-once, reproject-many for Picasso illustrations.
 *
 * The logo already proves the economics: generate ONE Sanji IR per job and recolor it per variant
 * DETERMINISTICALLY (no LLM). Illustrations couldn't do this because the composer AGENT picks the
 * subject per page, so the generation can't be hoisted to a single pre-job step the way the logo's is.
 *
 * This pool bridges that gap: it is a SUBJECT-KEYED, single-flight cache shared across a fan-out wave's
 * variants (created once per composeVibes job, like the fal budget). The first variant to request a
 * subject pays the one svg-agent `generate` (LLM); every other variant — same subject, or a repeat
 * across the wave — REPROJECTS that cached IR to its own palette via the deterministic recolor path
 * (`recolorLogoIr` → `recolorFromIr`, no key, no tokens). Distinct generations are hard-capped per job
 * (`maxSubjects`); beyond the cap, a new subject reuses an existing pool entry (reprojected) rather than
 * generate — so illustration LLM spend is O(pool) per job instead of O(variants × assets-per-page).
 *
 * Coherence tradeoff (accepted, same as the logo): the base IR is generated from ONE base identity and
 * only its PALETTE is reprojected per variant, so variants share a re-skinned illustration rather than a
 * bespoke per-variant one. `toPicassoBrief`'s non-colour styling is anchored to the base identity.
 */
import { paletteHexes, recolorLogoIr } from "./logo-fanout.js";
/** Case-insensitive equality of two role palettes — lets the base-palette variant skip a redundant recolor. */
function samePalette(a, b) {
    return ["bg", "fg", "accent", "muted", "surface"].every((k) => a[k].toLowerCase() === b[k].toLowerCase());
}
/** Normalise a subject into a stable cache key (transparent illustrations are a distinct asset). */
function keyOf(subject, transparent) {
    return `${transparent ? "t" : "o"}:${subject.toLowerCase().trim().replace(/\s+/g, " ")}`;
}
const DEFAULT_POOL_SIZE = Math.max(1, Number(process.env["ASA_ILLUSTRATION_POOL_SIZE"] ?? 3));
/**
 * Create a per-job illustration pool. `benchClient` is stateless (spawns subprocesses), so one instance
 * is shared across the wave's variants. The base palette is snapshotted from `baseDs` at construction.
 */
export function createIllustrationPool(deps) {
    const maxSubjects = Math.max(1, deps.maxSubjects ?? DEFAULT_POOL_SIZE);
    const basePalette = paletteHexes(deps.baseDs);
    // key → the in-flight/settled base generation (single-flight: a concurrent same-subject acquire awaits it).
    const entries = new Map();
    // Insertion order of keys, for round-robin reuse once the distinct-subject cap is reached.
    const order = [];
    let reuseCursor = 0;
    function generateBase(subject, transparent) {
        return deps.benchClient
            .generateIllustration(deps.baseDs, { subject, ...(transparent ? { transparent: true } : {}) })
            .then(({ svg, source, tokensConsumed }) => ({ ir: source, svg, basePalette, tokensConsumed }))
            .catch((e) => {
            console.error(`[asa] illustration "${subject}" base generation failed (dropped):`, e instanceof Error ? e.message : e);
            return null;
        });
    }
    return {
        generatedCount: () => order.length,
        async acquire(subject, variantDs, opts) {
            const transparent = opts?.transparent ?? false;
            const key = keyOf(subject, transparent);
            let baseKey = key;
            // Decide generate-vs-reuse SYNCHRONOUSLY (before any await) so a concurrent burst of acquires can't
            // race past the cap or double-generate the same subject.
            if (!entries.has(key)) {
                if (entries.size < maxSubjects) {
                    entries.set(key, generateBase(subject, transparent));
                    order.push(key);
                }
                else {
                    // Cap reached — reuse an existing entry (round-robin so reuse spreads across the pool).
                    baseKey = order[reuseCursor++ % order.length];
                }
            }
            const base = await entries.get(baseKey);
            if (!base)
                return null;
            // Reproject to the variant palette. The base-palette variant (and every asset when the pool base IS
            // this vibe's own DS — the standalone fallback) skips the recolor entirely.
            const target = paletteHexes(variantDs);
            if (samePalette(base.basePalette, target)) {
                return { svg: base.svg, source: base.ir, tokensConsumed: base.tokensConsumed };
            }
            const recoloredIr = recolorLogoIr(base.ir, base.basePalette, target);
            try {
                const svg = await deps.benchClient.recolorFromIr(recoloredIr);
                return { svg, source: recoloredIr, tokensConsumed: base.tokensConsumed };
            }
            catch (e) {
                // A deterministic recolor render failed — ship the base mark rather than nothing (coherent, if in
                // the base palette). Mirrors the logo's placeholder-on-recolor-failure resilience.
                console.error(`[asa] illustration recolor render failed; using base palette:`, e instanceof Error ? e.message : e);
                return { svg: base.svg, source: base.ir, tokensConsumed: base.tokensConsumed };
            }
        },
    };
}
//# sourceMappingURL=illustration-pool.js.map