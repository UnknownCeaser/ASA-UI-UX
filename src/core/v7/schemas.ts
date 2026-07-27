import { V7_PLACEMENTS } from "./contracts.js";
import { Type, type Static } from "@sinclair/typebox";

const Id = Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" });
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
    assetId: Id,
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
        slots: Type.Optional(
          Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Array(Self, { maxItems: 128 })),
        ),
      },
      { additionalProperties: false },
    ),
  { $id: "PageNode" },
);

export const ArtistryEscapeHatchRefSchema = Type.Object(
  {
    capabilityId: Id,
    capabilityVersion: Type.Integer({ minimum: 1, maximum: 1_000 }),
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
    nodes: Type.Array(PageNodeSchema, { minItems: 1, maxItems: 128 }),
  },
  { $id: "PageDocument", additionalProperties: false },
);

export type PageDocumentValue = Static<typeof PageDocumentSchema>;
