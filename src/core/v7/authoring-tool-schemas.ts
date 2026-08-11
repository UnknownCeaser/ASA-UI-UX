import { Type, type TObject, type TSchema } from "@sinclair/typebox";
import type { PageDocument, PageNode } from "./contracts.js";
import { V7_PLACEMENTS } from "./contracts.js";
import { ArtistryIntentSchema, AssetBindingSchema, PageNodeBindingsSchema } from "./schemas.js";
import type { CatalogRetrievalResult } from "./retrieval.js";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { DISPLAY_BEARING_PLACEMENT_COMPONENTS } from "./compiler.js";
import { SPINE_ONLY_MARK_AXES, supportedMarkAxes, V7_MARK_VOCABULARY, type V7MarkAxis } from "./marks.js";
import { getArchetypeProfile } from "./profiles.js";
import type { RegisterScore } from "./registers.js";

export const ToolId = Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" });
export const authoringLeafNodeSchema = Type.Unsafe<PageNode>(Type.Object({
  id: ToolId, component: ToolId, componentVersion: Type.Integer({ minimum: 1, maximum: 1_000 }),
  variant: Type.Optional(ToolId), props: Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Unknown()),
  bindings: Type.Optional(PageNodeBindingsSchema), anchor: Type.Optional(Type.String({ minLength: 1, maxLength: 60 })),
}, { additionalProperties: false }));
export const authoringNodeSchema = Type.Unsafe<PageNode>(Type.Object({
  id: ToolId, component: ToolId, componentVersion: Type.Integer({ minimum: 1, maximum: 1_000 }),
  variant: Type.Optional(ToolId), props: Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Unknown()),
  bindings: Type.Optional(PageNodeBindingsSchema),
  slots: Type.Optional(Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Array(authoringLeafNodeSchema, { maxItems: 24 }))),
  anchor: Type.Optional(Type.String({ minLength: 1, maxLength: 60 })),
}, { additionalProperties: false }));

export const addNodeSchema = Type.Object({ node: authoringNodeSchema, parentId: Type.Optional(Type.String()),
  slot: Type.Optional(Type.String()), index: Type.Optional(Type.Integer({ minimum: 0 })) }, { additionalProperties: false });
export const setPropsSchema = Type.Object({ nodeId: Type.String(), props: Type.Record(Type.String(), Type.Unknown()),
  mode: Type.Optional(Type.Union([Type.Literal("merge"), Type.Literal("replace")])),
  anchor: Type.Optional(Type.String({ minLength: 1, maxLength: 60 })) }, { additionalProperties: false });

export function governedSetPlacementSchema(document: PageDocument): TSchema {
  if (document.nodes.length === 0) return Type.Object({ nodeId: Type.String(), placement: Type.Union(V7_PLACEMENTS.map((v) => Type.Literal(v)) as never) }, { additionalProperties: false });
  const branches = document.nodes.map((node) => {
    const placements = DISPLAY_BEARING_PLACEMENT_COMPONENTS.has(node.component)
      ? V7_PLACEMENTS.filter((placement) => placement !== "inset") : [...V7_PLACEMENTS];
    return Type.Object({ nodeId: Type.Literal(node.id), placement: placements.length === 1
      ? Type.Literal(placements[0]!) : Type.Union(placements.map((v) => Type.Literal(v)) as never) }, { additionalProperties: false });
  });
  return branches.length === 1 ? branches[0]! : Type.Union(branches as never);
}

