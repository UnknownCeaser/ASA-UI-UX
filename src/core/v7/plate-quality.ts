/**
 * Plate quality — measurable proxies for the word the human reviewer actually used: "weak".
 *
 * Both r13 release refusals cite the abstract plate ("Weak Abstract asset"; "the abstract Asset
 * used is weak"). The gates measured palette fit, luminance, contrast, overlap — nothing could say
 * "this plate is washy and featureless". These metrics can: tonal range (a washy plate has almost
 * none), structure (a featureless fog has near-zero luminance gradient), and ink presence (a plate
 * that is mostly background reads as empty).
 *
 * REPORT-ONLY, and honestly so. The plan pre-committed calibration against the r13 board — floors
 * that fail the refused pages' plates and pass the released pages' — and the board cannot provide
 * it: both arms authored against byte-identical manifests, and the human refused fog-observatory-
 * editorial's TREATMENT while releasing its CONTROL. Same plates, opposite verdicts — so plate-
 * intrinsic weakness is not what separated them; binding and prominence did. The floors below are
 * therefore first-principles bounds verified against synthetic fields in plate-quality.test.ts,
 * the audit only reports, and the escalation is recorded here per the pre-registered fallback:
 * r13b should log these metrics per bound plate so a future human pass can calibrate them against
 * verdicts the manifests do not confound.
 */
import { srgbToLab, paletteMixDistance, hexToRgb, type V7Lab } from "./palette-coherence.js";

export interface PlateQualityMetrics {
  /** p90 − p10 of relative luminance over the sample. */
  tonalRange: number;
  /** Standard deviation of luminance. */
  tonalStddev: number;
  /** Mean absolute luminance gradient over 4-neighborhoods — edge/structure density. */
  structure: number;
  /** Share of pixels nearer (Lab) to any ink than to the background. */
  inkPresence: number;
}

/**
 * First-principles floors, deliberately loose: this exists to catch the degenerate tail (a near-
 * flat wash), not to arbitrate taste. STRAND modes (silk, rays, glyphs, reeded) leave background
 * visible by design and get lower structure floors — fog-observatory's softness is an intentional
 * register voice, not a defect.
 */
export const V7_PLATE_QUALITY_LIMITS = {
  fill: { tonalRange: 0.10, structure: 0.012 },
  strand: { tonalRange: 0.06, structure: 0.006 },
} as const;

function luminance(r: number, g: number, b: number): number {
  const channel = (value: number): number => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Pure measurement over an RGBA sample grid (the shape samplePixels returns). */
export function measurePlateQuality(
  pixels: Uint8Array | Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
  palette: { inks: readonly string[]; bg: string },
): PlateQualityMetrics {
  const count = width * height;
  const lum = new Float64Array(count);
  for (let index = 0; index < count; index += 1) {
    lum[index] = luminance(Number(pixels[index * 4]), Number(pixels[index * 4 + 1]), Number(pixels[index * 4 + 2]));
  }
  const sorted = Float64Array.from(lum).sort();
  const percentile = (p: number): number => sorted[Math.min(count - 1, Math.max(0, Math.round(p * (count - 1))))]!;
  const mean = lum.reduce((sum, value) => sum + value, 0) / count;
  const stddev = Math.sqrt(lum.reduce((sum, value) => sum + (value - mean) ** 2, 0) / count);
  let gradient = 0;
  let edges = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const here = lum[y * width + x]!;
      if (x + 1 < width) { gradient += Math.abs(here - lum[y * width + x + 1]!); edges += 1; }
      if (y + 1 < height) { gradient += Math.abs(here - lum[(y + 1) * width + x]!); edges += 1; }
    }
  }
  const inkLabs: V7Lab[] = [];
  for (const ink of palette.inks) {
    const rgb = hexToRgb(ink);
    if (rgb) inkLabs.push(srgbToLab(rgb[0], rgb[1], rgb[2]));
  }
  const bgRgb = hexToRgb(palette.bg);
  const bgLab = bgRgb ? srgbToLab(bgRgb[0], bgRgb[1], bgRgb[2]) : undefined;
  let inkNear = 0;
  for (let index = 0; index < count; index += 1) {
    const lab = srgbToLab(Number(pixels[index * 4]), Number(pixels[index * 4 + 1]), Number(pixels[index * 4 + 2]));
    const toInk = paletteMixDistance(lab, inkLabs);
    const toBg = bgLab ? paletteMixDistance(lab, [bgLab]) : Number.POSITIVE_INFINITY;
    if (toInk < toBg) inkNear += 1;
  }
  return {
    tonalRange: percentile(0.9) - percentile(0.1),
    tonalStddev: stddev,
    structure: edges > 0 ? gradient / edges : 0,
    inkPresence: inkNear / count,
  };
}

export interface PlateQualityVerdict {
  weak: boolean;
  metrics: PlateQualityMetrics;
  evidence: string;
}

/** Weak = tonal AND structure both under the mode-class floor — either alone is a legitimate style. */
export function judgePlateQuality(
  metrics: PlateQualityMetrics,
  modeClass: "fill" | "strand",
): PlateQualityVerdict {
  const limits = V7_PLATE_QUALITY_LIMITS[modeClass];
  const weak = metrics.tonalRange < limits.tonalRange && metrics.structure < limits.structure;
  const evidence = weak
    ? `tonal range ${metrics.tonalRange.toFixed(3)} < ${limits.tonalRange} AND structure ${metrics.structure.toFixed(4)} < ${limits.structure} (${modeClass} floors) — the plate reads as a near-flat wash`
    : `tonal range ${metrics.tonalRange.toFixed(3)}, structure ${metrics.structure.toFixed(4)}, ink presence ${(metrics.inkPresence * 100).toFixed(0)}% — clears the ${modeClass} floors`;
  return { weak, metrics, evidence };
}
