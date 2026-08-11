import type { TSchema } from "@sinclair/typebox";
import type { LayoutStructure } from "../design-system/types.js";
import type { V7MarkAxis, V7NodeMarks } from "./marks.js";
import type { V7StageBudget, V7StageGeometry } from "./stage.js";
import type { V7Choreography, V7ChoreographyBudget } from "./choreography.js";
import type { V7NodeComposition } from "./composition.js";
export declare const PAGE_DOCUMENT_SCHEMA_VERSION: 3;
export declare const COMPONENT_DEFINITION_VERSION: 1;
export declare const ARCHETYPE_PROFILE_VERSION: 2;
export declare const COMPILER_VERSION: 1;
export declare const RENDERER_PREACT_VERSION: 1;
export declare const V7_ARTIFACT_VERSION: 4;
export type PageKind = "marketing" | "editorial" | "product" | "dashboard" | "onboarding" | "auth" | "settings";
export interface PageIdentityRef {
    archetypeId: string;
    designSystemId: string;
    version: 1;
}
export type PageProps = Record<string, unknown>;
export type AssetFit = "cover" | "contain";
export type AssetScrim = "none" | "light" | "medium" | "strong";
export type AssetBlendMode = "normal" | "multiply" | "screen" | "overlay" | "soft-light";
export type AssetMask = {
    kind: "inset";
    top: number;
    right: number;
    bottom: number;
    left: number;
} | {
    kind: "ellipse";
    cx: number;
    cy: number;
    rx: number;
    ry: number;
} | {
    kind: "polygon";
    points: Array<{
        x: number;
        y: number;
    }>;
};
export interface AssetPresentation {
    fit?: AssetFit;
    focalPoint?: {
        x: number;
        y: number;
    };
    loading?: "eager" | "lazy";
    scrim?: AssetScrim;
    blendMode?: AssetBlendMode;
}
export interface AssetBinding {
    assetId: string;
    /** Immutable editable-source revision. Absent means the explicit legacy projection. */
    revision?: number;
    alt?: string;
    presentation?: AssetPresentation;
}
export interface PageNodeBindings {
    assets?: Record<string, AssetBinding>;
}
/**
 * Where a top-level section sits in the page's own rhythm. Order is already expressible with
 * `moveNode` and proportion with `Field`; this is the third and last piece of the spine vocabulary.
 *
 * Deliberately closed and unitless: the engine resolves each value against the identity's grid and
 * spacing tokens, and a register may reinterpret it. The moment this takes a length or a percentage
 * it becomes CSS authoring with extra steps and the V7 guarantee is gone.
 */
export type V7Placement = "flow" | "full-bleed" | "inset" | "offset-start" | "offset-end";
export declare const V7_PLACEMENTS: readonly V7Placement[];
/**
 * The reading measure `inset` resolves to. Shared by the renderer's CSS and the compiler's legibility
 * rule so the two can never drift: the compiler refuses `inset` on display-bearing sections precisely
 * because this measure is narrower than display copy needs.
 */
