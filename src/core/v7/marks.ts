/**
 * Marks — layer 3 of the composition grammar: what a box IS, at rest.
 *
 * The engine already lets an author say what a section contains (props), which arrangement it takes
 * (variant), and where it sits in the spine (placement). Nothing let them say how the box PRESENTS
 * itself — whether it is bounded, whether it lifts off the shell, how it meets its neighbour, how
 * much weight it carries. Five blinded rounds converged on that gap from the other side: the
 * strictest reviewer failed nearly every page for wide-viewport "dead bands" and "undifferentiated
 * dark fields", which is what a page looks like when sections have no drawn presence of their own.
 *
 * Four axes, each a closed set, each defaulting to the value that renders exactly as today — so a
 * document that declares no marks is byte-identical to one written before this layer existed. The
 * vocabulary is deliberately unitless and token-resolved: the moment a mark takes a colour or a
 * length it becomes CSS authoring with extra steps, and the V7 guarantee is gone.
 */
import type { StyleAxes } from "./contracts.js";

/** How the box's own boundary is drawn. */
export type V7EdgeMark = "none" | "hairline" | "ruled" | "heavy" | "bracket";
/** The box's backdrop relative to the page shell it sits on. */
export type V7SurfaceMark = "none" | "raised" | "sunken" | "inverted" | "veiled";
/** How this section meets the one after it. */
export type V7SeamMark = "none" | "rule" | "void" | "lap";
/** The box's weight relative to its siblings. */
export type V7EmphasisMark = "none" | "quiet" | "strong";
/** A named scroll preset — the fifth axis, and the only one that is not real at rest. It expands into
 *  ordinary choreography steps (see choreography.ts), so there is one runtime and one rest pose. */
export type V7ScrollMark = "none" | "reveal" | "parallax";

export const V7_EDGE_MARKS: readonly V7EdgeMark[] = ["none", "hairline", "ruled", "heavy", "bracket"];
export const V7_SURFACE_MARKS: readonly V7SurfaceMark[] = ["none", "raised", "sunken", "inverted", "veiled"];
export const V7_SEAM_MARKS: readonly V7SeamMark[] = ["none", "rule", "void", "lap"];
export const V7_EMPHASIS_MARKS: readonly V7EmphasisMark[] = ["none", "quiet", "strong"];
export const V7_SCROLL_MARKS: readonly V7ScrollMark[] = ["none", "reveal", "parallax"];

export interface V7NodeMarks {
  edge?: V7EdgeMark;
  surface?: V7SurfaceMark;
  seam?: V7SeamMark;
  emphasis?: V7EmphasisMark;
  scroll?: V7ScrollMark;
}

export type V7MarkAxis = keyof V7NodeMarks;
export const V7_MARK_AXES: readonly V7MarkAxis[] = ["edge", "surface", "seam", "emphasis", "scroll"];

export const V7_MARK_VOCABULARY: Readonly<Record<V7MarkAxis, readonly string[]>> = {
  edge: V7_EDGE_MARKS,
  surface: V7_SURFACE_MARKS,
  seam: V7_SEAM_MARKS,
  emphasis: V7_EMPHASIS_MARKS,
  scroll: V7_SCROLL_MARKS,
};

/**
 * Which axes each component can express, declared per component rather than inferred.
 *
 * A box that owns a rectangle on the page can carry all four. An inline or text-run primitive owns
 * no rectangle to bound or lift, so it carries emphasis only — the one axis that is about ink rather
 * than geometry. `seam` additionally requires being a spine section, which the compiler enforces
 * separately: a slot child has no neighbour of its own to meet.
 */
const INK_ONLY: readonly V7MarkAxis[] = ["emphasis"];
const ALL_AXES: readonly V7MarkAxis[] = V7_MARK_AXES;

