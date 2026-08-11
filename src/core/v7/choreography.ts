/**
 * Choreography — layer 4: motion as an ANNOTATION over geometry that already stands still.
 *
 * Every other layer is real at rest, and this one has to earn its place against that standard. Two
 * rules make it safe. First, motion is a pure function of scroll progress: no timers, no easing state,
 * no animation that can be mid-flight when a screenshot is taken — a captured page at progress p is
 * the same page every time, which is the only reason review evidence stays meaningful. Second, the
 * property whitelist is compositor-only (transform and opacity), so a timeline cannot reach layout and
 * cannot invalidate the geometry the other four layers guarantee.
 *
 * The rest pose is the END of every timeline, not the start. A reveal that rested at opacity 0 would
 * make reduced-motion users, print, and every capture see a blank section — the failure mode that
 * makes scroll animation an accessibility problem rather than a flourish. So reduced motion, capture
 * fallback, and no-JS all resolve to `to`, and the animation only ever plays a page toward what it
 * already says.
 *
 * Two tiers share this one runtime. `scroll` marks are named presets an author reaches for by
 * intent ("reveal this"), expanded here into ordinary steps. The timeline IR is for the register or
 * author who wants the composition stated exactly. Neither can express anything the other cannot.
 */
import type { StyleAxes } from "./contracts.js";

/** Compositor-only. Anything that could touch layout is deliberately absent and cannot be added
 *  without also extending the gate, which is the point of the whitelist being a closed union. */
export type V7ChoreoProperty = "opacity" | "translateY" | "translateX" | "scale";
export const V7_CHOREO_PROPERTIES: readonly V7ChoreoProperty[] = ["opacity", "translateY", "translateX", "scale"];

export type V7ChoreoEase = "linear" | "standard" | "emphasized";
export const V7_CHOREO_EASES: readonly V7ChoreoEase[] = ["linear", "standard", "emphasized"];

/**
 * What drives progress. A region trigger reads the scroll position of a declared stage region, which
 * is why choreography can only bind to geometry that was declared first — the layer-1-before-layer-4
 * discipline, enforced rather than recommended. A self trigger reads the target's own entry, for the
 * common case that needs no staged volume.
 */
export type V7ChoreoTrigger = { region: string } | { self: "enter" };

/**
 * Which axis progress runs along.
 *
 * `enter` is an arrival: 0 before the box has entered, 1 once it has risen into place, and it stays
 * at 1 for the rest of the scroll. That saturation is why it can express a reveal and cannot express
 * a parallax — once the element has arrived there is no axis left to drift along.
 *
 * `traverse` is the element's whole passage, 0 at the moment it enters the viewport and 1 as it
 * leaves, which is what `view()` timelines mean and what differential motion needs. Its rest pose is
 * the MIDDLE of the timeline, not the end: a layer at rest sits where it sits when centred, so
 * reduced motion, print, no-JS and a static capture all resolve to zero offset — the page as it was
 * laid out. The invariant "the rest pose is what the page already says" is unchanged; only the point
 * on the timeline that expresses it moves.
 */
export type V7ChoreoTimeline = "enter" | "traverse";
export const V7_CHOREO_TIMELINES: readonly V7ChoreoTimeline[] = ["enter", "traverse"];

/** Where on its own timeline a step is at rest. */
export function restProgressOf(timeline: V7ChoreoTimeline | undefined): number {
  return timeline === "traverse" ? 0.5 : 1;
}

export interface V7ChoreoStep {
  id: string;
  /** The node that moves. Resolved like an anchor: a dead id is a compile refusal. */
  target: string;
  trigger: V7ChoreoTrigger;
  property: V7ChoreoProperty;
  /** Unitless start and rest values; the engine resolves them against the identity's own tokens. */
  from: number;
  to: number;
  ease?: V7ChoreoEase;
  /** Defaults to `enter`, so every timeline written before this axis existed behaves identically. */
  timeline?: V7ChoreoTimeline;
}

