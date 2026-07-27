import { describe, expect, test } from "vitest";
import { computePreviewScale, DESKTOP_WIDTH, DESKTOP_HEIGHT } from "./previewScale";

describe("computePreviewScale", () => {
  test("overscans by a pixel so the painted iframe always covers a fractional card width", () => {
    // clientWidth is an integer; the true grid-fraction width can exceed it by up to half a pixel.
    // Without overscan that half-pixel shows as a white hairline at the card's right edge.
    for (const clientWidth of [360, 545, 546, 1024]) {
      const { scale } = computePreviewScale(clientWidth);
      expect(scale * DESKTOP_WIDTH).toBeGreaterThanOrEqual(clientWidth + 0.5);
    }
  });

  test("height tracks the desktop aspect at the overscanned scale", () => {
    const { scale, height } = computePreviewScale(546);
    expect(height).toBe(Math.round(DESKTOP_HEIGHT * scale));
  });

  test("zero width falls back to the panel default scale", () => {
    expect(computePreviewScale(0).scale).toBeCloseTo(0.2639, 4);
  });
});
