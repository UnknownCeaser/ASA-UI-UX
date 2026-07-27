/**
 * Versioned ASA v7 release policy for rendered distinctiveness.
 *
 * Calibration may describe observed distributions and flag a policy for human review, but it must
 * never mutate these values. A threshold change is a source-controlled policy change with its own
 * review, evidence, and version increment.
 */
export const V7_RENDERED_ARTISTRY_POLICY = Object.freeze({
  version: 1,
  verifierMinimum: 80,
  signatureLegibilityMinimum: 75,
  genericityMaximum: 25,
  minimumPairwiseDistance: 0.20,
  requiredCrossArchetypeComparisons: 2,
} as const);

export type V7RenderedArtistryPolicy = typeof V7_RENDERED_ARTISTRY_POLICY;
