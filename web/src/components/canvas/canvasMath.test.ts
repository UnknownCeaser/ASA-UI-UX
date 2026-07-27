import { describe, expect, test } from "vitest";
import {
  ARTBOARDS,
  ARTBOARD_GAP,
  MAX_SCALE,
  MIN_SCALE,
  artboardOrigins,
  fitToRect,
  fitToWidth,
  panBy,
  screenToWorld,
  worldBounds,
  worldToScreen,
  zoomAt,
  type Camera,
} from "./canvasMath";

const cam: Camera = { tx: 120, ty: -40, scale: 0.6 };

describe("camera transforms", () => {
  test("screenToWorld and worldToScreen are inverses", () => {
    const p = { x: 333, y: 777 };
    const round = worldToScreen(screenToWorld(p, cam), cam);
    expect(round.x).toBeCloseTo(p.x, 9);
    expect(round.y).toBeCloseTo(p.y, 9);
  });

  test("zoomAt keeps the cursor's world point fixed on screen", () => {
    const cursor = { x: 500, y: 300 };
    const worldUnderCursor = screenToWorld(cursor, cam);
    for (const factor of [1.25, 0.8, 2.5, 0.1]) {
      const next = zoomAt(cam, cursor, factor);
      const after = worldToScreen(worldUnderCursor, next);
      expect(after.x).toBeCloseTo(cursor.x, 6);
      expect(after.y).toBeCloseTo(cursor.y, 6);
    }
  });

  test("zoomAt clamps to [MIN_SCALE, MAX_SCALE]", () => {
    expect(zoomAt(cam, { x: 0, y: 0 }, 1e6).scale).toBe(MAX_SCALE);
    expect(zoomAt(cam, { x: 0, y: 0 }, 1e-6).scale).toBe(MIN_SCALE);
  });

  test("panBy shifts translation only", () => {
    const next = panBy(cam, 10, -5);
    expect(next).toEqual({ tx: 130, ty: -45, scale: 0.6 });
  });
});

describe("fitToRect", () => {
  test("never zooms in past 100% and centers the bounds", () => {
    const viewport = { w: 2000, h: 2000 };
    const bounds = { x: 0, y: 0, w: 400, h: 300 };
    const fitted = fitToRect(viewport, bounds);
    expect(fitted.scale).toBe(1);
    const center = worldToScreen({ x: 200, y: 150 }, fitted);
    expect(center.x).toBeCloseTo(1000, 6);
    expect(center.y).toBeCloseTo(1000, 6);
  });

  test("fits large bounds inside the padded viewport", () => {
    const viewport = { w: 1000, h: 800 };
    const bounds = { x: 0, y: 0, w: 3924, h: 1200 }; // three artboards wide
    const fitted = fitToRect(viewport, bounds, 48);
    const tl = worldToScreen({ x: 0, y: 0 }, fitted);
    const br = worldToScreen({ x: bounds.w, y: bounds.h }, fitted);
    expect(tl.x).toBeGreaterThanOrEqual(48 - 1e-6);
    expect(br.x).toBeLessThanOrEqual(1000 - 48 + 1e-6);
    expect(tl.y).toBeGreaterThanOrEqual(0);
    expect(br.y).toBeLessThanOrEqual(800);
  });
});

describe("artboard layout", () => {
  test("origins wrap two per row; the third artboard starts a new row below the tallest frame", () => {
    const origins = artboardOrigins();
    expect(origins.get("desktop")).toEqual({ x: 0, y: 0 });
    expect(origins.get("tablet")).toEqual({ x: 1440 + ARTBOARD_GAP, y: 0 });
    expect(origins.get("mobile")).toEqual({ x: 0, y: 1115 + ARTBOARD_GAP }); // below row 1 (tablet is tallest)
    const bounds = worldBounds(ARTBOARDS);
    expect(bounds.w).toBe(1440 + ARTBOARD_GAP + 834); // widest row (desktop + tablet)
    expect(bounds.h).toBe(1115 + ARTBOARD_GAP + 844); // row 1 + gap + mobile
  });

  test("two visible artboards stay on one row", () => {
    const two = ARTBOARDS.filter((a) => a.key !== "tablet");
    const origins = artboardOrigins(two);
    expect(origins.get("desktop")).toEqual({ x: 0, y: 0 });
    expect(origins.get("mobile")).toEqual({ x: 1440 + ARTBOARD_GAP, y: 0 });
  });
});

describe("fitToWidth", () => {
  test("fits the bounds width to the padded viewport, top-aligned when the grid overflows", () => {
    const viewport = { w: 1300, h: 800 };
    const bounds = worldBounds(ARTBOARDS); // 2394 × 2079 — taller than the viewport at fit scale
    const fitted = fitToWidth(viewport, bounds, 48);
    const tl = worldToScreen({ x: 0, y: 0 }, fitted);
    const tr = worldToScreen({ x: bounds.w, y: 0 }, fitted);
    expect(tl.x).toBeCloseTo(48, 6);
    expect(tr.x).toBeCloseTo(1300 - 48, 6);
    expect(tl.y).toBeCloseTo(48, 6); // top-aligned — lower rows are reached by panning
    // roughly twice the frame size of fitting the whole grid on a wide-short viewport
    expect(fitted.scale).toBeGreaterThan(fitToRect(viewport, bounds, 48).scale * 1.3);
  });

  test("centers vertically when everything fits; never zooms in past 100%", () => {
    const viewport = { w: 4000, h: 4000 };
    const bounds = { x: 0, y: 0, w: 400, h: 300 };
    const fitted = fitToWidth(viewport, bounds);
    expect(fitted.scale).toBe(1);
    const center = worldToScreen({ x: 200, y: 150 }, fitted);
    expect(center.x).toBeCloseTo(2000, 6);
    expect(center.y).toBeCloseTo(2000, 6);
  });
});