export declare const V7_INSET_MEASURE_CH = 68;
export interface PageNode {
    id: string;
    component: string;
    componentVersion: number;
    variant?: string;
    props: PageProps;
    bindings?: PageNodeBindings;
    /** Spine placement. Valid only on top-level nodes — a slot child is placed by its parent. */
    placement?: V7Placement;
    /** How the box presents itself at rest — see marks.ts. Absent means today's rendering exactly. */
    marks?: V7NodeMarks;
    /** Optional governed layout/layer capability. It augments this node; it never creates a second tree. */
    composition?: V7NodeComposition;
    /**
     * A name this section can be linked to by, declared by the author and normalized by the engine.
     * Authors reach for the topic (`#routes`), never the addressing handle (`#features_main`), and
     * guessing which section they meant was measured wrong 2 times in 5 — so they declare it instead.
     * See anchors.ts.
     */
    anchor?: string;
    slots?: Record<string, PageNode[]>;
}
/**
 * The two ways a fragment ASA did not author reaches a governed page — Rung 4 of
 * docs/ASA_V8_LADDER.md.
 *
 * `capabilityId` cites something already promoted into the catalog: pre-approval, and the only form
 * that existed before. It means nothing genuinely new can be authored, only re-used, which is what
 * made the escape hatch a ladder with a single rung nobody could reach from below.
 *
 * `authored` is the swizzle: the author writes the fragment and owns it. Verification moves AFTER
 * the fact rather than before — the same fail-closed sanitizer runs, a fallback node is still
 * mandatory, and every downstream gate reads the result exactly as it reads anything else, because
 * checkability is a property of the artifact and never of who approved it. What changes is that a
 * refusal now tells the AUTHOR what is wrong with their markup instead of telling them their
 * capability was not on a list.
 */
export interface ArtistryEscapeHatchRef {
    capabilityId?: string;
    capabilityVersion?: number;
    /** Markup and styles the author wrote. Mutually exclusive with `capabilityId`. */
    authored?: {
        html: string;
        css: string;
    };
    targetNodeId: string;
    fallbackNodeId: string;
    justification: string;
}
/** A page-level creative commitment. It carries intent and evidence, never implementation code. */
export interface ArtistryIntent {
    thesis: string;
    tensionPair: [string, string];
    signatureMoveId: string;
    evidenceNodeIds: string[];
    escapeHatch?: ArtistryEscapeHatchRef;
}
export type StyleDensity = "airy" | "balanced" | "dense";
export type StyleOrnament = "none" | "restrained" | "expressive" | "maximal";
export type StyleMotion = "still" | "subtle" | "expressive";
export type StyleMediaMode = "typographic" | "geometric" | "photographic" | "illustrative" | "data";
export type StyleTypographyContrast = "restrained" | "contrasted" | "extreme";
export type StyleAsymmetry = "none" | "controlled" | "pronounced";
export interface StyleAxes {
    density: StyleDensity;
    ornament: StyleOrnament;
    motion: StyleMotion;
    mediaMode: StyleMediaMode;
    typographyContrast: StyleTypographyContrast;
    asymmetry: StyleAsymmetry;
}
export type StyleAxisPreferences = Partial<StyleAxes>;
/** The durable, fully-resolved choice that places a page inside an archetype family. */
export interface PageStyleCommitment {
    registerId: string;
    registerVersion: 1;
    selectionSource: "auto" | "bias" | "refinement" | "migration";
    axes: StyleAxes;
}
/**
 * One fact the page owes its visitors, written down where a machine can hold the page to it.
 *
 * Round 10's boards failed pages for content the briefs promised and the pages never delivered —
 * no dates, no artist names, no win record — and nothing upstream of the blinded reviewers could
 * have caught it, because nothing in the document represented what the page owed. This is the
 * anchor-resolution doctrine applied to content: WHAT a page owes stays a judgment (the author
 * declares it, or declines it with a reason a reviewer can weigh), but once declared, payment is
 * decidable — every `mustInclude` literal must appear in the covering node's copy.
 */
