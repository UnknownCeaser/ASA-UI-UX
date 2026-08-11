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
export declare const ASPECTS: Aspect[];
export type ArtifactScale = "sm" | "md" | "lg";
export declare const ARTIFACT_SCALES: ArtifactScale[];
export declare function isAspect(s: unknown): s is Aspect;
export declare function isArtifactScale(s: unknown): s is ArtifactScale;
/** width÷height (>1 landscape, =1 square, <1 portrait). */
export declare function aspectRatioValue(a: Aspect): number;
/** The CSS `aspect-ratio` value, e.g. "16 / 9". */
export declare function aspectRatioCss(a: Aspect): string;
/** Orientation bucket — used to map an aspect onto a tool that only supports 3 shapes (e.g. Wan I2V). */
export declare function orientation(a: Aspect): "landscape" | "square" | "portrait";
/** Wan 2.2 I2V accepts only 16:9 / 1:1 / 9:16 — map any requested aspect onto the nearest by orientation. */
export declare function toWanAspect(a: Aspect): "16:9" | "1:1" | "9:16";
/** Pick a per-tool value for a scale (defaults to md). Keeps each tool's size triples in one place. */
export declare function pickScale<T>(scale: ArtifactScale | undefined, triple: {
    sm: T;
    md: T;
    lg: T;
}): T;
/**
 * Given a target aspect + a LONG-EDGE pixel length, return integer {width,height} at that aspect. Used
 * by bakers (ascii-art crop, Scopper render) that need concrete pixel dims rather than a CSS box.
 */
export declare function dimsForAspect(a: Aspect, longEdge: number): {
    width: number;
    height: number;
};
//# sourceMappingURL=artifact-size.d.ts.map