export const COMPONENT_MARK_SUPPORT: Readonly<Record<string, readonly V7MarkAxis[]>> = {
  Heading: INK_ONLY,
  Text: INK_ONLY,
  Button: INK_ONLY,
  Link: INK_ONLY,
  Stack: ALL_AXES,
  Grid: ALL_AXES,
  Field: ALL_AXES,
  Image: ALL_AXES,
  MediaSection: ALL_AXES,
  Gallery: ALL_AXES,
  DataLedger: ALL_AXES,
  StatBand: ALL_AXES,
  DataFigure: ALL_AXES,
  // Omitted when the component shipped; it fell through to the INK_ONLY default and the
  // mercury-atelier author, unable to bound its own route map, confined every mark to the CTA.
  // A Diagram is a full-width section exactly like a DataLedger — the disclosure is
  // r11-preregistration amendment 4, and the capability-parity ratchet now makes this class of
  // omission a test failure instead of a board finding.
  Diagram: ALL_AXES,
  // An inline glyph owns no rectangle to bound or lift; emphasis is its only honest axis.
  Icon: INK_ONLY,
  SceneField: ALL_AXES,
  FlowField: ALL_AXES,
  SignalFrame: ALL_AXES,
  DioramaStage: ALL_AXES,
  InstrumentPanel: ALL_AXES,
  // A plate is a box like any other: it can be edged, raised, seamed and revealed. Emphasis is
  // excluded because emphasis is an INK axis and a plate carries no text to weight.
  Plate: ["edge", "surface", "seam", "scroll"],
  Ticker: ALL_AXES,
  TelemetryRail: ALL_AXES,
  Navbar: ALL_AXES,
  Hero: ALL_AXES,
  FeatureGrid: ALL_AXES,
  EditorialMasthead: ALL_AXES,
  StoryIndex: ALL_AXES,
  ArticleBody: ALL_AXES,
  CTA: ALL_AXES,
  Footer: ALL_AXES,
};

export function supportedMarkAxes(component: string): readonly V7MarkAxis[] {
  return COMPONENT_MARK_SUPPORT[component] ?? INK_ONLY;
}

/** Axes that only a spine section can carry: a seam is a joint between two page-level sections. */
export const SPINE_ONLY_MARK_AXES: readonly V7MarkAxis[] = ["seam"];

/**
 * The register's mark budget, derived from the axes it already committed to.
 *
 * Ornament is the honest source for how much drawn presence an identity tolerates: a register whose
 * ornament is "none" earns rules and hairlines but never brackets, and one that is "expressive" may
 * use the whole set. Emphasis stays open everywhere — weight is a hierarchy decision, not decoration.
 * A register seed may narrow or widen this explicitly; nothing may exceed the vocabulary.
 */
export function deriveAllowedMarks(axes: StyleAxes): Readonly<Record<V7MarkAxis, readonly string[]>> {
  const edge: readonly V7EdgeMark[] = axes.ornament === "none"
    ? ["none", "hairline", "ruled"]
    : axes.ornament === "restrained"
      ? ["none", "hairline", "ruled", "heavy"]
      : V7_EDGE_MARKS;
  // A "veiled" surface is a translucent film over the shell; it only reads on identities that already
  // stage material behind their sections, which is what expressive ornament means here.
  const surface: readonly V7SurfaceMark[] = axes.ornament === "expressive"
    ? V7_SURFACE_MARKS
    : ["none", "raised", "sunken", "inverted"];
  // A dense register's rhythm comes from packing; opening voids inside it contradicts the density it
  // committed to, so the widening seam is reserved for airier identities.
  const seam: readonly V7SeamMark[] = axes.density === "dense"
    ? ["none", "rule", "lap"]
    : V7_SEAM_MARKS;
  // Scroll presets are motion, so the motion axis owns them — a still identity gets none, exactly as
  // the choreography budget it expands into would allow.
  const scroll: readonly V7ScrollMark[] = axes.motion === "still" ? ["none"] : V7_SCROLL_MARKS;
  return { edge, surface, seam, emphasis: V7_EMPHASIS_MARKS, scroll };
}