export interface ContentObligation {
    id: string;
    /** The fact in prose, e.g. "Two weeks pass between an order and the lamp shipping". */
    fact: string;
    /** Literal strings whose presence in the covering node makes payment checkable. */
    mustInclude: readonly string[];
    coverage: {
        nodeId: string;
    } | {
        declined: string;
    };
    /**
     * What kind of debt this is, and therefore what counts as paying it.
     *
     * `statement` (the default, and the behaviour of every obligation written before this existed) is
     * paid by the literals appearing in the covering node's copy. That is the right bar for a fact —
     * "two weeks from order to bench" is genuinely paid by saying so.
     *
     * `artifact` is for a debt the page owes as a THING: a floor map, a timetable, lending figures.
     * Round 10 showed literals cannot carry that bar, because naming the deliverable pays them — a
     * heading reading "Floor map" satisfies `mustInclude: ["floor map"]` with no floor map on the page.
     * An artifact obligation additionally requires that the covering node is a component that renders
     * evidence, and that it carries enough of a payload to be the thing rather than a label for it.
     */
    kind?: "statement" | "artifact";
    /**
     * Where an artifact's substance comes from — and therefore what a reader may believe about it.
     *
     * r11 exposed the gap: the payload floor demands three real-looking rows while the standing rule
     * says "do not invent product facts", and briefs almost never supply the data they promise. The
     * authors resolved that contradiction the only way left open — by inventing. A blinded reviewer
     * then praised "a real route map with fares" whose every fare was fiction, and nothing in the
     * document could have told them.
     *
     * `brief` claims every specific in the covering node traces to the brief, and the provenance
     * audit holds it to that. `illustrative` is the design-comp tradition made machine-readable —
     * FPO data, declared: the node is stamped `data-asa-provenance` in the DOM and listed in the
     * compiled page's manifest, so tooling, reviewers, and any real client can tell scaffold from
     * fact. Neither is enforced retroactively: documents authored before this existed compile
     * unchanged, with a warning asking for the declaration.
     */
    provenance?: "brief" | "illustrative";
}
export interface PageDocument {
    schemaVersion: 3;
    id: string;
    kind: PageKind;
    identity: PageIdentityRef;
    route: string;
    title?: string;
    /** Bounded BCP-47 locale metadata; content remains authored as plain strings. */
    locale?: string;
    direction?: "ltr" | "rtl";
    style: PageStyleCommitment;
    artistry: ArtistryIntent;
    /** Absent on seeds and legacy documents: no obligations means no coverage checks. */
    content?: {
        obligations: readonly ContentObligation[];
    };
    /** Staged volumes over the spine — see stage.ts. Absent means a flat stack, as before. */
    stage?: V7StageGeometry;
    /** Scroll-scrubbed annotation over the geometry — see choreography.ts. Rest pose is the end state. */
    choreography?: V7Choreography;
    nodes: PageNode[];
}
export type DiagnosticSeverity = "error" | "warning";
export type DiagnosticCode = "V7_SCHEMA_INVALID" | "V7_SCHEMA_UNSUPPORTED_VERSION" | "V7_DOCUMENT_LIMIT_EXCEEDED" | "V7_DOCUMENT_UNSAFE_VALUE" | "V7_FIELD_SPANS_INVALID" | "V7_COMPOSITION_INVALID" | "V7_FIELD_SPAN_ILLEGIBLE" | "V7_FIELD_TOPOLOGY_INCOMPATIBLE" | "V7_DISPLAY_TEXT_INFEASIBLE" | "V7_DIAGRAM_LABELS_INFEASIBLE" | "V7_DRAWING_INVALID" | "V7_MARK_SURFACE_OVERRIDDEN" | "V7_PLACEMENT_INVALID" | "V7_PLACEMENT_NOT_TOP_LEVEL" | "V7_PLACEMENT_TOPOLOGY_INCOMPATIBLE" | "V7_PLACEMENT_DISPLAY_TOO_NARROW" | "V7_MARK_INVALID" | "V7_MARK_UNSUPPORTED_COMPONENT" | "V7_MARK_NOT_TOP_LEVEL" | "V7_MARK_REGISTER_FORBIDS" | "V7_STAGE_INVALID" | "V7_STAGE_NODE_UNKNOWN" | "V7_STAGE_NODE_NOT_TOP_LEVEL" | "V7_STAGE_NODE_SHARED" | "V7_STAGE_NOT_CONTIGUOUS" | "V7_STAGE_REGISTER_FORBIDS" | "V7_CHOREO_INVALID" | "V7_CHOREO_TARGET_UNKNOWN" | "V7_CHOREO_TRIGGER_UNKNOWN_REGION" | "V7_CHOREO_PROPERTY_CONFLICT" | "V7_CHOREO_OUT_OF_RANGE" | "V7_CHOREO_REGISTER_FORBIDS" | "V7_CONTENT_ORCHESTRATION_LEAK" | "V7_CONTENT_HARNESS_LEAK" | "V7_CONTENT_ANCHOR_UNRESOLVED" | "V7_CONTENT_OBLIGATION_UNPAID" | "V7_CONTENT_OBLIGATION_UNBUILT" | "V7_CONTENT_PROVENANCE_UNDECLARED" | "V7_CONTENT_OBLIGATION_UNKNOWN_NODE" | "V7_CONTENT_OBLIGATION_INVALID" | "V7_CONTENT_DISPLAY_UNSAFE" | "V7_CONTENT_DUPLICATE_DISPLAY" | "V7_NODE_DUPLICATE_ID" | "V7_ARCHETYPE_UNKNOWN" | "V7_REGISTER_UNKNOWN" | "V7_REGISTER_ARCHETYPE_MISMATCH" | "V7_STYLE_AXIS_INVALID" | "V7_COMPONENT_UNKNOWN" | "V7_COMPONENT_VERSION_UNSUPPORTED" | "V7_COMPONENT_PROPS_INVALID" | "V7_COMPONENT_VARIANT_INVALID" | "V7_COMPONENT_ARCHETYPE_INCOMPATIBLE" | "V7_SLOT_UNKNOWN" | "V7_SLOT_CARDINALITY" | "V7_SLOT_CHILD_INVALID" | "V7_ASSET_SLOT_UNKNOWN" | "V7_ASSET_SLOT_REQUIRED" | "V7_ASSET_UNAVAILABLE" | "V7_ASSET_KIND_INVALID" | "V7_ASSET_MODE_INVALID" | "V7_ASSET_ROLE_INVALID" | "V7_ARTISTRY_INTENT_INVALID" | "V7_DISTINCTIVENESS_GATE_FAILED" | "V7_ARTISTRY_ESCAPE_UNAPPROVED" | "V7_ARTISTRY_ESCAPE_UNSAFE" | "V7_ARTISTRY_ESCAPE_FRAGMENT_REFUSED" | "V7_HARVEST_PROMOTION_REJECTED" | "V7_ARTIFACT_INVALID" | "V7_ARTIFACT_INCOMPLETE" | "V7_ARTIFACT_DIGEST_MISMATCH" | "V7_OPERATION_NODE_NOT_FOUND" | "V7_OPERATION_TARGET_INVALID" | "V7_OPERATION_REJECTED";
export interface Diagnostic {
    code: DiagnosticCode;
    severity: DiagnosticSeverity;
    message: string;
    path?: string;
    nodeId?: string;
    owner: "document" | "catalog" | "compiler" | "author" | "renderer" | "persistence" | "orchestration";
}
export interface ValidationResult<T> {
    ok: boolean;
    value?: T;
    diagnostics: Diagnostic[];
}
export interface SlotDefinition {
    description: string;
    min: number;
    max: number;
    allowedComponents: readonly string[];
}
export interface ComponentVariantDefinition {
    id: string;
    description: string;
    capabilities?: readonly string[];
}
export type AssetKind = "image" | "video" | "illustration" | "logo" | "animation";
export type V7MediaLifecycle = "ready" | "authored-fallback" | "pending" | "failed" | "unresolved";
export type V7MediaRole = "hero" | "evidence" | "product" | "portrait" | "diagram" | "atmosphere" | "texture";
export type V7MediaTreatment = "neutral" | "geometric" | "halftone" | "duotone" | "dither" | "cinematic" | "blueprint" | "botanical" | "ornamental" | "signal";
/** Semantic author-facing metadata. It describes what an asset is for without exposing bytes,
 * URLs, provider payloads, or renderer implementation details. */
