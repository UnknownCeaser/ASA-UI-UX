import type { PageKind, ValidationResult } from "./contracts.js";
export declare const SECTION_ROLES: readonly ["navigation", "hero", "features", "conversion", "footer", "content", "data", "form", "detail"];
export type SectionRole = (typeof SECTION_ROLES)[number];
/**
 * The kinds of concrete artifact a brief can promise, each one something a governed component can
 * honestly render. Closed, so an unknown kind is a schema error rather than a silently ignored
 * section. See `briefDeliverables` below for what earns membership.
 */
export declare const DELIVERABLE_KINDS: readonly ["tabular", "metrics", "chart", "live-status", "imagery", "spatial"];
export type DeliverableKind = (typeof DELIVERABLE_KINDS)[number];
export interface IntentSection {
    id: string;
    role: SectionRole;
    purpose: string;
    required: boolean;
    /**
     * Present only on a section that exists because the brief promised a concrete artifact. Carrying
     * the kind rather than re-deriving it from `purpose` keeps the demand explicit for every consumer
     * — the seed picks a component from it, and the release audit checks it was actually built.
     *
     * Optional, so every plan written before this existed still validates.
     */
    deliverable?: {
        kind: DeliverableKind;
        phrase: string;
    };
}
export interface IntentPlan {
    version: 1;
    pageKind: PageKind;
    product: string;
    audience: string;
    primaryGoal: string;
    primaryAction: {
        label: string;
        href: string;
    };
    sections: IntentSection[];
    facts: string[];
    constraints: string[];
}
export declare const IntentPlanSchema: import("@sinclair/typebox").TObject<{
    version: import("@sinclair/typebox").TLiteral<1>;
    pageKind: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"marketing">, import("@sinclair/typebox").TLiteral<"editorial">, import("@sinclair/typebox").TLiteral<"product">, import("@sinclair/typebox").TLiteral<"dashboard">, import("@sinclair/typebox").TLiteral<"onboarding">, import("@sinclair/typebox").TLiteral<"auth">, import("@sinclair/typebox").TLiteral<"settings">]>;
    product: import("@sinclair/typebox").TString;
    audience: import("@sinclair/typebox").TString;
    primaryGoal: import("@sinclair/typebox").TString;
    primaryAction: import("@sinclair/typebox").TObject<{
        label: import("@sinclair/typebox").TString;
        href: import("@sinclair/typebox").TString;
    }>;
    sections: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TObject<{
        id: import("@sinclair/typebox").TString;
        role: import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TLiteral<"data" | "hero" | "content" | "features" | "footer" | "form" | "navigation" | "conversion" | "detail">[]>;
        purpose: import("@sinclair/typebox").TString;
        required: import("@sinclair/typebox").TBoolean;
        deliverable: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            kind: import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TLiteral<"metrics" | "chart" | "spatial" | "tabular" | "live-status" | "imagery">[]>;
            phrase: import("@sinclair/typebox").TString;
        }>>;
    }>>;
    facts: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
    constraints: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
}>;
export declare function validateIntentPlan(input: unknown): ValidationResult<IntentPlan>;
/**
 * Returns a phrase that reads correctly after a preposition ("a study OF x", "a composition FOR x").
 * An action phrase cannot occupy that slot, so the caller's subject is used instead. Both reviewers
 * in the copy round flagged the ungrammatical form, and it is visible in shipped captures.
 */
export declare function prepositionalSubject(goal: string, fallbackSubject: string): string;
/**
 * What the brief promises the page will SHOW, as opposed to what it says.
 *
 * Round 10's dominant defect was pages that name a deliverable instead of building it — "no floor
 * map, no route map, no live-status display despite those being the explicit deliverables". Part of
 * the cause is upstream of any authoring decision: `SECTION_SETS` is a constant per page kind, so a
 * marketing brief demanding a live lending table got navigation/hero/features/conversion/footer and
 * the promise had nowhere to land. Its content survived only as `facts` — prose in, prose out.
 *
 * Deliberately narrow. A phrase earns a section only when a governed component could honestly render
 * it: bare `reports`, `stories`, `essays` and `findings` are excluded on purpose, because they are
 * prose deliverables and a DataLedger would misrepresent them. Recall is meant to be improved by
 * measurement, not by widening this list on intuition — `brief-deliverables.test.ts` pins the corpus
 * behaviour, including the two prompts the browser snapshots are built from.
 */
export interface BriefDeliverable {
    id: string;
    /** The brief's own words, so downstream surfaces can quote the promise rather than paraphrase it. */
    phrase: string;
    kind: DeliverableKind;
}
/**
 * The deliverables slate's master switch — r13's precondition, per the r9 doctrine that a knowledge
 * channel has to be removable to be measurable. `ASA_V7_DELIVERABLES=off` restores the pre-slate
 * engine as an experimental control arm; anything else (including unset) is the shipped engine.
 *
 * One gate, here at the classifier, silences the whole treatment chain by construction: no
 * deliverable sections from `sectionsFor`, so no seed splice (`withDeliverableSections` reads the
 * plan), no deliverable findings from `auditBriefDeliverables` (same), nothing for the replay
 * rejection channel to teach. The two channels the plan does not carry — blueprint→retrieval
 * visibility and the seed-honesty prompt rule — check this switch at their own sites in
 * `authoring-session.ts`. Deliberately NOT switched, because they are shared instrument rather than
 * treatment: the `Diagram` catalog entry, artifact-obligation capability and payload floors, the
 * provenance audit, the 28-call budget, and every renderer/capture/compile gate.
 *
 * `typeof process` guard: this module is part of the browser runtime bundle, where `process` may not
 * exist — the switch is a harness affordance and the browser always gets the shipped engine.
 */
export declare function deliverablesSlateEnabled(): boolean;
export declare function briefDeliverables(prompt: string): readonly BriefDeliverable[];
/** Deterministic, zero-cost plan used as a fallback and as the seed for a later model-authored plan. */
export declare function createFallbackIntentPlan(prompt: string): IntentPlan;
//# sourceMappingURL=intent.d.ts.map