/**
 * Compute the scale to fit a 1440×960 desktop iframe into a container.
 *
 * Ported from panel.ts applyPreviewScale — same desktop dimensions so the
 * two clients render identically.
 */

export const DESKTOP_WIDTH = 1440;
export const DESKTOP_HEIGHT = 960;

export function computePreviewScale(containerWidth: number): {
  scale: number;
  height: number;
} {
  // +1px overscan: clientWidth is an integer while the real (grid-fraction) card width is fractional,
  // and browsers rasterize the scaled iframe layer at integer sizes — when the rounding lands short,
  // a white hairline shows at the card's right edge (Safari especially). One clipped pixel of a
  // 1440px-wide design is invisible; the sliver is not. The wrapper's overflow-hidden clips the excess.
  const scale = containerWidth ? (containerWidth + 1) / DESKTOP_WIDTH : 0.2639;
  const height = Math.round(DESKTOP_HEIGHT * scale);
  return { scale, height };
}