export interface V7MediaSemantics {
    visualMode: StyleMediaMode;
    role: V7MediaRole;
}
/** Register-owned media choreography. The document selects an asset and semantic slot; the register
 * owns its projection so sibling registers cannot silently collapse into one generic treatment. */
export interface ArchetypeRegisterMediaRecipe {
    allowedModes: readonly StyleMediaMode[];
    preferredMode: StyleMediaMode;
    treatment: V7MediaTreatment;
    foregroundFit: AssetFit;
    backgroundFit: AssetFit;
    foregroundBlend: AssetBlendMode;
    backgroundBlend: AssetBlendMode;
    preferredForegroundRoles: readonly V7MediaRole[];
    preferredBackgroundRoles: readonly V7MediaRole[];
}
/** Governed playback metadata for a durable dotLottie package. The poster is a separate
 * manifest asset so SSR, load failure, and reduced-motion modes never produce a blank region. */
export interface V7AnimationPlayback {
    format: "dotlottie";
    posterAssetId: string;
    autoplay: boolean;
    loop: boolean;
    reducedMotion: "poster";
    stateMachineId?: string;
}
export interface V7ResponsiveImageSource {
    src: string;
    mimeType: "image/webp";
    width: number;
    height: number;
    digest: string;
}
/** Sanitized responsive derivatives owned by the engine. The largest source is the asset's canonical
 * `src`; smaller sources are optional delivery projections of the same decoded pixels. */