export interface V7Choreography {
  steps: readonly V7ChoreoStep[];
}

/** Bounded like every document list. Eight is already more motion than any board has rewarded. */
export const V7_CHOREO_MAX_STEPS = 8;

/** Per-property bounds. A translate is a fraction of the viewport, a scale a ratio, opacity itself.
 *  These exist so a step cannot throw a section off-screen or shrink it to nothing under the guise of
 *  a unitless number — the same reason placement takes no lengths. */
export const V7_CHOREO_RANGE: Readonly<Record<V7ChoreoProperty, { min: number; max: number }>> = {
  opacity: { min: 0, max: 1 },
  translateY: { min: -0.25, max: 0.25 },
  translateX: { min: -0.25, max: 0.25 },
  scale: { min: 0.85, max: 1.15 },
};

export interface V7ChoreographyBudget {
  maxSteps: number;
  properties: readonly V7ChoreoProperty[];
}

/**
 * The register's motion budget, derived from the motion axis it already declared.
 *
 * A register that calls itself still gets no timeline at all — not a quieter one. That is the honest
 * reading of the axis, and it means a page cannot acquire motion by declaring choreography that its
 * identity contradicts. Subtle admits the two properties that read as emphasis rather than movement;
 * expressive admits the whole whitelist.
 */
export function deriveChoreographyBudget(axes: StyleAxes): V7ChoreographyBudget {
  if (axes.motion === "still") return { maxSteps: 0, properties: [] };
  if (axes.motion === "subtle") return { maxSteps: 4, properties: ["opacity", "translateY"] };
  return { maxSteps: V7_CHOREO_MAX_STEPS, properties: V7_CHOREO_PROPERTIES };
}

/** Named presets, expanded into ordinary steps so there is exactly one runtime to reason about. */
export type V7ScrollPreset = "none" | "reveal" | "parallax";
export const V7_SCROLL_PRESETS: readonly V7ScrollPreset[] = ["none", "reveal", "parallax"];

/**
 * Where a node sits in its staged volume — the depth information parallax is a function of.
 * Supplied by the compiler from `resolveV7Stage`; absent when the node is in no staged region.
 */
export interface V7ChoreoPlacement {
  /** 1-based, front to back, in the region's declared order. */
  plane: number;
  planes: number;
  depth: "flat" | "layered" | "deep";
}

/** Peak drift, as a fraction of the viewport's smaller axis, for the DEEPEST plane of a region. */
const PARALLAX_AMPLITUDE: Readonly<Record<"flat" | "layered" | "deep", number>> = { flat: 0, layered: 0.05, deep: 0.10 };

/**
 * How far a plane drifts: nothing at the front, most at the back.
 *
 * Motion parallax is a depth cue precisely because the rate ratio between layers IS the depth
 * information — near things sweep past faster than far ones. So the amplitude is derived from the
 * plane's position in its region rather than being a constant: the front plane is the reference and
 * does not move at all, and each plane behind it lags proportionally more. A region with one plane
 * has no depth to express and gets no motion, which is the honest answer rather than a token wobble.
 */
export function parallaxAmplitude(placement: V7ChoreoPlacement): number {
  if (placement.planes < 2 || placement.plane < 1) return 0;
  const ratio = (placement.plane - 1) / (placement.planes - 1);
  return Number((PARALLAX_AMPLITUDE[placement.depth] * ratio).toFixed(4));
}

/**
 * Expand a `scroll` mark into steps for one node.
 *
 * `reveal` rises into its rest pose as the section enters. `parallax` is the one preset that is not a
 * property of a single box: it is differential motion between planes of one staged volume, so it is a
 * function of the node's declared depth and it runs along the whole traversal rather than resting the
 * moment the box arrives. A parallax that finishes on entry is an entrance animation wearing the
 * name — which is exactly what this preset used to be, and why registers called "parallax" rendered
 * none. Sign follows the physics: before centre the layer lags below, after centre it lags above, and
 * at centre it sits exactly where the static layout put it.
 *
 * Pinning is deliberately NOT a preset: stage `hold` already owns it, and two owners for one effect is
 * the problem placement and marks were each designed to avoid.
 */
