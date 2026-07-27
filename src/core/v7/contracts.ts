import type { TSchema } from "@sinclair/typebox";
import type { LayoutStructure } from "../design-system/types.js";

export const PAGE_DOCUMENT_SCHEMA_VERSION = 3 as const;
export const COMPONENT_DEFINITION_VERSION = 1 as const;
export const ARCHETYPE_PROFILE_VERSION = 2 as const;
export const COMPILER_VERSION = 1 as const;
export const RENDERER_PREACT_VERSION = 1 as const;
export const V7_ARTIFACT_VERSION = 4 as const;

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

export interface AssetPresentation {
  fit?: AssetFit;
  focalPoint?: { x: number; y: number };
  loading?: "eager" | "lazy";
  scrim?: AssetScrim;
  blendMode?: AssetBlendMode;
}

export interface AssetBinding {
  assetId: string;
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

export const V7_PLACEMENTS: readonly V7Placement[] = ["flow", "full-bleed", "inset", "offset-start", "offset-end"];
/**
 * The reading measure `inset` resolves to. Shared by the renderer's CSS and the compiler's legibility
 * rule so the two can never drift: the compiler refuses `inset` on display-bearing sections precisely
 * because this measure is narrower than display copy needs.
 */
export const V7_INSET_MEASURE_CH = 68;

export interface PageNode {
  id: string;
  component: string;
  componentVersion: number;
  variant?: string;
  props: PageProps;
  bindings?: PageNodeBindings;
  /** Spine placement. Valid only on top-level nodes — a slot child is placed by its parent. */
  placement?: V7Placement;
  slots?: Record<string, PageNode[]>;
}

export interface ArtistryEscapeHatchRef {
  capabilityId: string;
  capabilityVersion: number;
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
  nodes: PageNode[];
}

export type DiagnosticSeverity = "error" | "warning";

export type DiagnosticCode =
  | "V7_SCHEMA_INVALID"
  | "V7_SCHEMA_UNSUPPORTED_VERSION"
  | "V7_DOCUMENT_LIMIT_EXCEEDED"
  | "V7_DOCUMENT_UNSAFE_VALUE"
  | "V7_FIELD_SPANS_INVALID"
  | "V7_FIELD_SPAN_ILLEGIBLE"
  | "V7_FIELD_TOPOLOGY_INCOMPATIBLE"
  | "V7_DISPLAY_TEXT_INFEASIBLE"
  | "V7_PLACEMENT_INVALID"
  | "V7_PLACEMENT_NOT_TOP_LEVEL"
  | "V7_PLACEMENT_TOPOLOGY_INCOMPATIBLE"
  | "V7_PLACEMENT_DISPLAY_TOO_NARROW"
  | "V7_CONTENT_ORCHESTRATION_LEAK"
  | "V7_CONTENT_HARNESS_LEAK"
  | "V7_CONTENT_DISPLAY_UNSAFE"
  | "V7_CONTENT_DUPLICATE_DISPLAY"
  | "V7_NODE_DUPLICATE_ID"
  | "V7_ARCHETYPE_UNKNOWN"
  | "V7_REGISTER_UNKNOWN"
  | "V7_REGISTER_ARCHETYPE_MISMATCH"
  | "V7_STYLE_AXIS_INVALID"
  | "V7_COMPONENT_UNKNOWN"
  | "V7_COMPONENT_VERSION_UNSUPPORTED"
  | "V7_COMPONENT_PROPS_INVALID"
  | "V7_COMPONENT_VARIANT_INVALID"
  | "V7_COMPONENT_ARCHETYPE_INCOMPATIBLE"
  | "V7_SLOT_UNKNOWN"
  | "V7_SLOT_CARDINALITY"
  | "V7_SLOT_CHILD_INVALID"
  | "V7_ASSET_SLOT_UNKNOWN"
  | "V7_ASSET_SLOT_REQUIRED"
  | "V7_ASSET_UNAVAILABLE"
  | "V7_ASSET_KIND_INVALID"
  | "V7_ASSET_MODE_INVALID"
  | "V7_ASSET_ROLE_INVALID"
  | "V7_ARTISTRY_INTENT_INVALID"
  | "V7_DISTINCTIVENESS_GATE_FAILED"
  | "V7_ARTISTRY_ESCAPE_UNAPPROVED"
  | "V7_ARTISTRY_ESCAPE_FRAGMENT_REFUSED"
  | "V7_HARVEST_PROMOTION_REJECTED"
  | "V7_ARTIFACT_INVALID"
  | "V7_ARTIFACT_INCOMPLETE"
  | "V7_ARTIFACT_DIGEST_MISMATCH"
  | "V7_OPERATION_NODE_NOT_FOUND"
  | "V7_OPERATION_TARGET_INVALID"
  | "V7_OPERATION_REJECTED";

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
export type V7MediaTreatment =
  | "neutral"
  | "geometric"
  | "halftone"
  | "duotone"
  | "dither"
  | "cinematic"
  | "blueprint"
  | "botanical"
  | "ornamental"
  | "signal";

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
  original: { mimeType: "image/png" | "image/jpeg" | "image/webp"; width: number; height: number };
}
export type DavinciBenchCapability =
  | "generate_illustration"
  | "generate_cinemagraph"
  | "generate_ascii_motion"
  | "generate_ascii_art"
  | "add_screen_fx"
  | "add_lens"
  | "add_mirror_hero"
  | "add_interactive_character";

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
}

export interface ArchetypeRegister {
  version: 1;
  id: string;
  label: string;
  description: string;
  compatiblePageKinds: readonly ("marketing" | "editorial")[];
  promptSignals: readonly string[];
  defaults: StyleAxes;
  allowedAxes: { [K in keyof StyleAxes]: readonly StyleAxes[K][] };
  layout: ArchetypeRegisterLayout;
  mediaRecipe: ArchetypeRegisterMediaRecipe;
  recipes: Readonly<Record<string, ArchetypeComponentRecipe>>;
  signatureMoveIds: Readonly<Record<"marketing" | "editorial", string>>;
  requiredComponentEvidence: Readonly<Record<"marketing" | "editorial", readonly string[]>>;
  artistry: ArchetypeArtistryPolicy;
  verifierRubric: readonly string[];
  skillRefs: readonly string[];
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
  source: "manual" | "harvest";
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
  capabilityId: string;
  capabilityVersion: number;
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
  escapeHatch?: {
    capabilityId: string;
    capabilityVersion: number;
    status: "approved";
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

export interface CompiledNode {
  /** Resolved spine placement; absent for slot children and for `flow`. */
  placement?: V7Placement;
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
  sourceMap: Readonly<Record<string, string>>;
  /** Present only when an approved capability resolved to a sanitized, renderable fragment. */
  escapeFragment?: CompiledEscapeFragment;
}

export interface CompileResult {
  ok: boolean;
  page?: CompiledPage;
  diagnostics: Diagnostic[];
}