export interface V7ResponsiveImage {
    format: "webp";
    sources: readonly V7ResponsiveImageSource[];
    original: {
        mimeType: "image/png" | "image/jpeg" | "image/webp";
        width: number;
        height: number;
    };
}
export type DavinciBenchCapability = "generate_illustration" | "generate_cinemagraph" | "generate_ascii_motion" | "generate_ascii_art" | "add_screen_fx" | "add_lens" | "add_mirror_hero" | "add_interactive_character";
export interface ComponentAssetSlotDefinition {
    description: string;
    allowedKinds: readonly AssetKind[];
    alt: "required" | "optional" | "decorative";
    required?: boolean;
    /** Semantic roles this slot refuses even when the register's media recipe admits them. Kept
     * minimal on purpose: role fitness is mostly per-register judgment (preferredForegroundRoles);
     * this is only for roles that are categorically wrong for a slot, like texture as hero media. */
    disallowedRoles?: readonly V7MediaRole[];
}
export interface ComponentDefinition {
    name: string;
    role: "primitive" | "pattern";
    owner: string;
    version: 1;
    lifecycle: "experimental" | "stable" | "deprecated";
    description: string;
    useWhen: string;
    avoidWhen: string;
    propsSchema: TSchema;
    defaults: PageProps;
    slots: Readonly<Record<string, SlotDefinition>>;
    assetSlots?: Readonly<Record<string, ComponentAssetSlotDefinition>>;
    variants: readonly ComponentVariantDefinition[];
    defaultVariant: string;
    /**
     * A recipe the CATALOG grants, for capabilities that belong to every archetype rather than to a
     * register's taste. Without one, a component is unreachable until each of 24 archetype profiles
     * admits it — which would hand the register the very decision the capability exists to return to
     * the author (docs/ASA_V8_LADDER.md). Registers may still narrow it; only the compiler's last
     * fallback reads this.
     */
    defaultRecipe?: ArchetypeComponentRecipe;
    tokenDependencies: readonly string[];
    accessibility: readonly string[];
    responsive: readonly string[];
    story: {
        group: string;
        examples: readonly PageProps[];
    };
}
export interface ArchetypeComponentRecipe {
    defaultVariant: string;
    allowedVariants: readonly string[];
    density: "compact" | "balanced" | "spacious";
    emphasis: "quiet" | "graphic" | "ornamental" | "data";
}
export interface ArchetypeSignatureMove {
    id: string;
    description: string;
    requiredVariants: Readonly<Record<string, readonly string[]>>;
    minimumEvidenceNodes: number;
}
export interface ArchetypeArtistryPolicy {
    minimumStaticScore: number;
    signatureMoves: readonly ArchetypeSignatureMove[];
}
export interface ArchetypeRegisterField {
    /** Components to lift, in reading order; each must appear in the same page kind's blueprint. */
    components: readonly string[];
    /** Spans over the identity's column field, parallel to `components`. */
    spans: readonly number[];
    variant?: "flush" | "ruled" | "stepped";
}
export interface ArchetypeRegisterLayout {
    navModel: "none" | "topbar" | "centered" | "spine";
    paneTopology: "single-column" | "modular-grid" | "split" | "canvas" | "data-ledger" | "broadsheet" | "horizontal-bands" | "stepped-spine";
    density: StyleDensity;
    sectionBlueprint: Readonly<Record<"marketing" | "editorial", readonly string[]>>;
    /** Register-owned proportional pairings. Two blueprint sections are lifted into a governed `Field`
     *  so the register's signature asymmetry is part of its structure rather than per-register CSS.
     *  Omit it and the register keeps a flat, stacked spine — which is itself a differentiating choice. */
    sectionFields?: Readonly<Partial<Record<"marketing" | "editorial", readonly ArchetypeRegisterField[]>>>;
    /**
     * Whether this register indexes its lists — "01", "02" — as part of its identity.
     *
     * Derived from `paneTopology` for the topologies whose information model IS an enumeration (a
     * ledger is a manifest, a broadsheet numbers its chapter turns), and set explicitly for the two
     * registers whose signature prose commits to numbering while their topology does not imply it.
     * Everywhere else it is off, because an index is only meaningful when the ORDER is meaningful: on
     * an arbitrarily-ordered set of feature cells or story cards a positional number is decoration
     * shaped like data, and it competes with the real figures the brief supplies.
     */
    enumerated?: boolean;
}
/**
 * Per-register scaffold script. Voice is an archetype-level axis, so without this every register in
 * a family reads one script ("Inside the issue" / "Lead report" / "Put X to work") — the blinded
 * rounds scored that shared skeleton as genericity however different the registers looked. All slots
 * are plain strings; `{product}` is substituted where a slot speaks about the subject. Unset slots
 * fall back to the archetype voice family.
 */
