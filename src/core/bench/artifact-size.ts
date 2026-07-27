/**
 * Artifact sizing (ASA V5) — a shared aspect/scale vocabulary the composer agent can request for any
 * bench asset, so a page can get a wide 16:9 hero band, a square tile, a tall 9:16 portrait, or a small
 * inline thumbnail shaped to its layout slot — instead of every tool emitting one fixed default.
 *
 * `aspect` is honoured differently per tool by its own builder (a CSS aspect-ratio box for media
 * fragments, a center-crop for the baked ascii grid, the native aspect_ratio for Wan video), but the
 * vocabulary + the ratio/orientation math live here so the whole surface stays consistent.
 */

export type Aspect = "1:1" | "4:3" | "16:9" | "3:4" | "9:16";
export const ASPECTS: Aspect[] = ["1:1", "4:3", "16:9", "3:4", "9:16"];

export type ArtifactScale = "sm" | "md" | "lg";
export const ARTIFACT_SCALES: ArtifactScale[] = ["sm", "md", "lg"];

export function isAspect(s: unknown): s is Aspect {
  return typeof s === "string" && (ASPECTS as string[]).includes(s);
}
export function isArtifactScale(s: unknown): s is ArtifactScale {
  return typeof s === "string" && (ARTIFACT_SCALES as string[]).includes(s);
}

const WH: Record<Aspect, { w: number; h: number }> = {
  "1:1": { w: 1, h: 1 },
  "4:3": { w: 4, h: 3 },
  "16:9": { w: 16, h: 9 },
  "3:4": { w: 3, h: 4 },
  "9:16": { w: 9, h: 16 },
};

/** width÷height (>1 landscape, =1 square, <1 portrait). */
export function aspectRatioValue(a: Aspect): number {
  const { w, h } = WH[a];
  return w / h;
}

/** The CSS `aspect-ratio` value, e.g. "16 / 9". */
export function aspectRatioCss(a: Aspect): string {
  const { w, h } = WH[a];
  return `${w} / ${h}`;
}

/** Orientation bucket — used to map an aspect onto a tool that only supports 3 shapes (e.g. Wan I2V). */
export function orientation(a: Aspect): "landscape" | "square" | "portrait" {
  const r = aspectRatioValue(a);
  return r > 1.05 ? "landscape" : r < 0.95 ? "portrait" : "square";
}

/** Wan 2.2 I2V accepts only 16:9 / 1:1 / 9:16 — map any requested aspect onto the nearest by orientation. */
export function toWanAspect(a: Aspect): "16:9" | "1:1" | "9:16" {
  const o = orientation(a);
  return o === "landscape" ? "16:9" : o === "portrait" ? "9:16" : "1:1";
}

/** Pick a per-tool value for a scale (defaults to md). Keeps each tool's size triples in one place. */
export function pickScale<T>(scale: ArtifactScale | undefined, triple: { sm: T; md: T; lg: T }): T {
  return triple[isArtifactScale(scale) ? scale : "md"];
}

/**
 * Given a target aspect + a LONG-EDGE pixel length, return integer {width,height} at that aspect. Used
 * by bakers (ascii-art crop, Scopper render) that need concrete pixel dims rather than a CSS box.
 */
export function dimsForAspect(a: Aspect, longEdge: number): { width: number; height: number } {
  const { w, h } = WH[a];
  if (w >= h) return { width: Math.round(longEdge), height: Math.round((longEdge * h) / w) };
  return { width: Math.round((longEdge * w) / h), height: Math.round(longEdge) };
}