export function expandScrollPreset(
  nodeId: string,
  preset: V7ScrollPreset,
  placement?: V7ChoreoPlacement,
): readonly V7ChoreoStep[] {
  if (preset === "none") return [];
  if (preset === "reveal") {
    return [
      { id: `${nodeId}__reveal_opacity`, target: nodeId, trigger: { self: "enter" }, property: "opacity", from: 0.35, to: 1, ease: "standard" },
      { id: `${nodeId}__reveal_rise`, target: nodeId, trigger: { self: "enter" }, property: "translateY", from: 0.04, to: 0, ease: "standard" },
    ];
  }
  // No staged depth, or the front plane of one: nothing to be parallax against. The compiler refuses
  // the former; the latter is legitimately the reference plane and simply does not move.
  if (!placement) return [];
  const amplitude = parallaxAmplitude(placement);
  if (amplitude === 0) return [];
  return [
    {
      id: `${nodeId}__parallax_drift`,
      target: nodeId,
      trigger: { self: "enter" },
      property: "translateY",
      from: -amplitude,
      to: amplitude,
      ease: "linear",
      timeline: "traverse",
    },
  ];
}

/** The eased progress a step is at. Pure, shared by the runtime and the capture sampler so a sampled
 *  frame and a scrolled frame can never disagree. */
export function easeProgress(progress: number, ease: V7ChoreoEase = "standard"): number {
  const clamped = Math.min(1, Math.max(0, progress));
  if (ease === "linear") return clamped;
  if (ease === "standard") return clamped * clamped * (3 - 2 * clamped);
  // Emphasized: slower out of the gate, decisive at the end — the identity's emphasized ease in
  // closed form, so no cubic-bezier solver is needed at scrub time.
  return clamped < 0.5 ? 4 * clamped ** 3 : 1 - ((-2 * clamped + 2) ** 3) / 2;
}

/** The value a step holds at a given progress. */
export function stepValueAt(step: V7ChoreoStep, progress: number): number {
  const eased = easeProgress(progress, step.ease);
  return step.from + (step.to - step.from) * eased;
}

/**
 * Compose one node's steps into the two compositor properties a browser can animate cheaply.
 * Shared by the runtime scrubber and the SSR rest pose, so "what this page looks like at rest" has a
 * single definition.
 */
export function composeNodeStyle(
  steps: readonly V7ChoreoStep[],
  progress: number | "rest",
): { transform: string; opacity: string } {
  let opacity = 1;
  let translateY = 0;
  let translateX = 0;
  let scale = 1;
  for (const step of steps) {
    // "rest" is per-step, because two steps on one node may run along different timelines and their
    // rest points differ. Asking for progress 1 across the board would freeze a traversal at its exit
    // pose — a layer parked off its own layout position on every static render.
    const value = stepValueAt(step, progress === "rest" ? restProgressOf(step.timeline) : progress);
    if (step.property === "opacity") opacity = value;
    else if (step.property === "translateY") translateY = value;
    else if (step.property === "translateX") translateX = value;
    else scale = value;
  }
  const parts: string[] = [];
  // Translations are fractions of the viewport's smaller axis, which keeps a drift proportionate on a
  // phone and a 27-inch display without the document ever naming a length.
  if (translateX !== 0) parts.push(`translateX(${(translateX * 100).toFixed(2)}svmin)`);
  if (translateY !== 0) parts.push(`translateY(${(translateY * 100).toFixed(2)}svmin)`);
  if (scale !== 1) parts.push(`scale(${scale.toFixed(4)})`);
  return { transform: parts.length > 0 ? parts.join(" ") : "none", opacity: opacity.toFixed(4) };
}
