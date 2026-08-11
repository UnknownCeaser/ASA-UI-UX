import { V7_PLACEMENTS } from "./contracts.js";
import { V7_EDGE_MARKS, V7_EMPHASIS_MARKS, V7_SCROLL_MARKS, V7_SEAM_MARKS, V7_SURFACE_MARKS } from "./marks.js";
import { V7_STAGE_DEPTHS, V7_STAGE_HOLDS, V7_STAGE_MAX_REGIONS, V7_STAGE_MIN_REGION_NODES } from "./stage.js";
import { V7_CHOREO_EASES, V7_CHOREO_MAX_STEPS, V7_CHOREO_PROPERTIES } from "./choreography.js";
import { V7_COMPOSITION_CLIPS, V7_COMPOSITION_GAPS, V7_COMPOSITION_MASKS, V7_COMPOSITION_MODES, V7_COMPOSITION_OFFSETS } from "./composition.js";
import { Type, type Static } from "@sinclair/typebox";

const Id = Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" });
// Workbench assets are UUID-backed, while generated V7 assets use an `asset_*` prefix.
// Asset references therefore permit a leading digit without weakening document/node ids.
const AssetId = Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z0-9][A-Za-z0-9_-]*$" });
const GovernedStyleId = Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z0-9][A-Za-z0-9_-]*$" });

export const PageIdentityRefSchema = Type.Object(
  {
    archetypeId: Id,
    designSystemId: Id,
    version: Type.Literal(1),
  },
  { additionalProperties: false },
);

export const AssetBindingSchema = Type.Object(
  {
    assetId: AssetId,
    revision: Type.Optional(Type.Integer({ minimum: 1, maximum: 1_000_000 })),
    alt: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
    presentation: Type.Optional(Type.Object({
      fit: Type.Optional(Type.Union([Type.Literal("cover"), Type.Literal("contain")])),
      focalPoint: Type.Optional(Type.Object({
        x: Type.Number({ minimum: 0, maximum: 100 }),
        y: Type.Number({ minimum: 0, maximum: 100 }),
      }, { additionalProperties: false })),
      loading: Type.Optional(Type.Union([Type.Literal("eager"), Type.Literal("lazy")])),
      scrim: Type.Optional(Type.Union([Type.Literal("none"), Type.Literal("light"), Type.Literal("medium"), Type.Literal("strong")])),
      blendMode: Type.Optional(Type.Union([
        Type.Literal("normal"), Type.Literal("multiply"), Type.Literal("screen"),
        Type.Literal("overlay"), Type.Literal("soft-light"),
      ])),
    }, { additionalProperties: false })),
  },
  { additionalProperties: false },
);