export interface RegisterLexicon {
    eyebrow?: string;
    metricLabel?: string;
    featuresHeading?: string;
    mediaHeading?: Partial<Readonly<Record<"marketing" | "editorial", string>>>;
    statsHeading?: Partial<Readonly<Record<"marketing" | "editorial", string>>>;
    ctaHeadline?: string;
    ctaBody?: string;
    footerHeading?: string;
    navLabels?: readonly [string, string];
    mastheadCategory?: string;
    storiesHeading?: string;
    articleKicker?: string;
    editionTagline?: string;
    ledgerHeading?: string;
    sceneHeading?: Partial<Readonly<Record<"marketing" | "editorial", string>>>;
}
export interface ArchetypeRegister {
    version: 1;
    id: string;
    label: string;
    description: string;
    compatiblePageKinds: readonly ("marketing" | "editorial")[];
    promptSignals: readonly string[];
    defaults: StyleAxes;
    allowedAxes: {
        [K in keyof StyleAxes]: readonly StyleAxes[K][];
    };
    layout: ArchetypeRegisterLayout;
    mediaRecipe: ArchetypeRegisterMediaRecipe;
    recipes: Readonly<Record<string, ArchetypeComponentRecipe>>;
    signatureMoveIds: Readonly<Record<"marketing" | "editorial", string>>;
    requiredComponentEvidence: Readonly<Record<"marketing" | "editorial", readonly string[]>>;
    artistry: ArchetypeArtistryPolicy;
    verifierRubric: readonly string[];
    skillRefs: readonly string[];
    lexicon?: RegisterLexicon;
    /** The register's mark budget per axis — derived from its own axes, narrowable by its seed. */
    allowedMarks: Readonly<Record<V7MarkAxis, readonly string[]>>;
    /** The register's stage budget — derived from the topology it declared. */
    allowedStage: V7StageBudget;
    /** The register's motion budget — derived from the motion axis it declared. */
    allowedChoreography: V7ChoreographyBudget;
}
export interface ArchetypeProfile {
    version: 2;
    archetypeId: string;
    description: string;
    constraints: {
        density: "compact" | "balanced" | "spacious";
        alignment: "strict" | "asymmetric" | "symmetric";
        maxRadiusToken: "sm" | "md" | "lg";
        forbiddenTreatments: readonly string[];
    };
    voice: {
        tone: string;
        prefer: readonly string[];
        avoid: readonly string[];
    };
    artistry: ArchetypeArtistryPolicy;
    recipes: Readonly<Record<string, ArchetypeComponentRecipe>>;
    verifierRubric: readonly string[];
    registers: readonly ArchetypeRegister[];
}
/**
 * The engine-owned implementation a promoted capability renders. It never appears in a PageDocument:
 * the document references `capabilityId@version` only, so the model still authors no HTML and no CSS.
 * `html` and `css` are token-bound (source palette literals rebound to `var(--asa-color-*)`) so the
 * fragment re-themes under any identity, and both are sanitized at registration.
 */