export function governedSetMarksSchema(document: PageDocument): TSchema {
  const budget = getArchetypeProfile(document.identity.archetypeId)?.registers
    .find((candidate) => candidate.id === document.style.registerId)?.allowedMarks;
  const admits = (axis: V7MarkAxis, value: string): boolean => !budget || value === "none" || budget[axis].includes(value);
  const branchFor = (node: PageNode, isTopLevel: boolean): TSchema | undefined => {
    const axes = supportedMarkAxes(node.component).filter((axis) => isTopLevel || !SPINE_ONLY_MARK_AXES.includes(axis));
    const fields: Record<string, TSchema> = {};
    for (const axis of axes) {
      const values = V7_MARK_VOCABULARY[axis].filter((value) => admits(axis, value));
      if (values.length > 1) fields[axis] = Type.Optional(Type.Union(values.map((value) => Type.Literal(value)) as never));
    }
    return Object.keys(fields).length === 0 ? undefined : Type.Object({ nodeId: Type.Literal(node.id),
      marks: Type.Object(fields, { additionalProperties: false }) }, { additionalProperties: false });
  };
  const branches = document.nodes.flatMap((node) => {
    const own = branchFor(node, true);
    const children = Object.values(node.slots ?? {}).flat().flatMap((child) => {
      const branch = branchFor(child, false); return branch ? [branch] : [];
    });
    return [...(own ? [own] : []), ...children];
  });
  if (branches.length === 0) return Type.Object({ nodeId: Type.String(), marks: Type.Object({}, { additionalProperties: false }) }, { additionalProperties: false });
  return branches.length === 1 ? branches[0]! : Type.Union(branches as never);
}

export function everyNode(nodes: readonly PageNode[]): PageNode[] {
  return nodes.flatMap((node) => [node, ...Object.values(node.slots ?? {}).flatMap(everyNode)]);
}

export function governedSetVariantSchema(document: PageDocument, retrieval: CatalogRetrievalResult): TSchema {
  const fallback = Type.Object({ nodeId: Type.String(), variant: Type.String() }, { additionalProperties: false });
  const variants = everyNode(document.nodes).flatMap((node) => {
    const allowed = retrieval.candidates.find((item) => item.component === node.component)?.recipe.allowedVariants ?? [];
    const options = [...new Set(allowed)].filter((variant) => variant !== node.variant);
    if (options.length === 0) return [];
    return [Type.Object({ nodeId: Type.Literal(node.id), variant: options.length === 1 ? Type.Literal(options[0]!)
      : Type.Union(options.map((v) => Type.Literal(v)) as never) }, { additionalProperties: false })];
  });
  if (variants.length === 0) return fallback;
  if (variants.length === 1) return variants[0]!;
  return Type.Union(variants as unknown as [TObject, TObject, ...TObject[]]);
}

export const replaceNodeSchema = Type.Object({ nodeId: Type.String(), node: authoringNodeSchema }, { additionalProperties: false });
export const moveNodeSchema = Type.Object({ nodeId: Type.String(), parentId: Type.Optional(Type.String()),
  slot: Type.Optional(Type.String()), index: Type.Optional(Type.Integer({ minimum: 0 })) }, { additionalProperties: false });
export const bindAssetSchema = Type.Object({ nodeId: Type.String(), slot: Type.String(), binding: AssetBindingSchema }, { additionalProperties: false });
export const providerSafeArtistryIntentSchema = Type.Object({ ...ArtistryIntentSchema.properties,
  tensionPair: Type.Array(Type.String({ minLength: 2, maxLength: 80 }), { minItems: 2, maxItems: 2 }) }, { additionalProperties: false });
export const setArtistryIntentSchema = Type.Object({ artistry: providerSafeArtistryIntentSchema }, { additionalProperties: false });
export const commitStyleChoiceSchema = Type.Object({ registerId: ToolId, axes: Type.Optional(Type.Partial(Type.Object({
  density: Type.Union([Type.Literal("airy"), Type.Literal("balanced"), Type.Literal("dense")]),
  ornament: Type.Union([Type.Literal("none"), Type.Literal("restrained"), Type.Literal("expressive"), Type.Literal("maximal")]),
  motion: Type.Union([Type.Literal("still"), Type.Literal("subtle"), Type.Literal("expressive")]),
  mediaMode: Type.Union([Type.Literal("typographic"), Type.Literal("geometric"), Type.Literal("photographic"), Type.Literal("illustrative"), Type.Literal("data")]),
  typographyContrast: Type.Union([Type.Literal("restrained"), Type.Literal("contrasted"), Type.Literal("extreme")]),
  asymmetry: Type.Union([Type.Literal("none"), Type.Literal("controlled"), Type.Literal("pronounced")]),
}, { additionalProperties: false }))) }, { additionalProperties: false });
export const creativeAssetSchema = Type.Object({ subject: Type.String({ minLength: 2, maxLength: 120 }),
  alt: Type.String({ minLength: 2, maxLength: 240 }) }, { additionalProperties: false });