export const PageNodeBindingsSchema = Type.Object(
  {
    assets: Type.Optional(
      Type.Record(Type.String({ minLength: 1, maxLength: 80, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" }), AssetBindingSchema),
    ),
  },
  { additionalProperties: false },
);

const literals = <T extends readonly string[]>(values: T) => Type.Union(values.map((value) => Type.Literal(value)) as never);
const CompositionOverrideSchema = Type.Object({
  mode: Type.Optional(literals(V7_COMPOSITION_MODES)),
  tracks: Type.Optional(Type.Array(Type.Integer({ minimum: 1, maximum: 12 }), { minItems: 1, maxItems: 6 })),
  gap: Type.Optional(literals(V7_COMPOSITION_GAPS)),
  overlap: Type.Optional(Type.Object({
    z: Type.Optional(Type.Integer({ minimum: 0, maximum: 8 })),
    x: Type.Optional(literals(V7_COMPOSITION_OFFSETS)),
    y: Type.Optional(literals(V7_COMPOSITION_OFFSETS)),
  }, { additionalProperties: false })),
  transform: Type.Optional(Type.Object({
    rotate: Type.Optional(Type.Number({ minimum: -15, maximum: 15 })),
    scale: Type.Optional(Type.Number({ minimum: 0.75, maximum: 1.5 })),
  }, { additionalProperties: false })),
  clip: Type.Optional(literals(V7_COMPOSITION_CLIPS)),
  mask: Type.Optional(literals(V7_COMPOSITION_MASKS)),
}, { additionalProperties: false });

export const V7NodeCompositionSchema = Type.Object({
  ...CompositionOverrideSchema.properties,
  responsive: Type.Optional(Type.Object({
    narrow: Type.Optional(CompositionOverrideSchema), medium: Type.Optional(CompositionOverrideSchema), wide: Type.Optional(CompositionOverrideSchema),
  }, { additionalProperties: false })),
}, { additionalProperties: false });

export const V7NodeMarksSchema = Type.Object({
  edge: Type.Optional(Type.Union(V7_EDGE_MARKS.map((value) => Type.Literal(value)) as never)),
  surface: Type.Optional(Type.Union(V7_SURFACE_MARKS.map((value) => Type.Literal(value)) as never)),
  seam: Type.Optional(Type.Union(V7_SEAM_MARKS.map((value) => Type.Literal(value)) as never)),
  emphasis: Type.Optional(Type.Union(V7_EMPHASIS_MARKS.map((value) => Type.Literal(value)) as never)),
  scroll: Type.Optional(Type.Union(V7_SCROLL_MARKS.map((value) => Type.Literal(value)) as never)),
}, { additionalProperties: false });

export const V7StageGeometrySchema = Type.Object({
  regions: Type.Array(Type.Object({
    id: Id,
    nodes: Type.Array(Id, { minItems: V7_STAGE_MIN_REGION_NODES, maxItems: 16 }),
    depth: Type.Optional(Type.Union(V7_STAGE_DEPTHS.map((value) => Type.Literal(value)) as never)),
    hold: Type.Optional(Type.Union(V7_STAGE_HOLDS.map((value) => Type.Literal(value)) as never)),
  }, { additionalProperties: false }), { minItems: 1, maxItems: V7_STAGE_MAX_REGIONS }),
}, { additionalProperties: false });

export const PageNodeSchema = Type.Recursive(
  (Self) =>
    Type.Object(
      {
        id: Id,
        component: Id,
        componentVersion: Type.Integer({ minimum: 1, maximum: 1_000 }),
        variant: Type.Optional(Id),
        props: Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Unknown()),
        bindings: Type.Optional(PageNodeBindingsSchema),
        // Spine placement. Closed and unitless by construction — a length or percentage here would
        // make this CSS authoring with extra steps. The compiler further restricts it to top-level
        // nodes and to registers whose topology admits it.
        placement: Type.Optional(Type.Union(V7_PLACEMENTS.map((value) => Type.Literal(value)) as never)),
        // A name the author declares for linking. Normalized by the engine, never inferred — see
        // anchors.ts for why guessing which section an author meant was measured wrong 2 times in 5.
        anchor: Type.Optional(Type.String({ minLength: 1, maxLength: 60 })),
        // Marks: the box's own presence at rest. Same discipline as placement — four closed axes,
        // token-resolved, with the component's expressible set and the register's budget enforced at
        // compile rather than here, so the refusal can name what would have worked.
        marks: Type.Optional(V7NodeMarksSchema),
        composition: Type.Optional(V7NodeCompositionSchema),
        slots: Type.Optional(
          Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Array(Self, { maxItems: 128 })),
        ),
      },
      { additionalProperties: false },
    ),
  { $id: "PageNode" },
);

/**
 * Either rung of the escape hatch — cite a promoted capability, or author the fragment and own it
 * (docs/ASA_V8_LADDER.md, Rung 4). Both fields are optional HERE and made mutually exclusive by
 * `assessDistinctiveness`, which can say why in a sentence; a schema union would only be able to say
 * that the document did not match.
 *
 * The size ceilings are the point of holding this in the schema at all: an authored fragment is a
 * fragment, not a page. Anything larger is a signal the catalog is missing something structural, and
 * that belongs in a component rather than in an escape.
 */
export const ArtistryEscapeHatchRefSchema = Type.Object(
  {
    capabilityId: Type.Optional(Id),
    capabilityVersion: Type.Optional(Type.Integer({ minimum: 1, maximum: 1_000 })),
    authored: Type.Optional(Type.Object(
      {
        html: Type.String({ minLength: 1, maxLength: 8_000 }),
        css: Type.String({ maxLength: 4_000 }),
      },
      { additionalProperties: false },
    )),
    targetNodeId: Id,
    fallbackNodeId: Id,
    justification: Type.String({ minLength: 24, maxLength: 600 }),
  },
  { additionalProperties: false },
);

export const ArtistryIntentSchema = Type.Object(
  {
    thesis: Type.String({ minLength: 32, maxLength: 800 }),
    tensionPair: Type.Tuple([
      Type.String({ minLength: 2, maxLength: 80 }),
      Type.String({ minLength: 2, maxLength: 80 }),
    ]),
    signatureMoveId: GovernedStyleId,
    evidenceNodeIds: Type.Array(Id, { minItems: 2, maxItems: 12, uniqueItems: true }),
    escapeHatch: Type.Optional(ArtistryEscapeHatchRefSchema),
  },
  { additionalProperties: false },
);

export const StyleAxesSchema = Type.Object(
  {
    density: Type.Union([Type.Literal("airy"), Type.Literal("balanced"), Type.Literal("dense")]),
    ornament: Type.Union([Type.Literal("none"), Type.Literal("restrained"), Type.Literal("expressive"), Type.Literal("maximal")]),
    motion: Type.Union([Type.Literal("still"), Type.Literal("subtle"), Type.Literal("expressive")]),
    mediaMode: Type.Union([Type.Literal("typographic"), Type.Literal("geometric"), Type.Literal("photographic"), Type.Literal("illustrative"), Type.Literal("data")]),
    typographyContrast: Type.Union([Type.Literal("restrained"), Type.Literal("contrasted"), Type.Literal("extreme")]),
    asymmetry: Type.Union([Type.Literal("none"), Type.Literal("controlled"), Type.Literal("pronounced")]),
  },
  { additionalProperties: false },
);

export const PageStyleCommitmentSchema = Type.Object(
  {
    registerId: GovernedStyleId,
    registerVersion: Type.Literal(1),
    selectionSource: Type.Union([Type.Literal("auto"), Type.Literal("bias"), Type.Literal("refinement"), Type.Literal("migration")]),
    axes: StyleAxesSchema,
  },
  { additionalProperties: false },
);

export const ContentObligationSchema = Type.Object(
  {
    id: Id,
    fact: Type.String({ minLength: 1, maxLength: 400 }),
    mustInclude: Type.Array(Type.String({ minLength: 1, maxLength: 120 }), { minItems: 1, maxItems: 8 }),
    coverage: Type.Union([
      // The description rides into the model-facing tool schema (descriptions change no
      // validation): the own-props rule lived only in a compiler comment until an r13 author
      // covered an obligation with a Stack whose literal sat in a slot child, and the page died at
      // release with no path from the message to the fix.
      Type.Object({ nodeId: Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$", description: "The node whose OWN props contain every mustInclude literal. Own copy only: a container (Stack, Grid, Field) is never paid by its slot children's words — name the exact child that carries them." }) }, { additionalProperties: false }),
      Type.Object({ declined: Type.String({ minLength: 1, maxLength: 400 }) }, { additionalProperties: false }),
    ]),
    // Optional is load-bearing, not politeness: this schema is simultaneously the model-facing tool
    // schema and document validation, under additionalProperties:false. A required field would
    // invalidate every already-persisted document on read and every tool call written against the
    // old shape. Absent means "statement", which is exactly the behaviour that shipped before.
    kind: Type.Optional(Type.Union([Type.Literal("statement"), Type.Literal("artifact")])),
    provenance: Type.Optional(Type.Union([Type.Literal("brief"), Type.Literal("illustrative")])),
  },
  { additionalProperties: false },
);

export const PageContentSchema = Type.Object(
  { obligations: Type.Array(ContentObligationSchema, { minItems: 1, maxItems: 32 }) },
  { additionalProperties: false },
);

export const PageDocumentSchema = Type.Object(
  {
    schemaVersion: Type.Literal(3),
    id: Id,
    kind: Type.Union([
      Type.Literal("marketing"),
      Type.Literal("editorial"),
      Type.Literal("product"),
      Type.Literal("dashboard"),
      Type.Literal("onboarding"),
      Type.Literal("auth"),
      Type.Literal("settings"),
    ]),
    identity: PageIdentityRefSchema,
    route: Type.String({ minLength: 1, maxLength: 512, pattern: "^/" }),
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 240 })),
    locale: Type.Optional(Type.String({ minLength: 2, maxLength: 35, pattern: "^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$" })),
    direction: Type.Optional(Type.Union([Type.Literal("ltr"), Type.Literal("rtl")])),
    style: PageStyleCommitmentSchema,
    artistry: ArtistryIntentSchema,
    content: Type.Optional(PageContentSchema),
    // Staged volumes over the spine. Ids and node references are shape-checked here; contiguity,
    // top-level membership, exclusivity, and the register's budget are compiler business, so the
    // refusal can name the sections involved.
    stage: Type.Optional(V7StageGeometrySchema),
    // Choreography: scroll-scrubbed annotation. The property whitelist and the value ranges are
    // shape-checked here; target existence, trigger binding, per-property conflicts, and the
    // register's motion budget are compiler business.
    choreography: Type.Optional(Type.Object({
      steps: Type.Array(Type.Object({
        id: Id,
        target: Id,
        trigger: Type.Union([
          Type.Object({ region: Id }, { additionalProperties: false }),
          Type.Object({ self: Type.Literal("enter") }, { additionalProperties: false }),
        ]),
        property: Type.Union(V7_CHOREO_PROPERTIES.map((value) => Type.Literal(value)) as never),
        from: Type.Number({ minimum: -1, maximum: 2 }),
        to: Type.Number({ minimum: -1, maximum: 2 }),
        ease: Type.Optional(Type.Union(V7_CHOREO_EASES.map((value) => Type.Literal(value)) as never)),
      }, { additionalProperties: false }), { minItems: 1, maxItems: V7_CHOREO_MAX_STEPS }),
    }, { additionalProperties: false })),
    nodes: Type.Array(PageNodeSchema, { minItems: 1, maxItems: 128 }),
  },
  { $id: "PageDocument", additionalProperties: false },
);

export type PageDocumentValue = Static<typeof PageDocumentSchema>;