export interface ArtistryCapabilityFragment {
    html: string;
    css: string;
    /** Content digest over the sanitized html+css, pinned into the compiled page for provenance. */
    digest: string;
}
export interface ArtistryCapabilityDefinition {
    id: string;
    version: number;
    status: "experimental" | "approved" | "retired";
    source: "manual" | "harvest" | "authored";
    compatibleArchetypeIds: readonly string[];
    compatibleRegisterIds?: readonly string[];
    allowedTargetComponents: readonly string[];
    owner: string;
    description: string;
    sourceCandidateId?: string;
    fragment?: ArtistryCapabilityFragment;
}
/**
 * An approved escape hatch resolved at compile time. The renderer needs no capability catalog: the
 * compiler resolves and validates, the renderer only emits. Absent whenever the hatch is unapproved,
 * carries no fragment, or fails sanitization — in which case the target renders as a governed node
 * and the required `fallbackNodeId` still carries the same information.
 */
export interface CompiledEscapeFragment {
    /** Absent when the author wrote the fragment themselves rather than citing a promoted capability. */
    capabilityId?: string;
    capabilityVersion?: number;
    origin: "capability" | "authored";
    targetNodeId: string;
    fallbackNodeId: string;
    scope: string;
    html: string;
    css: string;
    digest: string;
}
export interface DistinctivenessAssessment {
    version: 1;
    passed: boolean;
    score: number;
    minimumScore: number;
    signatureMoveId: string;
    compositionFingerprint: string;
    evidenceNodeIds: readonly string[];
    findings: readonly string[];
    /**
     * What the register offered as this page kind's signature move, and what the author did with it.
     * Absent for the page kinds a register makes no offer for. `departed` without `proved` is a gate
     * failure; `departed` with `proved` is the page having earned a signature of its own.
     */
    signature?: {
        offered: string;
        departed: boolean;
        proved: boolean;
    };
    /**
     * How this page left the system, if it did. Countable on purpose: thirteen calibration rounds
     * counted refusals and never once counted ESCAPES, which is the number that would have shown the
     * registers were too full long before a human pass had to say so.
     */
    escapeHatch?: {
        status: "approved";
        capabilityId: string;
        capabilityVersion: number;
    } | {
        status: "authored";
        digest: string;
    };
}
export interface VisualDistinctivenessEvidence {
    version: 1;
    candidateId: string;
    viewports: readonly ("narrow" | "medium" | "wide")[];
    verifierScore: number;
    signatureLegibilityScore: number;
    genericityScore: number;
    pairwiseArchetypeDistance: Readonly<Record<string, number>>;
}
export interface VisualDistinctivenessAssessment {
    version: 1;
    passed: boolean;
    candidateId: string;
    minimumPairwiseDistance: number;
    findings: readonly string[];
}
export interface CatalogLockfile {
    schemaVersion: 1;
    digest: string;
    components: Readonly<Record<string, number>>;
}
/**
 * Which groups of a node's resolved state the AUTHOR wrote, as against the register supplying them.
 *
 * Group granularity, after Penpot's `touched` attribute groups: per-field ownership is more
 * bookkeeping than any gate can use, and per-node is too coarse to tell a variant choice from a
 * mark. The distinction matters because gates divide in two — LEGALITY gates (contrast, fit,
 * cardinality) must read the resolved document, since a visitor sees the resolution; TASTE gates
 * (distinctiveness, sameness, slop) must read what was authored, or they end up scoring the register
 * and returning identical verdicts for every page it produces.
 *
 * `"inherited"` is only ever written where the register genuinely supplies a value. Marks, placement
 * and anchors have no register-supplied default — absent means the author declined them — so those
 * groups read `"absent"` rather than pretending something was handed down.
 */
