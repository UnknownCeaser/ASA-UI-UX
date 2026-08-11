/**
 * Container-fit display arithmetic, shared by the stylesheet and the compiler.
 *
 * Round 7 freed the section sequence and two of four pages failed capture on the same cause: display
 * type sized against the viewport while sitting in a container far narrower than the viewport. The
 * renderer now caps display type against the container it lands in (renderer-preact.ts), which keeps
 * ink on the page — but it does so silently. The motivating page's 49-character statement renders at
 * ~36px on a phone, below the 48px its own clamp calls display type, and the author never hears that
 * the composition, not the renderer, is what gave way.
 *
 * This module makes the same arithmetic available at compile time, so infeasible display text costs a
 * warning the agent can act on — shorten the line, widen the column, or step down to a section
 * heading — instead of a silent shrink it cannot see. The constants live here, once, and the renderer
 * interpolates them into the stylesheet: the CSS and the diagnostic cannot drift apart.
 *
 * StatBand values are deliberately not covered. Their cells come out of an auto-fit grid, so a cell's
 * width is emergent rather than declared and any compile-time claim about it would be a guess; and a
 * shrunken numeral stays legible as data in a way a shrunken display statement does not stay display.
 * The capture gate remains the oracle there.
 */

export const V7_DISPLAY_FIT = {
  /**
   * Worst-case em advances, rounded up from measured ink: across all 24 archetype display faces the
   * widest lowercase advance is .600em and the widest digit .603em. Lowercase carries the larger
   * allowance because headings wrap on whole words, so a ragged line never fills its measure.
   */
  lowerAdvance: 0.75,
  digitAdvance: 0.72,
  /**
   * Advance for a single unbroken word set solid. Narrower than lowerAdvance because the ragged
   * word-wrap allowance does not apply to one word: it either fits its measure at this advance or
   * the type must shrink. Rounded up from the measured .600em widest lowercase, plus slack the sweep
   * demanded: at .62 the cap sized words to EXACTLY their measure and sub-pixel rounding fragmented
   * them anyway — an exact-fit cap is a coin flip, so the advance carries the safety margin.
   */
  wordAdvance: 0.66,
  /** How many lines a display heading may wrap to before the cap bites. */
  lineBudget: 3,
  /** The measure the stylesheet sizes against, as a percentage of the viewport width. */
  measureVw: 90,
  /** The clamp minimum of .asa-v7-heading.is-display — beneath this it is no longer display type. */
  floorPx: 48,
  /**
   * The floor for headline roles (Hero/EditorialMasthead/CTA): the clamp minimum of their narrow
   * long-copy tier (2rem). Below this even a shrunken headline stops reading as a headline.
   */
  headlineFloorPx: 32,
  /** Fields stack to a single column at or below this width, so column share stops applying. */
  stackBelowPx: 980,
} as const;

/**
 * The capture viewports the fit is judged at. Mirrors V7_VISUAL_VIEWPORTS rather than importing it —
 * visual-evidence loads playwright, which the compiler must never pull in — and a drift test pins the
 * two lists equal.
 */
export const V7_DISPLAY_FIT_VIEWPORTS = [
  { id: "narrow", width: 390 },
  { id: "medium", width: 768 },
  { id: "wide", width: 1440 },
] as const;

export type V7DisplayFitViewportId = (typeof V7_DISPLAY_FIT_VIEWPORTS)[number]["id"];

export interface V7DisplayFitVerdict {
  feasible: boolean;
  /** The viewport where the cap lands lowest — for long text this is almost always "narrow". */
  bindingViewport: V7DisplayFitViewportId;
  /** The font size the stylesheet's cap will resolve to at the binding viewport, in px. */
  bindingCapPx: number;
  /** Whether column share participates at the binding viewport (false where the field stacks). */
  columnBound: boolean;
  /** The longest text that would hold the display floor at the binding viewport. */
  maxChars: number;
  /** The smallest column share that would hold this text at the binding viewport, if any share can. */
  minShare: number;
}

/** The px font size the stylesheet cap resolves to for a given text length and column share. */
function capPx(viewportWidth: number, share: number, chars: number): number {
  const measure = (viewportWidth * V7_DISPLAY_FIT.measureVw) / 100;
  return (measure * share * V7_DISPLAY_FIT.lineBudget) / (chars * V7_DISPLAY_FIT.lowerAdvance);
}

/**
 * Judges whether display text of a given length can hold the display floor in a column occupying
 * `columnShare` of the field (1 for text outside any field). Pure arithmetic over declared values, in
 * the idiom of the Field span checks: an infeasible composition should cost a diagnostic, not a render.
 */