export const screenFxSchema = Type.Object({ subject: Type.String({ minLength: 2, maxLength: 120 }),
  alt: Type.String({ minLength: 2, maxLength: 240 }), effect: Type.Optional(Type.Union([
    Type.Literal("scanlines"), Type.Literal("halftone"), Type.Literal("noise"), Type.Literal("chromatic"),
  ])) }, { additionalProperties: false });
export const STYLE_AXIS_VOCABULARY: Readonly<Record<string, readonly string[]>> = {
  density: ["airy", "balanced", "dense"], ornament: ["none", "restrained", "expressive", "maximal"],
  motion: ["still", "subtle", "expressive"], mediaMode: ["typographic", "geometric", "photographic", "illustrative", "data"],
  typographyContrast: ["restrained", "contrasted", "extreme"], asymmetry: ["none", "controlled", "pronounced"],
};
export const emptySchema = Type.Object({});

export function literalChoice(values: readonly string[], fallback: TSchema): TSchema {
  const literals = [...new Set(values)].map((value) => Type.Literal(value));
  if (literals.length === 0) return fallback;
  if (literals.length === 1) return literals[0]!;
  return Type.Union(literals as unknown as [TSchema, TSchema, ...TSchema[]]);
}

export function governedSetPropsSchema(document: PageDocument, retrieval: CatalogRetrievalResult): TSchema {
  const variants = everyNode(document.nodes).flatMap((node) => {
    const candidate = retrieval.candidates.find((item) => item.component === node.component);
    const schema = (candidate?.propsSchema ?? V7_COMPONENT_CATALOG.get(node.component)?.propsSchema) as TObject | undefined;
    if (!schema?.properties) return [];
    return [Type.Object({ nodeId: Type.Literal(node.id), props: Type.Partial(schema, { additionalProperties: false, minProperties: 1 }),
      mode: Type.Optional(Type.Literal("merge")), anchor: Type.Optional(Type.String({ minLength: 1, maxLength: 60,
        description: "A short name this section can be linked to, e.g. \"Routes\". The engine normalizes it and tells you the exact #id to use." })) }, { additionalProperties: false })];
  });
  if (variants.length === 0) return setPropsSchema;
  if (variants.length === 1) return variants[0]!;
  return Type.Union(variants as unknown as [TObject, TObject, ...TObject[]]);
}

export function governedSetPropsBatchSchema(document: PageDocument, retrieval: CatalogRetrievalResult): TSchema {
  return Type.Object({ updates: Type.Array(governedSetPropsSchema(document, retrieval), { minItems: 2, maxItems: 8 }) }, { additionalProperties: false });
}

export function governedSetArtistryIntentSchema(document: PageDocument, registerShortlist: readonly RegisterScore[]): TSchema {
  const signatureKind = document.kind === "editorial" ? "editorial" : "marketing";
  const signatureMoveIds = registerShortlist.map((candidate) => candidate.register.signatureMoveIds[signatureKind]);
  const evidenceNodeIds = everyNode(document.nodes).map((node) => node.id);
  const artistry = Type.Object({ ...providerSafeArtistryIntentSchema.properties,
    signatureMoveId: literalChoice(signatureMoveIds, ToolId),
    evidenceNodeIds: Type.Array(literalChoice(evidenceNodeIds, ToolId), { minItems: 2,
      maxItems: Math.min(12, Math.max(2, evidenceNodeIds.length)), uniqueItems: true }) }, { additionalProperties: false });
  return Type.Object({ artistry }, { additionalProperties: false });
}
