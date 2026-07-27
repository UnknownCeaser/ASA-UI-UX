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

import type { DesignSystem } from "../design-system/types.js";
import type { BenchClient } from "./client.js";
import { paletteHexes, recolorLogoIr, type PaletteHexes } from "./logo-fanout.js";

/** An illustration acquired for a variant: the SVG rendered in the variant's palette + its editable IR. */
export interface AcquiredIllustration {
  /** SVG recolored to the requesting variant's palette (inline-ready). */
  svg: string;
  /** The editable Picasso IR in the variant's palette — persisted as AssetSource.source (reprojectable). */
  source: string;
  /** Token dot-paths the base brief consumed (→ AssetSource.tokensConsumed, the reproject gate). */
  tokensConsumed: string[];
}

export interface IllustrationPool {
  /**
   * Acquire an illustration for `subject`, rendered in `variantDs`'s palette. Generates the base IR once
   * per distinct subject (LLM), then reprojects (deterministic recolor, no LLM) to the variant palette.
   * Beyond the distinct-subject cap, reuses an existing pool entry (reprojected). Resolves null only when
   * the base generation itself failed (the caller drops the asset, as today).
   */
  acquire(
    subject: string,
    variantDs: DesignSystem,
    opts?: { transparent?: boolean },
  ): Promise<AcquiredIllustration | null>;
  /** Distinct base illustrations generated so far (for telemetry / the fan-out call-count assertion). */
  generatedCount(): number;
}

export interface IllustrationPoolDeps {
  /** Generates the base IR (generateIllustration) + deterministically recompiles a recolored IR (recolorFromIr). */
  benchClient: BenchClient;
  /** The job's base identity — every base illustration is generated (and palette-anchored) from this DS. */
  baseDs: DesignSystem;
  /** Hard cap on DISTINCT base generations per job. Beyond it, new subjects reuse a pool entry. Default 3. */
  maxSubjects?: number;
}

/** The settled base generation for one subject (null ⇒ the generation failed; acquirers get null). */
interface BaseIllustration {
  ir: string;
  svg: string;
  basePalette: PaletteHexes;
  tokensConsumed: string[];
}

/** Case-insensitive equality of two role palettes — lets the base-palette variant skip a redundant recolor. */
function samePalette(a: PaletteHexes, b: PaletteHexes): boolean {
  return (["bg", "fg", "accent", "muted", "surface"] as const).every(
    (k) => a[k].toLowerCase() === b[k].toLowerCase(),
  );
}

/** Normalise a subject into a stable cache key (transparent illustrations are a distinct asset). */
function keyOf(subject: string, transparent: boolean): string {
  return `${transparent ? "t" : "o"}:${subject.toLowerCase().trim().replace(/\s+/g, " ")}`;
}

const DEFAULT_POOL_SIZE = Math.max(1, Number(process.env["ASA_ILLUSTRATION_POOL_SIZE"] ?? 3));

/**
 * Create a per-job illustration pool. `benchClient` is stateless (spawns subprocesses), so one instance
 * is shared across the wave's variants. The base palette is snapshotted from `baseDs` at construction.
 */
export function createIllustrationPool(deps: IllustrationPoolDeps): IllustrationPool {
  const maxSubjects = Math.max(1, deps.maxSubjects ?? DEFAULT_POOL_SIZE);
  const basePalette = paletteHexes(deps.baseDs);
  // key → the in-flight/settled base generation (single-flight: a concurrent same-subject acquire awaits it).
  const entries = new Map<string, Promise<BaseIllustration | null>>();
  // Insertion order of keys, for round-robin reuse once the distinct-subject cap is reached.
  const order: string[] = [];
  let reuseCursor = 0;

  function generateBase(subject: string, transparent: boolean): Promise<BaseIllustration | null> {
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
        } else {
          // Cap reached — reuse an existing entry (round-robin so reuse spreads across the pool).
          baseKey = order[reuseCursor++ % order.length]!;
        }
      }

      const base = await entries.get(baseKey)!;
      if (!base) return null;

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
      } catch (e) {
        // A deterministic recolor render failed — ship the base mark rather than nothing (coherent, if in
        // the base palette). Mirrors the logo's placeholder-on-recolor-failure resilience.
        console.error(`[asa] illustration recolor render failed; using base palette:`, e instanceof Error ? e.message : e);
        return { svg: base.svg, source: base.ir, tokensConsumed: base.tokensConsumed };
      }
    },
  };
}
