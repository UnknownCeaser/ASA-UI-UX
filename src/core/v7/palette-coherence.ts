/**
 * How far is a picture from the palette the page renders in?
 *
 * r6 put an acid yellow-green slab in the middle of a navy page and both reviewers of that cell
 * failed it; across r7b's board "an image whose colour appears nowhere else" was the single largest
 * defect, 13 of 16 labels. `register-palette.ts` fixed the cause — plates are now cut from the
 * colours the page actually renders — but a fix with no gate is a fix that can silently come undone,
 * and the property is measurable, so it is measured here rather than sent to a reviewer.
 *
 * The measure is distance in CIELAB to the palette's **1-skeleton**: the segments between every pair
 * of palette inks, not the inks themselves. That distinction is the whole design. A shader does not
 * paint five flat colours — it shades and mixes them, and a smooth blend from ground to accent is
 * exactly what a plate in the page's palette should look like. Scoring against the five points alone
 * calls that blend foreign: measured against r7c's own board, the anchor form flagged chrome-foundry
 * (a saturated orange accent over near-black, so every mid-tone between them is far from both) while
 * its plate had in fact just been corrected. Segments admit the blend and still reject the ink that
 * belongs to no pair.
 */

/** One colour in CIELAB. */
export type V7Lab = readonly [number, number, number];

export interface V7PaletteCoherence {
  /** Mean distance from a pixel to the nearest colour the palette can mix. Lower is closer. */
  meanDistance: number;
  /** Share of pixels beyond `foreignThreshold` — the part of the picture the page cannot account for. */
  foreignShare: number;
  /** Pixels measured, after transparent ones are discarded. */
  sampled: number;
}

/** Pixels below this alpha carry no colour to judge. */
const OPAQUE_ENOUGH = 8;

/** A pixel this far from anything the palette can mix reads as a different colour, not a shade of
 *  one. Just over the "different at a glance" threshold, deliberately generous: this exists to catch
 *  the acid slab, not to police a warm grey. */
export const V7_PALETTE_FOREIGN_THRESHOLD = 25;

export function hexToRgb(hex: string): readonly [number, number, number] | undefined {
  const value = hex.trim().replace(/^#/, "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return undefined;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

/** sRGB to CIELAB under D65 — the space where "how different do these look" is roughly linear. */
export function srgbToLab(r: number, g: number, b: number): V7Lab {
  const linear = (channel: number): number => {
    const v = channel / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function distanceToSegment(point: V7Lab, start: V7Lab, end: V7Lab): number {
  const dx = end[0] - start[0], dy = end[1] - start[1], dz = end[2] - start[2];
  const lengthSquared = dx * dx + dy * dy + dz * dz;
  // A degenerate segment is a point, which is the right answer for a one-colour palette.
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
    ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy + (point[2] - start[2]) * dz) / lengthSquared));
  return Math.hypot(
    point[0] - (start[0] + t * dx),
    point[1] - (start[1] + t * dy),
    point[2] - (start[2] + t * dz),
  );
}

/** Distance from a colour to the nearest colour the palette can produce by mixing two of its inks. */
export function paletteMixDistance(pixel: V7Lab, palette: readonly V7Lab[]): number {
  if (palette.length === 0) return Infinity;
  if (palette.length === 1) return distanceToSegment(pixel, palette[0]!, palette[0]!);
  let nearest = Infinity;
  for (let i = 0; i < palette.length; i += 1) {
    for (let j = i + 1; j < palette.length; j += 1) {
      const distance = distanceToSegment(pixel, palette[i]!, palette[j]!);
      if (distance < nearest) nearest = distance;
    }
  }
  return nearest;
}

/**
 * Measure RGBA pixel data against a palette of hex inks. Deterministic: same pixels and same inks
 * give the same numbers, which is what makes this usable as a gate rather than an impression.
 */
export function measurePaletteCoherence(
  pixels: ArrayLike<number>,
  paletteHex: readonly string[],
  options: { foreignThreshold?: number } = {},
): V7PaletteCoherence {
  const threshold = options.foreignThreshold ?? V7_PALETTE_FOREIGN_THRESHOLD;
  const palette = paletteHex
    .map(hexToRgb)
    .filter((rgb): rgb is readonly [number, number, number] => rgb !== undefined)
    .map(([r, g, b]) => srgbToLab(r, g, b));
  let total = 0, foreign = 0, sampled = 0;
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3]! < OPAQUE_ENOUGH) continue;
    const distance = paletteMixDistance(srgbToLab(pixels[index]!, pixels[index + 1]!, pixels[index + 2]!), palette);
    total += distance;
    if (distance > threshold) foreign += 1;
    sampled += 1;
  }
  return sampled === 0
    ? { meanDistance: 0, foreignShare: 0, sampled: 0 }
    : { meanDistance: total / sampled, foreignShare: foreign / sampled, sampled };
}