export function assessDisplayFit(chars: number, columnShare = 1): V7DisplayFitVerdict {
  let binding = V7_DISPLAY_FIT_VIEWPORTS[0] as (typeof V7_DISPLAY_FIT_VIEWPORTS)[number];
  let bindingCap = Number.POSITIVE_INFINITY;
  let bindingStacked = true;
  let worstStackedCap = Number.POSITIVE_INFINITY;
  for (const viewport of V7_DISPLAY_FIT_VIEWPORTS) {
    const stacked = viewport.width <= V7_DISPLAY_FIT.stackBelowPx;
    const cap = capPx(viewport.width, stacked ? 1 : columnShare, chars);
    if (stacked) worstStackedCap = Math.min(worstStackedCap, cap);
    if (cap < bindingCap) {
      binding = viewport;
      bindingCap = cap;
      bindingStacked = stacked;
    }
  }
  // Widening the column is honest advice only when the stacked viewports already hold the floor on
  // their own — share does not apply where the field stacks, so widening cannot rescue them.
  const columnBound = !bindingStacked && columnShare < 1 && worstStackedCap >= V7_DISPLAY_FIT.floorPx;
  const bindingMeasure = (binding.width * V7_DISPLAY_FIT.measureVw) / 100;
  const bindingShare = binding.width <= V7_DISPLAY_FIT.stackBelowPx ? 1 : columnShare;
  return {
    feasible: bindingCap >= V7_DISPLAY_FIT.floorPx,
    bindingViewport: binding.id,
    bindingCapPx: bindingCap,
    columnBound,
    maxChars: Math.floor(
      (bindingMeasure * bindingShare * V7_DISPLAY_FIT.lineBudget) /
        (V7_DISPLAY_FIT.floorPx * V7_DISPLAY_FIT.lowerAdvance),
    ),
    minShare:
      (chars * V7_DISPLAY_FIT.lowerAdvance * V7_DISPLAY_FIT.floorPx) /
      (bindingMeasure * V7_DISPLAY_FIT.lineBudget),
  };
}

/**
 * Longest whitespace-delimited token. Tokens split on whitespace only: "40,000" is one visual
 * token — the comma is not a break the page may take. Shared here so the renderer's word-cap CSS
 * and the compiler's word-fit diagnostic count the same token the same way.
 */
export function longestDisplayToken(value: unknown): number {
  const tokens = String(value ?? "").split(/\s+/u).map((token) => token.length);
  return Math.max(1, ...tokens);
}

export interface V7WordFitVerdict {
  feasible: boolean;
  /** The viewport where the word cap lands lowest — always "narrow" while measure scales with vw. */
  bindingViewport: V7DisplayFitViewportId;
  /** The px font size at which the longest word exactly fills its measure at the binding viewport. */
  wordCapPx: number;
  /** The longest word that would hold the role's floor at the binding viewport. */
  maxWordChars: number;
}

/**
 * Judges whether the longest unbroken word of a display line can hold a role's floor. This is the
 * constraint wrapping cannot help with: a word either fits its measure at the word advance or the
 * type must shrink beneath the floor (the stylesheet's word cap makes the shrink; this makes it
 * audible). Hero/EditorialMasthead/CTA headlines judge against `headlineFloorPx`; Heading display
 * type against `floorPx`.
 */
export function assessDisplayWordFit(
  longestWordChars: number,
  columnShare = 1,
  floorPx: number = V7_DISPLAY_FIT.floorPx,
): V7WordFitVerdict {
  let binding = V7_DISPLAY_FIT_VIEWPORTS[0] as (typeof V7_DISPLAY_FIT_VIEWPORTS)[number];
  let bindingCap = Number.POSITIVE_INFINITY;
  for (const viewport of V7_DISPLAY_FIT_VIEWPORTS) {
    const stacked = viewport.width <= V7_DISPLAY_FIT.stackBelowPx;
    const measure = (viewport.width * V7_DISPLAY_FIT.measureVw) / 100;
    const cap = (measure * (stacked ? 1 : columnShare)) / (longestWordChars * V7_DISPLAY_FIT.wordAdvance);
    if (cap < bindingCap) {
      binding = viewport;
      bindingCap = cap;
    }
  }
  const bindingMeasure = (binding.width * V7_DISPLAY_FIT.measureVw) / 100;
  const bindingShare = binding.width <= V7_DISPLAY_FIT.stackBelowPx ? 1 : columnShare;
  return {
    feasible: bindingCap >= floorPx,
    bindingViewport: binding.id,
    wordCapPx: bindingCap,
    maxWordChars: Math.floor((bindingMeasure * bindingShare) / (floorPx * V7_DISPLAY_FIT.wordAdvance)),
  };
}
