/**
 * Identity authoring — the model wears the archetype loosely.
 *
 * The archetype system used to be a cage: the same archetype always resolved to the same palette,
 * faces, and techniques, so every take on a direction looked alike. This pass puts the MODEL in the
 * creative-director seat: given the archetype (the house style) and the user's prompt (the client),
 * it authors a distinct take — a riffed on-mood palette, a display face from the stance's own vocab,
 * fresh technique moves, a signature moment, a voice — all inside the Identity schema, validated and
 * clamped here, and only THEN locked by resolveDesignSystem. Determinism starts at commitment
 * (the vibe's persisted DesignSystem), not at conception.
 *
 * Fail-open by design: any error, refusal, missing key, or invalid output returns null and the
 * pipeline proceeds with the canonical archetype exactly as before. Kill switch:
 * ASA_IDENTITY_AUTHOR=off.
 */
import { completeSimple } from "@earendil-works/pi-ai/compat";
import { type Static } from "@sinclair/typebox";
import type { Archetype, Identity } from "../archetypes/types.js";
import type { DesignVoice } from "../design-system/types.js";
import type { JobCostMeter } from "./cost-meter.js";
declare const takeSchema: import("@sinclair/typebox").TObject<{
    name: import("@sinclair/typebox").TString;
    concept: import("@sinclair/typebox").TString;
    palette: import("@sinclair/typebox").TObject<{
        bg: import("@sinclair/typebox").TString;
        fg: import("@sinclair/typebox").TString;
        accent: import("@sinclair/typebox").TString;
        muted: import("@sinclair/typebox").TString;
        surface: import("@sinclair/typebox").TString;
    }>;
    displayFace: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    techniques: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
    voiceTone: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    voiceVocabulary: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>>;
    voiceAvoid: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>>;
    antiPatterns: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>>;
    layout: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        variant: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    }>>;
}>;
/** A validated, clamped creative take. Every field optional — whatever failed validation is dropped
 *  and the archetype default silently stands in for it. */
export interface AuthoredIdentity {
    name?: string;
    /** The signature moment — merged into the identity's techniques (drives the brief + composer). */
    concept?: string;
    techniques?: string[];
    palette?: {
        bg: string;
        fg: string;
        accent: string;
        muted: string;
        surface: string;
    };
    /** A display face from the stance's sibling vocab — applied as tokens.typography.displayFamily[0]. */
    displayFace?: string;
    voice?: DesignVoice;
    antiPatterns?: string[];
    /** A layout-skeleton pick — the INDEX of the chosen variant in the stance's `variants`, resolved
     *  from the authored variant id. Threaded to resolve as `layoutVariant` (like paletteVariant). */
    layoutVariant?: number;
}
/** WCAG contrast ratio between two #rrggbb colours. */
export declare function contrastRatio(a: string, b: string): number;
/** Validate + clamp a raw tool-call payload into an AuthoredIdentity. Exported for tests.
 *  Returns null when nothing usable survived. */
export declare function validateTake(raw: Static<typeof takeSchema>, identity: Identity): AuthoredIdentity | null;
/** Merge an authored take over the archetype: name + techniques (with the signature moment leading)
 *  replace the house defaults; id / description / mood / stances keep the archetype's soul (they drive
 *  palette-family, template pick, and the perturb vocab). */
export declare function mergeAuthoredIdentity(archetype: Archetype, take: AuthoredIdentity): Archetype;
export interface AuthorDeps {
    /** Injectable LLM call (tests). Defaults to pi-ai completeSimple. */
    complete?: typeof completeSimple;
    /** Per-job cost meter — the authoring call is metered under "identity-author". */
    meter?: JobCostMeter;
}
/**
 * Author a creative take on `archetype` for `prompt`. Returns a validated take, or null (canonical
 * path) on ANY failure — this must never be able to break generation.
 */
export declare function authorIdentity(archetype: Archetype, prompt: string, deps?: AuthorDeps): Promise<AuthoredIdentity | null>;
export {};
//# sourceMappingURL=identity-author.d.ts.map