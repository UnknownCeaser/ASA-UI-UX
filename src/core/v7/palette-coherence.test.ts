import test from "node:test";
import assert from "node:assert/strict";
import {
  hexToRgb,
  measurePaletteCoherence,
  paletteMixDistance,
  srgbToLab,
  V7_PALETTE_FOREIGN_THRESHOLD,
} from "./palette-coherence.js";

/** parallax-atrium as the page actually renders it — the cell whose plate both r7b reviewers failed. */
const ATRIUM = ["#04060d", "#eef1f8", "#62f5ff", "#8a93a8", "#0b1120"];
/** The archetype token accent r6 cut every plate from. It appears nowhere on an atrium page. */
const ACID_LIME = "#b6ff00";

function plateOf(hexes: readonly string[]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(hexes.length * 4);
  hexes.forEach((hex, index) => {
    const [r, g, b] = hexToRgb(hex)!;
    pixels.set([r, g, b, 255], index * 4);
  });
  return pixels;
}

test("a plate painted from the page's own inks is at zero distance", () => {
  const measured = measurePaletteCoherence(plateOf(ATRIUM), ATRIUM);
  assert.equal(measured.sampled, 5);
  assert.ok(measured.meanDistance < 0.001, `expected ~0, got ${measured.meanDistance}`);
  assert.equal(measured.foreignShare, 0);
});

test("the acid slab r6 shipped is foreign to the page it sat on", () => {
  const measured = measurePaletteCoherence(plateOf([ACID_LIME]), ATRIUM);
  assert.ok(measured.meanDistance > V7_PALETTE_FOREIGN_THRESHOLD * 2,
    `an ink from another palette should be unmistakable, got ${measured.meanDistance}`);
  assert.equal(measured.foreignShare, 1);
});

/**
 * The reason this measures segments and not points. A shader shades and mixes its inks, so a blend
 * from ground to accent is what a plate in the page's palette is SUPPOSED to look like. Scoring
 * against the five inks alone called those mid-tones foreign and would have failed a correct plate.
 */
test("a blend between two palette inks is not foreign, though it equals neither", () => {
  const [r1, g1, b1] = hexToRgb("#04060d")!;
  const [r2, g2, b2] = hexToRgb("#62f5ff")!;
  const midpoint = new Uint8ClampedArray([(r1 + r2) / 2, (g1 + g2) / 2, (b1 + b2) / 2, 255]);

  const mixDistance = measurePaletteCoherence(midpoint, ATRIUM).meanDistance;
  assert.ok(mixDistance < V7_PALETTE_FOREIGN_THRESHOLD,
    `a mix of two page inks must read as the page's own, got ${mixDistance}`);

  // Against the inks as isolated points the same pixel is far from all five — the bias this avoids.
  const asPoints = Math.min(...ATRIUM.map((hex) => {
    const [r, g, b] = hexToRgb(hex)!;
    return paletteMixDistance(srgbToLab(midpoint[0]!, midpoint[1]!, midpoint[2]!), [srgbToLab(r, g, b)]);
  }));
  assert.ok(asPoints > mixDistance, "the point form should be the stricter of the two");
});

test("transparent pixels carry no colour and are not counted", () => {
  const pixels = new Uint8ClampedArray([182, 255, 0, 0, 4, 6, 13, 255]);
  const measured = measurePaletteCoherence(pixels, ATRIUM);
  assert.equal(measured.sampled, 1, "the fully transparent acid pixel must not be judged");
  assert.equal(measured.foreignShare, 0);
});

test("an empty or unreadable palette never reports false coherence", () => {
  assert.equal(measurePaletteCoherence(plateOf([ACID_LIME]), []).foreignShare, 1);
  assert.equal(measurePaletteCoherence(plateOf([ACID_LIME]), ["not-a-colour"]).foreignShare, 1);
  // No pixels to judge is not a pass with a hidden zero — it reports nothing sampled.
  assert.deepEqual(measurePaletteCoherence(new Uint8ClampedArray(0), ATRIUM), { meanDistance: 0, foreignShare: 0, sampled: 0 });
});

test("hex parsing accepts the shorthand the stylesheets use and rejects the rest", () => {
  assert.deepEqual(hexToRgb("#04060d"), [4, 6, 13]);
  assert.deepEqual(hexToRgb("#fff"), [255, 255, 255]);
  assert.deepEqual(hexToRgb("04060d"), [4, 6, 13]);
  assert.equal(hexToRgb("color-mix(in srgb, red, blue)"), undefined);
  assert.equal(hexToRgb("#12"), undefined);
});
