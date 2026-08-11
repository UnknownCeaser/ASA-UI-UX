/**
 * Versioned ASA v7 release policy for rendered distinctiveness.
 *
 * Calibration may describe observed distributions and flag a policy for human review, but it must
 * never mutate these values. A threshold change is a source-controlled policy change with its own
 * review, evidence, and version increment.
 */
export declare const V7_RENDERED_ARTISTRY_POLICY: Readonly<{
    readonly version: 1;
    readonly verifierMinimum: 80;
    readonly signatureLegibilityMinimum: 75;
    readonly genericityMaximum: 25;
    readonly minimumPairwiseDistance: 0.2;
    readonly requiredCrossArchetypeComparisons: 2;
}>;
export type V7RenderedArtistryPolicy = typeof V7_RENDERED_ARTISTRY_POLICY;
//# sourceMappingURL=artistry-policy.d.ts.map