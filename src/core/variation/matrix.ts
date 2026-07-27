/**
 * Variation Matrix Sampler
 *
 * Samples N unique VariationVectors from the inspiration context.
 * Diversity constraint: no duplicate style rows within the same batch.
 * If there are fewer unique styles than requested, styles are recycled
 * but only after all unique styles have been used once.
 *
 * @deprecated v4 replaces the CSV-driven variation matrix with archetype
 * selection (see core/archetypes/select.ts). The pipeline no longer calls
 * buildVariationMatrix; this file is retained for one release to keep type
 * re-exports (VariationVector, DesignDials) stable for legacy SSE event
 * consumers. Delete in v4.1 alongside the v3 SSE event types in types.ts.
 */

import type { AestheticDirection, DesignDials, InspirationContext, VariationVector } from "../../types.js";

// ─── Deterministic seeded shuffle (Fisher-Yates) ──────────────────────────────

function shuffled<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/** Pick a random element from an array (never undefined if array is non-empty). */
function pick<T>(arr: T[]): T {
  if (arr.length === 0) throw new Error("Cannot pick from empty array");
  return arr[Math.floor(Math.random() * arr.length)]!;
}

// ─── Design dials presets ─────────────────────────────────────────────────────

/**
 * Four dial combinations cycled across variants to ensure diversity in
 * animation intensity, visual weight, and layout chaos.
 * Not user-configurable — internal diversity mechanism from taste-skill.
 */
const DIAL_PRESETS: DesignDials[] = [
  { designVariance: 8, motionIntensity: 7, visualDensity: 4 }, // bold + animated
  { designVariance: 3, motionIntensity: 2, visualDensity: 3 }, // quiet + minimal
  { designVariance: 6, motionIntensity: 5, visualDensity: 7 }, // balanced + dense
  { designVariance: 9, motionIntensity: 3, visualDensity: 5 }, // chaotic + calm
];

const AESTHETIC_DIRECTIONS: AestheticDirection[] = [
  "neutral",
  "brutalist",
  "soft",
  "minimalist",
];

// ─── Matrix builder ───────────────────────────────────────────────────────────

/**
 * Returns N variation vectors, each with a unique style row (until styles run out).
 *
 * Color, typography, and layout are sampled independently per vector —
 * diversity across those axes emerges from random selection over the
 * inspiration pool (typically 5–8 rows each).
 */
/** @deprecated Replaced by `selectArchetypes()` in v4. Delete in v4.1. */
export function buildVariationMatrix(
  ctx: InspirationContext,
  count: number
): VariationVector[] {
  const { styleRows, colorRows, fontRows, layoutRows, uxRows } = ctx;

  if (styleRows.length === 0) throw new Error("InspirationContext has no style rows");
  if (colorRows.length === 0) throw new Error("InspirationContext has no color rows");
  if (fontRows.length === 0) throw new Error("InspirationContext has no typography rows");
  if (layoutRows.length === 0) throw new Error("InspirationContext has no layout rows");
  // uxRows may be empty for niche queries — fall back gracefully via pick guard below

  // Shuffle styles and aesthetic directions, then cycle if count exceeds length
  const shuffledStyles = shuffled(styleRows);
  const shuffledAesthetics = shuffled(AESTHETIC_DIRECTIONS);
  const vectors: VariationVector[] = [];

  for (let i = 0; i < count; i++) {
    vectors.push({
      style: shuffledStyles[i % shuffledStyles.length]!,
      color: pick(colorRows),
      typography: pick(fontRows),
      layout: pick(layoutRows),
      uxPattern: uxRows.length > 0 ? pick(uxRows) : { Category: "", Issue: "", Platform: "Web", Description: "", Do: "", "Don't": "", Severity: "Low" } as unknown as typeof uxRows[0],
      dials: DIAL_PRESETS[i % DIAL_PRESETS.length]!,
      aestheticDirection: shuffledAesthetics[i % shuffledAesthetics.length]!,
    });
  }

  return vectors;
}
