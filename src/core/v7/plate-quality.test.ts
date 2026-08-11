/**
 * Plate-quality metrics, verified on synthetic fields with known properties. The floors are
 * first-principles (see plate-quality.ts for why r13 could not calibrate them: shared manifests
 * put the same plates on both sides of every human verdict), so what these tests pin is that the
 * metrics MEASURE what they claim — a flat wash scores near zero on both axes, a structured field
 * scores high — and that the verdict only fires when both axes fail together.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { judgePlateQuality, measurePlateQuality, V7_PLATE_QUALITY_LIMITS } from "./plate-quality.js";

const W = 96;
const H = 54;

function field(fill: (x: number, y: number) => [number, number, number]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const [r, g, b] = fill(x, y);
      const at = (y * W + x) * 4;
      pixels[at] = r; pixels[at + 1] = g; pixels[at + 2] = b; pixels[at + 3] = 255;
    }
  }
  return pixels;
}

const PALETTE = { inks: ["#eef1f8", "#8892a8", "#5468ff", "#1a2030"], bg: "#070910" };

test("a near-flat wash is weak on both axes and judged weak in both mode classes", () => {
  // The degenerate tail the human called "weak abstract asset": one mid-gray with a whisper of
  // variation no reader would register.
  const wash = field((x) => {
    const value = 120 + (x % 3);
    return [value, value, value];
  });
  const metrics = measurePlateQuality(wash, W, H, PALETTE);
  assert.ok(metrics.tonalRange < V7_PLATE_QUALITY_LIMITS.strand.tonalRange, `tonal range ${metrics.tonalRange} not under the strictest floor`);
  assert.ok(metrics.structure < V7_PLATE_QUALITY_LIMITS.strand.structure, `structure ${metrics.structure} not under the strictest floor`);
  assert.equal(judgePlateQuality(metrics, "fill").weak, true);
  assert.equal(judgePlateQuality(metrics, "strand").weak, true);
  assert.match(judgePlateQuality(metrics, "fill").evidence, /near-flat wash/);
});

test("a structured high-contrast field clears both floors with margin", () => {
  // Alternating ink bands: strong tonal range, dense edges — what a healthy plate looks like to
  // these metrics regardless of taste.
  const banded = field((x, y) => ((x + y) % 8 < 4 ? [238, 241, 248] : [7, 9, 16]));
  const metrics = measurePlateQuality(banded, W, H, PALETTE);
  assert.ok(metrics.tonalRange > V7_PLATE_QUALITY_LIMITS.fill.tonalRange * 3, `tonal range ${metrics.tonalRange} has no margin`);
  assert.ok(metrics.structure > V7_PLATE_QUALITY_LIMITS.fill.structure * 3, `structure ${metrics.structure} has no margin`);
  assert.ok(metrics.inkPresence > 0.3, `ink presence ${metrics.inkPresence} — the field is cut from the palette, the metric must see it`);
  assert.equal(judgePlateQuality(metrics, "fill").weak, false);
});

test("one strong axis is enough to pass — soft registers are a voice, not a defect", () => {
  // A smooth full-range gradient: almost no local structure, but a wide tonal sweep. This is
  // fog-observatory's legitimate softness, and the AND rule must let it through.
  const gradient = field((x) => {
    const value = Math.round((x / (W - 1)) * 255);
    return [value, value, value];
  });
  const metrics = measurePlateQuality(gradient, W, H, PALETTE);
  assert.ok(metrics.tonalRange > V7_PLATE_QUALITY_LIMITS.fill.tonalRange, "the gradient's tonal range fell under the floor; the fixture is wrong");
  assert.equal(judgePlateQuality(metrics, "fill").weak, false);
  assert.equal(judgePlateQuality(metrics, "strand").weak, false);
});

test("the strand floors are strictly looser than the fill floors", () => {
  assert.ok(V7_PLATE_QUALITY_LIMITS.strand.tonalRange < V7_PLATE_QUALITY_LIMITS.fill.tonalRange);
  assert.ok(V7_PLATE_QUALITY_LIMITS.strand.structure < V7_PLATE_QUALITY_LIMITS.fill.structure);
});
