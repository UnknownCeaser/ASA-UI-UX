/**
 * Pure camera + layout math for the refinement canvas.
 *
 * One affine transform for the whole world: screen = world * scale + t. Artboards live at natural
 * pixel size inside the world (iframes are never CSS-scaled), so element picking inside an artboard
 * needs NO camera math — overlay-local px ARE iframe px. The camera only moves the world.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Camera {
  tx: number;
  ty: number;
  scale: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MIN_SCALE = 0.05;
export const MAX_SCALE = 2;

export type DeviceKey = "desktop" | "tablet" | "mobile";

export interface ArtboardSpec {
  key: DeviceKey;
  label: string;
  width: number;
  /** Fixed device-viewport height. The page scrolls INSIDE the frame (interact mode) — exactly how
   *  a real browser resolves vh units. Full-content-height frames were tried first and diverge on
   *  vh-heavy pages (each height increase re-resolves the vh sections, which regrow the content). */
  height: number;
}

export const ARTBOARDS: readonly ArtboardSpec[] = [
  { key: "desktop", label: "DESKTOP · 1440×900", width: 1440, height: 900 },
  { key: "tablet", label: "TABLET · 834×1115", width: 834, height: 1115 },
  { key: "mobile", label: "MOBILE · 390×844", width: 390, height: 844 },
];

export const ARTBOARD_GAP = 120;
export const ARTBOARDS_PER_ROW = 2;

/** World-space origins: a wrapping grid, ARTBOARDS_PER_ROW per row, row tops aligned. Two per row
 *  keeps the widest row narrow enough that the default fit-to-width framing shows the frames at
 *  roughly twice the size of a fit-everything single-row layout. */
export function artboardOrigins(specs: readonly ArtboardSpec[] = ARTBOARDS): Map<DeviceKey, Point> {
  const out = new Map<DeviceKey, Point>();
  let x = 0;
  let y = 0;
  let rowMaxH = 0;
  let inRow = 0;
  for (const s of specs) {
    if (inRow === ARTBOARDS_PER_ROW) {
      x = 0;
      y += rowMaxH + ARTBOARD_GAP;
      rowMaxH = 0;
      inRow = 0;
    }
    out.set(s.key, { x, y });
    x += s.width + ARTBOARD_GAP;
    rowMaxH = Math.max(rowMaxH, s.height);
    inRow++;
  }
  return out;
}

/** Union of the artboard rects — the zoom-to-fit bounds. */
export function worldBounds(specs: readonly ArtboardSpec[]): Rect {
  if (specs.length === 0) return { x: 0, y: 0, w: 1, h: 1 };
  const origins = artboardOrigins(specs);
  let maxX = 0;
  let maxY = 0;
  for (const s of specs) {
    const o = origins.get(s.key)!;
    maxX = Math.max(maxX, o.x + s.width);
    maxY = Math.max(maxY, o.y + s.height);
  }
  return { x: 0, y: 0, w: maxX, h: maxY };
}

const clampScale = (s: number): number => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

export function screenToWorld(p: Point, cam: Camera): Point {
  return { x: (p.x - cam.tx) / cam.scale, y: (p.y - cam.ty) / cam.scale };
}

export function worldToScreen(p: Point, cam: Camera): Point {
  return { x: p.x * cam.scale + cam.tx, y: p.y * cam.scale + cam.ty };
}

/** Zoom by `factor` keeping the world point under `cursor` (screen px) fixed on screen. */
export function zoomAt(cam: Camera, cursor: Point, factor: number): Camera {
  const scale = clampScale(cam.scale * factor);
  const k = scale / cam.scale;
  return {
    scale,
    tx: cursor.x - (cursor.x - cam.tx) * k,
    ty: cursor.y - (cursor.y - cam.ty) * k,
  };
}

export function panBy(cam: Camera, dx: number, dy: number): Camera {
  return { ...cam, tx: cam.tx + dx, ty: cam.ty + dy };
}

/** The default framing: fit the bounds WIDTH to the viewport so one grid row spans the screen.
 *  Top-aligned when the grid overflows vertically (pan/scroll reaches the lower rows), centered
 *  when everything fits. Never zooms in past 100%. */
export function fitToWidth(viewport: { w: number; h: number }, bounds: Rect, padding = 48): Camera {
  const availW = Math.max(1, viewport.w - padding * 2);
  const scale = clampScale(Math.min(1, availW / Math.max(1, bounds.w)));
  const scaledH = bounds.h * scale;
  const ty =
    scaledH + padding * 2 <= viewport.h
      ? (viewport.h - scaledH) / 2 - bounds.y * scale
      : padding - bounds.y * scale;
  return {
    scale,
    tx: (viewport.w - bounds.w * scale) / 2 - bounds.x * scale,
    ty,
  };
}

/** Zoom-to-fit: center `bounds` in the viewport with padding; never zoom in past 100%. */
export function fitToRect(viewport: { w: number; h: number }, bounds: Rect, padding = 48): Camera {
  const availW = Math.max(1, viewport.w - padding * 2);
  const availH = Math.max(1, viewport.h - padding * 2);
  const scale = clampScale(Math.min(1, availW / Math.max(1, bounds.w), availH / Math.max(1, bounds.h)));
  return {
    scale,
    tx: (viewport.w - bounds.w * scale) / 2 - bounds.x * scale,
    ty: (viewport.h - bounds.h * scale) / 2 - bounds.y * scale,
  };
}