export interface CompiledNodeOrigin {
    variant: "authored" | "inherited";
    marks: "authored" | "absent";
    placement: "authored" | "absent";
    anchor: "authored" | "absent";
    /** Omitted for legacy/absent composition so pre-capability compiled bytes remain stable. */
    composition?: "authored";
}
export interface CompiledNode {
    /** What the author decided here, as against what the register supplied. See CompiledNodeOrigin. */
    origin: CompiledNodeOrigin;
    /** Resolved spine placement; absent for slot children and for `flow`. */
    placement?: V7Placement;
    /** Resolved marks; absent when the node declared none, so the rendering is unchanged. */
    marks?: V7NodeMarks;
    composition?: V7NodeComposition;
    /** Stamped when an artifact obligation declares this node's substance illustrative. */
    provenance?: "illustrative";
    id: string;
    component: string;
    componentVersion: number;
    variant: string;
    recipe: ArchetypeComponentRecipe;
    props: PageProps;
    bindings: PageNodeBindings;
    slots: Readonly<Record<string, readonly CompiledNode[]>>;
}
export interface CompiledPage {
    compilerVersion: 1;
    documentId: string;
    /** Nodes whose artifact substance is declared illustrative — the page's own FPO manifest. */
    illustrativeNodeIds?: readonly string[];
    kind: PageKind;
    route: string;
    title: string;
    locale: string;
    direction: "ltr" | "rtl";
    identity: PageIdentityRef;
    style: PageStyleCommitment;
    registerLayout: ArchetypeRegisterLayout;
    registerMedia: ArchetypeRegisterMediaRecipe;
    /** Resolved V6 macro grammar retained as provenance and a bounded secondary layout input. */
    legacyLayout?: LayoutStructure;
    artistry: ArtistryIntent;
    distinctiveness: DistinctivenessAssessment;
    catalog: CatalogLockfile;
    nodes: readonly CompiledNode[];
    /** Present only when the document declared a stage; the renderer emits it as node attributes. */
    stage?: V7StageGeometry;
    /** Every step the page will scrub, including those expanded from `scroll` marks. */
    choreography?: V7Choreography;
    sourceMap: Readonly<Record<string, string>>;
    /** Present only when an approved capability resolved to a sanitized, renderable fragment. */
    escapeFragment?: CompiledEscapeFragment;
}
export interface CompileResult {
    ok: boolean;
    page?: CompiledPage;
    diagnostics: Diagnostic[];
}
//# sourceMappingURL=contracts.d.ts.map