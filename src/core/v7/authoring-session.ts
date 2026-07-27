import { Agent, type AgentTool } from "@earendil-works/pi-agent-core";
import { streamSimple } from "@earendil-works/pi-ai/compat";
import { Type, type Static, type TObject, type TSchema } from "@sinclair/typebox";
import { getAsaApiKey, getAsaModel } from "../generation/model-config.js";
import type { JobCostMeter } from "../generation/cost-meter.js";
import type { ArtistryIntent, DavinciBenchCapability, Diagnostic, PageDocument, PageIdentityRef, PageNode, PageStyleCommitment, StyleAxisPreferences, V7MediaLifecycle, V7MediaSemantics } from "./contracts.js";
import type { AuthoringOperation, AuthoringOperationResult } from "./authoring-operations.js";
import { applyAuthoringOperation } from "./authoring-operations.js";
import type { IntentPlan } from "./intent.js";
import { validateIntentPlan } from "./intent.js";
import { ArtistryIntentSchema, AssetBindingSchema, PageNodeBindingsSchema } from "./schemas.js";
import { compilePageDocument } from "./compiler.js";
import { retrieveCatalogForIntent, type CatalogRetrievalResult } from "./retrieval.js";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { V7_PLACEMENTS } from "./contracts.js";
import { DISPLAY_BEARING_PLACEMENT_COMPONENTS } from "./compiler.js";
import { createPageSeedDocument } from "./seed.js";
import { getArchetypeProfile } from "./profiles.js";
import { getV7AssetSlotPolicy } from "./asset-policy.js";
import { mediaCompatibilityError } from "./media-choreography.js";
import { createDefaultArtistryIntent } from "./artistry.js";
import { resolveStyleCommitment, shortlistRegisters, type RegisterScore, type StyleIntent } from "./registers.js";
import {
  buildV7AuthorshipEvidence,
  type V7AuthorshipEvidence,
  type V7AuthorshipRequirement,
} from "./authorship.js";

const ToolId = Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" });
const authoringLeafNodeSchema = Type.Unsafe<PageNode>(Type.Object(
  {
    id: ToolId,
    component: ToolId,
    componentVersion: Type.Integer({ minimum: 1, maximum: 1_000 }),
    variant: Type.Optional(ToolId),
    props: Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Unknown()),
    bindings: Type.Optional(PageNodeBindingsSchema),
  },
  { additionalProperties: false },
));
/** Provider-compatible bounded tree: one container plus leaf children, with no recursive $ref. */
const authoringNodeSchema = Type.Unsafe<PageNode>(Type.Object(
  {
    id: ToolId,
    component: ToolId,
    componentVersion: Type.Integer({ minimum: 1, maximum: 1_000 }),
    variant: Type.Optional(ToolId),
    props: Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Unknown()),
    bindings: Type.Optional(PageNodeBindingsSchema),
    slots: Type.Optional(Type.Record(Type.String({ minLength: 1, maxLength: 128 }), Type.Array(authoringLeafNodeSchema, { maxItems: 24 }))),
  },
  { additionalProperties: false },
));

const addNodeSchema = Type.Object({
  node: authoringNodeSchema,
  parentId: Type.Optional(Type.String()),
  slot: Type.Optional(Type.String()),
  index: Type.Optional(Type.Integer({ minimum: 0 })),
});
const setPropsSchema = Type.Object({
  nodeId: Type.String(),
  props: Type.Record(Type.String(), Type.Unknown()),
  mode: Type.Optional(Type.Union([Type.Literal("merge"), Type.Literal("replace")])),
});
function governedSetPlacementSchema(document: PageDocument): TSchema {
  if (document.nodes.length === 0) return Type.Object({ nodeId: Type.String(), placement: Type.Union(V7_PLACEMENTS.map((v) => Type.Literal(v)) as never) }, { additionalProperties: false });
  // One placement vocabulary per node, minus what the compiler would always refuse: "inset" is a 68ch
  // reading measure, and display-bearing components need most of the field, so offering them inset is
  // offering a guaranteed rejection — which is exactly what it did, twice per round, for two rounds.
  const branches = document.nodes.map((node) => {
    const placements = DISPLAY_BEARING_PLACEMENT_COMPONENTS.has(node.component)
      ? V7_PLACEMENTS.filter((placement) => placement !== "inset")
      : [...V7_PLACEMENTS];
    return Type.Object({
      nodeId: Type.Literal(node.id),
      placement: placements.length === 1 ? Type.Literal(placements[0]!) : Type.Union(placements.map((v) => Type.Literal(v)) as never),
    }, { additionalProperties: false });
  });
  return branches.length === 1 ? branches[0]! : Type.Union(branches as never);
}

/**
 * One variant option per node, drawn from that component's register recipe. A union of
 * `{nodeId, variant}` pairs rather than two independent enums, so the model cannot name a variant that
 * belongs to a different component — the same shape `governedSetPropsSchema` uses for props.
 *
 * Nodes whose recipe permits a single variant are omitted entirely: offering a choice of one is noise,
 * and their presence would imply the tool can do something it cannot.
 */
function governedSetVariantSchema(document: PageDocument, retrieval: CatalogRetrievalResult): TSchema {
  const fallback = Type.Object({ nodeId: Type.String(), variant: Type.String() }, { additionalProperties: false });
  const variants = everyNode(document.nodes).flatMap((node) => {
    const allowed = retrieval.candidates.find((item) => item.component === node.component)?.recipe.allowedVariants ?? [];
    const options = [...new Set(allowed)].filter((variant) => variant !== node.variant);
    if (options.length === 0) return [];
    return [Type.Object({
      nodeId: Type.Literal(node.id),
      variant: options.length === 1 ? Type.Literal(options[0]!) : Type.Union(options.map((v) => Type.Literal(v)) as never),
    }, { additionalProperties: false })];
  });
  if (variants.length === 0) return fallback;
  if (variants.length === 1) return variants[0]!;
  return Type.Union(variants as unknown as [TObject, TObject, ...TObject[]]);
}

const replaceNodeSchema = Type.Object({ nodeId: Type.String(), node: authoringNodeSchema });
const moveNodeSchema = Type.Object({
  nodeId: Type.String(),
  parentId: Type.Optional(Type.String()),
  slot: Type.Optional(Type.String()),
  index: Type.Optional(Type.Integer({ minimum: 0 })),
});
const bindAssetSchema = Type.Object({
  nodeId: Type.String(),
  slot: Type.String(),
  binding: AssetBindingSchema,
});
// Keep PageDocument's tuple schema for local TypeBox validation, but expose a fixed-length homogeneous
// array to providers. Type.Tuple emits legacy `items: [...]`, which xAI rejects before any tool executes.
const providerSafeArtistryIntentSchema = Type.Object({
  ...ArtistryIntentSchema.properties,
  tensionPair: Type.Array(Type.String({ minLength: 2, maxLength: 80 }), { minItems: 2, maxItems: 2 }),
}, { additionalProperties: false });
const setArtistryIntentSchema = Type.Object({ artistry: providerSafeArtistryIntentSchema }, { additionalProperties: false });
const commitStyleChoiceSchema = Type.Object({
  registerId: ToolId,
  axes: Type.Optional(Type.Partial(Type.Object({
    density: Type.Union([Type.Literal("airy"), Type.Literal("balanced"), Type.Literal("dense")]),
    ornament: Type.Union([Type.Literal("none"), Type.Literal("restrained"), Type.Literal("expressive"), Type.Literal("maximal")]),
    motion: Type.Union([Type.Literal("still"), Type.Literal("subtle"), Type.Literal("expressive")]),
    mediaMode: Type.Union([Type.Literal("typographic"), Type.Literal("geometric"), Type.Literal("photographic"), Type.Literal("illustrative"), Type.Literal("data")]),
    typographyContrast: Type.Union([Type.Literal("restrained"), Type.Literal("contrasted"), Type.Literal("extreme")]),
    asymmetry: Type.Union([Type.Literal("none"), Type.Literal("controlled"), Type.Literal("pronounced")]),
  }, { additionalProperties: false }))),
}, { additionalProperties: false });
const creativeAssetSchema = Type.Object({
  subject: Type.String({ minLength: 2, maxLength: 120 }),
  alt: Type.String({ minLength: 2, maxLength: 240 }),
}, { additionalProperties: false });
const screenFxSchema = Type.Object({
  subject: Type.String({ minLength: 2, maxLength: 120 }),
  alt: Type.String({ minLength: 2, maxLength: 240 }),
  effect: Type.Optional(Type.Union([
    Type.Literal("scanlines"), Type.Literal("halftone"), Type.Literal("noise"), Type.Literal("chromatic"),
  ])),
}, { additionalProperties: false });
const STYLE_AXIS_VOCABULARY: Readonly<Record<string, readonly string[]>> = {
  density: ["airy", "balanced", "dense"],
  ornament: ["none", "restrained", "expressive", "maximal"],
  motion: ["still", "subtle", "expressive"],
  mediaMode: ["typographic", "geometric", "photographic", "illustrative", "data"],
  typographyContrast: ["restrained", "contrasted", "extreme"],
  asymmetry: ["none", "controlled", "pronounced"],
};
const emptySchema = Type.Object({});

function literalChoice(values: readonly string[], fallback: TSchema): TSchema {
  const literals = [...new Set(values)].map((value) => Type.Literal(value));
  if (literals.length === 0) return fallback;
  if (literals.length === 1) return literals[0]!;
  return Type.Union(literals as unknown as [TSchema, TSchema, ...TSchema[]]);
}

/** Every node in the tree, not just the top level — a slot child is as editable as its parent. */
function everyNode(nodes: readonly PageNode[]): PageNode[] {
  return nodes.flatMap((node) => [node, ...Object.values(node.slots ?? {}).flatMap(everyNode)]);
}

function governedSetPropsSchema(document: PageDocument, retrieval: CatalogRetrievalResult): TSchema {
  const variants = everyNode(document.nodes).flatMap((node) => {
    const candidate = retrieval.candidates.find((item) => item.component === node.component);
    // Fall back to the catalog definition. Retrieval ranks components by what the BRIEF needs, but a
    // node is in this document because the register's blueprint put it there — dropping it here made
    // SceneField, Gallery, Ticker and DataLedger uneditable, which is exactly the register-signature
    // layer. Three of four authoring models concluded those nodes were structurally locked and left
    // them alone; the one that reached them via replaceNode produced the only page a reviewer passed.
    // Governance is unchanged: the schema still comes from the governed catalog either way.
    const schema = (candidate?.propsSchema ?? V7_COMPONENT_CATALOG.get(node.component)?.propsSchema) as TObject | undefined;
    if (!schema?.properties) return [];
    return [Type.Object({
      nodeId: Type.Literal(node.id),
      props: Type.Partial(schema, { additionalProperties: false, minProperties: 1 }),
      mode: Type.Optional(Type.Literal("merge")),
    }, { additionalProperties: false })];
  });
  if (variants.length === 0) return setPropsSchema;
  if (variants.length === 1) return variants[0]!;
  return Type.Union(variants as unknown as [TObject, TObject, ...TObject[]]);
}

function governedSetPropsBatchSchema(document: PageDocument, retrieval: CatalogRetrievalResult): TSchema {
  return Type.Object({
    updates: Type.Array(governedSetPropsSchema(document, retrieval), { minItems: 2, maxItems: 8 }),
  }, { additionalProperties: false });
}

function governedSetArtistryIntentSchema(document: PageDocument, registerShortlist: readonly RegisterScore[]): TSchema {
  const signatureKind = document.kind === "editorial" ? "editorial" : "marketing";
  const signatureMoveIds = registerShortlist.map((candidate) => candidate.register.signatureMoveIds[signatureKind]);
  const evidenceNodeIds = document.nodes.flatMap((node) => {
    const visit = (current: PageNode): string[] => [
      current.id,
      ...Object.values(current.slots ?? {}).flatMap((children) => children.flatMap(visit)),
    ];
    return visit(node);
  });
  const artistry = Type.Object({
    ...providerSafeArtistryIntentSchema.properties,
    signatureMoveId: literalChoice(signatureMoveIds, ToolId),
    evidenceNodeIds: Type.Array(literalChoice(evidenceNodeIds, ToolId), {
      minItems: 2,
      maxItems: Math.min(12, Math.max(2, evidenceNodeIds.length)),
      uniqueItems: true,
    }),
  }, { additionalProperties: false });
  return Type.Object({ artistry }, { additionalProperties: false });
}

export interface AuthoringHistoryEntry {
  sequence: number;
  operation: AuthoringOperation;
  document: PageDocument;
}

export class AuthoringSession {
  #document: PageDocument;
  #history: AuthoringHistoryEntry[] = [];
  #initialDocument: PageDocument;
  #authorshipBaseline: PageDocument;
  #styleCommitted: boolean;
  #styleCommitSequence: number | null = null;

  constructor(initialDocument: PageDocument, readonly maxOperations = 32, readonly requireStyleCommitment = false) {
    const compiled = compilePageDocument(initialDocument);
    if (!compiled.ok) throw new Error(`Invalid initial v7 document: ${compiled.diagnostics.map((item) => item.message).join("; ")}`);
    this.#document = structuredClone(initialDocument);
    this.#initialDocument = structuredClone(initialDocument);
    this.#authorshipBaseline = structuredClone(initialDocument);
    this.#styleCommitted = !requireStyleCommitment;
  }

  get operationCount(): number {
    return this.#history.length;
  }

  snapshot(): PageDocument {
    return structuredClone(this.#document);
  }

  history(): readonly AuthoringHistoryEntry[] {
    return structuredClone(this.#history);
  }

  initialSnapshot(): PageDocument {
    return structuredClone(this.#initialDocument);
  }

  authorshipBaseline(): PageDocument {
    return structuredClone(this.#authorshipBaseline);
  }

  get styleCommitSequence(): number | null {
    return this.#styleCommitSequence;
  }

  apply(operation: AuthoringOperation): AuthoringOperationResult {
    if (!this.#styleCommitted && operation.type !== "setStyleCommitment") {
      return { ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED",
        severity: "error",
        owner: "author",
        message: "Commit one shortlisted register with commitStyleChoice before structural authoring.",
      }] };
    }
    if (this.#history.length >= this.maxOperations) {
      return {
        ok: false,
        diagnostics: [{
          code: "V7_OPERATION_REJECTED",
          severity: "error",
          owner: "author",
          message: `Authoring operation budget of ${this.maxOperations} has been exhausted.`,
        }],
      };
    }
    const result = applyAuthoringOperation(this.#document, operation);
    if (result.ok && result.document) {
      this.#document = result.document;
      this.#history.push({ sequence: this.#history.length + 1, operation: structuredClone(operation), document: this.snapshot() });
      if (operation.type === "setStyleCommitment") {
        this.#styleCommitted = true;
        this.#styleCommitSequence = this.#history.length;
        this.#authorshipBaseline = this.snapshot();
      }
    }
    return result;
  }

  /** Apply several content edits atomically while retaining per-operation provenance and budget accounting. */
  applyBatch(operations: readonly AuthoringOperation[]): AuthoringOperationResult {
    if (!this.#styleCommitted) {
      return { ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED",
        severity: "error",
        owner: "author",
        message: "Commit one shortlisted register with commitStyleChoice before batched authoring.",
      }] };
    }
    if (operations.length < 2 || operations.length > 8) {
      return { ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED",
        severity: "error",
        owner: "author",
        message: "A content batch must contain between 2 and 8 updates.",
      }] };
    }
    if (operations.some((operation) => operation.type !== "setProps")) {
      return { ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED",
        severity: "error",
        owner: "author",
        message: "The content batch accepts setProps operations only.",
      }] };
    }
    if (this.#history.length + operations.length > this.maxOperations) {
      return { ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED",
        severity: "error",
        owner: "author",
        message: `Content batch would exceed the authoring operation budget of ${this.maxOperations}.`,
      }] };
    }

    let next = this.#document;
    let finalDiagnostics: Diagnostic[] = [];
    const accepted: Array<{ operation: AuthoringOperation; document: PageDocument }> = [];
    for (const operation of operations) {
      const result = applyAuthoringOperation(next, operation);
      if (!result.ok || !result.document) return result;
      next = result.document;
      finalDiagnostics = result.diagnostics;
      accepted.push({ operation, document: next });
    }

    this.#document = next;
    for (const entry of accepted) {
      this.#history.push({
        sequence: this.#history.length + 1,
        operation: structuredClone(entry.operation),
        document: structuredClone(entry.document),
      });
    }
    // The last compile's warnings describe the batch's end state; dropping them here would hide from
    // a batch exactly what a single operation is told.
    return { ok: true, document: this.snapshot(), diagnostics: finalDiagnostics.filter((item) => item.severity === "warning") };
  }
}

function toolResult(result: AuthoringOperationResult) {
  // Warnings ride the accepted result. An operation can be valid and still leave the page degraded —
  // display text the container-fit cap will shrink below display scale, say — and burying that in
  // details the model never sees turns a negotiable finding into a silent override.
  const warnings = result.ok ? result.diagnostics.filter((item) => item.severity === "warning") : [];
  const text = !result.ok
    ? `rejected — ${result.diagnostics.map((item) => `${item.code}: ${item.message}`).join(" | ")}`
    : warnings.length > 0
      ? `accepted, with warnings — ${warnings.map((item) => `${item.code}: ${item.message}`).join(" | ")}`
      : "accepted — document remains valid and compilable";
  return {
    content: [{ type: "text" as const, text }],
    details: { accepted: result.ok, diagnostics: result.diagnostics },
  };
}

export interface AuthoringToolBundle {
  tools: AgentTool<any>[];
  session: AuthoringSession;
}

export interface AvailableAuthoringAsset {
  id: string;
  kind: "image" | "video" | "illustration" | "logo" | "animation";
  description: string;
  altRequired: boolean;
  lifecycle?: V7MediaLifecycle;
  semantics?: V7MediaSemantics;
}

export interface CreativeAssetRequest {
  capability: DavinciBenchCapability;
  subject: string;
  alt: string;
  effect?: "scanlines" | "halftone" | "noise" | "chromatic";
}

export interface CreativeAssetGenerator {
  generate(request: CreativeAssetRequest): Promise<AvailableAuthoringAsset>;
}

export function createAuthoringTools(
  session: AuthoringSession,
  retrieval: CatalogRetrievalResult,
  availableAssets: readonly AvailableAuthoringAsset[] = [],
  options: {
    creativeAssetGenerator?: CreativeAssetGenerator;
    registerShortlist?: readonly RegisterScore[];
    seedForStyle?: (style: PageStyleCommitment) => PageDocument;
    /** Rebuilds the seed for an agent-authored section sequence. Same builder, different blueprint. */
    seedForBlueprint?: (style: PageStyleCommitment, blueprint: readonly string[]) => PageDocument;
  } = {},
): AuthoringToolBundle {
  const assetRegistry = [...availableAssets];
  /**
   * Recomputed against the live document rather than captured once. The schema pins `nodeId` to a const
   * union of the ids that exist, so freezing it at bundle time made every node an author created with
   * `addNode` permanently uneditable. Two of four round-4 authors derived that from the schemas and
   * changed their compositions to route around it — one abandoned wrapping the seed in a `Field`
   * because the wrapper's spans could never be rebalanced afterwards. Memoised on the tree's shape, so
   * the union is rebuilt only when a node is added, removed, or replaced.
   */
  let propsSchemaCache: { key: string; single: TSchema; batch: TSchema } | undefined;
  const liveSetPropsSchemas = (): { single: TSchema; batch: TSchema } => {
    const snapshot = session.snapshot();
    const key = everyNode(snapshot.nodes).map((node) => `${node.id}:${node.component}`).join("|");
    if (propsSchemaCache?.key !== key) {
      propsSchemaCache = {
        key,
        single: governedSetPropsSchema(snapshot, retrieval),
        batch: governedSetPropsBatchSchema(snapshot, retrieval),
      };
    }
    return propsSchemaCache;
  };
  const contextualSetArtistryIntentSchema = governedSetArtistryIntentSchema(
    session.snapshot(),
    options.registerShortlist ?? [],
  );
  const contextualCommitStyleChoiceSchema = Type.Object({
    ...commitStyleChoiceSchema.properties,
    registerId: literalChoice(options.registerShortlist?.map((candidate) => candidate.register.id) ?? [], ToolId),
  }, { additionalProperties: false });
  const apply = async (operation: AuthoringOperation): Promise<ReturnType<typeof toolResult>> =>
    toolResult(session.apply(operation));
  const nodeById = (nodeId: string): PageNode | undefined => {
    const visit = (nodes: readonly PageNode[]): PageNode | undefined => {
      for (const node of nodes) {
        if (node.id === nodeId) return node;
        for (const children of Object.values(node.slots ?? {})) {
          const found = visit(children);
          if (found) return found;
        }
      }
      return undefined;
    };
    return visit(session.snapshot().nodes);
  };
  const addNode: AgentTool<typeof addNodeSchema> = {
    name: "addNode",
    label: "Add component",
    description: "Add one complete governed component node at the page root or in a named parent slot. The operation is rejected unless the entire document still compiles.",
    parameters: addNodeSchema,
    execute: async (_id, args) => apply({ type: "addNode", ...args } as AuthoringOperation),
  };
  const setProps: AgentTool<any> = {
    name: "setProps",
    label: "Set component content",
    description: "Merge or replace a node's typed props. Use only properties declared by that component's retrieved schema.",
    get parameters() { return liveSetPropsSchemas().single; },
    execute: async (_id, args) => apply({ type: "setProps", ...(args as Static<typeof setPropsSchema>) } as AuthoringOperation),
  };
  const setPropsBatch: AgentTool<any> = {
    name: "setPropsBatch",
    label: "Set component content batch",
    description: "Atomically merge typed props into 2–8 existing seed nodes. Every update is validated and counts toward the operation budget; one invalid update rolls back the entire batch.",
    get parameters() { return liveSetPropsSchemas().batch; },
    execute: async (_id, rawArgs) => {
      const args = rawArgs as { updates: Array<Static<typeof setPropsSchema>> };
      return toolResult(session.applyBatch(args.updates.map((update) => ({
        type: "setProps",
        ...update,
      })) as AuthoringOperation[]));
    },
  };
  const replaceNode: AgentTool<typeof replaceNodeSchema> = {
    name: "replaceNode",
    label: "Replace component",
    description: "Replace a complete node while preserving a valid page. Supply the full replacement node.",
    parameters: replaceNodeSchema,
    execute: async (_id, args) => apply({ type: "replaceNode", ...args } as AuthoringOperation),
  };
  const moveNode: AgentTool<typeof moveNodeSchema> = {
    name: "moveNode",
    label: "Move component",
    description: "Move an existing node to a root index or named parent slot. Moving a node inside its own subtree is forbidden.",
    parameters: moveNodeSchema,
    execute: async (_id, args: Static<typeof moveNodeSchema>) => apply({ type: "moveNode", ...args } as AuthoringOperation),
  };
  const setPlacement: AgentTool<TSchema> = {
    name: "setPlacement",
    label: "Place section",
    description: "Set where a top-level section sits in the page's rhythm: flow (default), full-bleed, inset, offset-start, or offset-end. Order is moveNode and proportion is Field; this is position. The engine resolves each value against the identity's spacing and collapses offsets on narrow screens, so never describe a breakpoint.",
    parameters: governedSetPlacementSchema(session.snapshot()),
    execute: async (_id, args) => apply({ type: "setPlacement", ...(args as { nodeId: string; placement: never }) } as AuthoringOperation),
  };
  const setVariant: AgentTool<any> = {
    name: "setVariant",
    label: "Set component variant",
    description: "Switch one node to another variant its register permits. The variant is the component's internal grammar — how a FeatureGrid arranges its items, how a Hero divides its field — not its palette or copy.",
    // Live, like setProps: a node added mid-session must be re-variantable, and the current variant is
    // excluded from its own option list, which changes as soon as one is applied.
    get parameters() { return governedSetVariantSchema(session.snapshot(), retrieval); },
    execute: async (_id, args) => apply({ type: "setVariant", ...(args as { nodeId: string; variant: string }) } as AuthoringOperation),
  };
  const bindAsset: AgentTool<typeof bindAssetSchema> = {
    name: "bindAsset",
    label: "Bind registered asset",
    description: "Bind a registered asset id to a semantic component asset slot. Never provide a raw URL or generated markup.",
    parameters: bindAssetSchema,
    execute: async (_id, args: Static<typeof bindAssetSchema>) => {
      const asset = assetRegistry.find((candidate) => candidate.id === args.binding.assetId);
      if (!asset) return toolResult({
        ok: false,
        diagnostics: [{
          code: "V7_OPERATION_REJECTED",
          severity: "error",
          owner: "author",
          nodeId: args.nodeId,
          message: `Asset "${args.binding.assetId}" is not in the registered asset manifest.`,
        }],
      });
      const target = nodeById(args.nodeId);
      const policy = target ? getV7AssetSlotPolicy(target.component, args.slot) : undefined;
      if (policy?.disallowedRoles && asset.semantics && policy.disallowedRoles.includes(asset.semantics.role)) return toolResult({
        ok: false,
        diagnostics: [{
          code: "V7_ASSET_ROLE_INVALID",
          severity: "error",
          owner: "author",
          nodeId: args.nodeId,
          message: `${asset.semantics.role}-grade media cannot carry ${target!.component}.${args.slot} — this slot is the page's proposition, not a supporting figure.`,
        }],
      });
      if (policy && !policy.allowedKinds.includes(asset.kind)) return toolResult({
        ok: false,
        diagnostics: [{
          code: "V7_ASSET_KIND_INVALID",
          severity: "error",
          owner: "author",
          nodeId: args.nodeId,
          message: `${asset.kind} asset "${asset.id}" is not allowed in ${target!.component}.${args.slot}.`,
        }],
      });
      const snapshot = session.snapshot();
      const register = getArchetypeProfile(snapshot.identity.archetypeId)?.registers
        .find((candidate) => candidate.id === snapshot.style.registerId);
      const compatibility = asset.semantics && register
        ? mediaCompatibilityError(register.mediaRecipe, asset.semantics, args.slot)
        : undefined;
      if (compatibility) return toolResult({
        ok: false,
        diagnostics: [{
          code: compatibility.code,
          severity: "error",
          owner: "author",
          nodeId: args.nodeId,
          message: `Asset "${asset.id}" is incompatible with ${register!.id}: ${compatibility.message}`,
        }],
      });
      const requiresAlt = policy ? policy.alt === "required" : asset.altRequired;
      if (requiresAlt && !args.binding.alt?.trim()) return toolResult({
        ok: false,
        diagnostics: [{
          code: "V7_OPERATION_REJECTED",
          severity: "error",
          owner: "author",
          nodeId: args.nodeId,
          message: `Asset "${asset.id}" requires meaningful alternative text.`,
        }],
      });
      if (["pending", "failed", "unresolved"].includes(asset.lifecycle ?? "ready")) return toolResult({
        ok: false,
        diagnostics: [{
          code: "V7_ASSET_UNAVAILABLE",
          severity: "error",
          owner: "author",
          nodeId: args.nodeId,
          message: `Asset "${asset.id}" is ${asset.lifecycle} and cannot be bound for release.`,
        }],
      });
      return apply({ type: "bindAsset", ...args } as AuthoringOperation);
    },
  };
  const setArtistryIntent: AgentTool<any> = {
    name: "setArtistryIntent",
    label: "Commit creative thesis",
    description: "Set the page's governed creative thesis, tension pair, signature move, and evidence node ids. An escape hatch must reference an approved capability and fallback.",
    parameters: contextualSetArtistryIntentSchema,
    execute: async (_id, rawArgs) => {
      const args = rawArgs as Static<typeof setArtistryIntentSchema>;
      return apply({ type: "setArtistryIntent", artistry: args.artistry as ArtistryIntent });
    },
  };
  const commitStyleChoice: AgentTool<any> = {
    name: "commitStyleChoice",
    label: "Commit archetype register",
    description: "Commit exactly one register from the deterministic shortlist before structural authoring. Axis preferences are bounded by that register.",
    parameters: contextualCommitStyleChoiceSchema,
    execute: async (_id, rawArgs) => {
      const args = rawArgs as Static<typeof commitStyleChoiceSchema>;
      for (const [key, value] of Object.entries(args.axes ?? {})) {
        if (!STYLE_AXIS_VOCABULARY[key]?.includes(String(value))) return toolResult({ ok: false, diagnostics: [{
          code: "V7_OPERATION_REJECTED",
          severity: "error",
          owner: "author",
          message: `Axis ${key}=${String(value)} is not in the governed vocabulary.`,
        }] });
      }
      const selected = options.registerShortlist?.find((candidate) => candidate.register.id === args.registerId)?.register;
      if (!selected) return toolResult({ ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED",
        severity: "error",
        owner: "author",
        message: `Register "${args.registerId}" is not in the deterministic shortlist.`,
      }] });
      const snapshot = session.snapshot();
      const style = resolveStyleCommitment(selected, args.axes as StyleAxisPreferences | undefined,
        snapshot.style.selectionSource === "bias" ? "bias" : "auto");
      const registerSeed = options.seedForStyle?.(style);
      return apply({
        type: "setStyleCommitment",
        style,
        artistry: registerSeed?.artistry ?? createDefaultArtistryIntent(snapshot.identity.archetypeId, snapshot.nodes, selected.id),
        ...(registerSeed ? { nodes: registerSeed.nodes } : {}),
      });
    },
  };
  /**
   * The section sequence is the page's largest compositional decision and was the one thing no agent
   * could touch: `sectionBlueprint` is register-owned, and 94 of 96 registers ship the same universal
   * five-section spine, 71% of every page. Five blinded rounds pinned residual genericity there.
   *
   * The register's blueprint is now a suggestion. This replaces it and rebuilds the document, so an
   * authored page can open on its evidence, carry no hero, or be an index. The register's signature is
   * the floor: only components its recipes permit, and the distinctiveness gate still scores whether the
   * family survived.
   */
  const commitBlueprint: AgentTool<any> = {
    name: "commitBlueprint",
    label: "Commit section blueprint",
    description: "Replace the register's suggested section sequence with your own, then rebuild the page from it. Call after commitStyleChoice and before authoring content — it discards content authored so far. Order is page order; omit a section to leave it out entirely.",
    get parameters() {
      const snapshot = session.snapshot();
      const register = getArchetypeProfile(snapshot.identity.archetypeId)?.registers
        .find((candidate) => candidate.id === snapshot.style.registerId);
      const permitted = Object.keys(register?.recipes ?? {})
        .filter((name) => V7_COMPONENT_CATALOG.get(name))
        .sort();
      return Type.Object({
        sections: Type.Array(literalChoice(permitted, Type.String()), { minItems: 2, maxItems: 12 }),
      }, { additionalProperties: false });
    },
    execute: async (_id, rawArgs) => {
      const args = rawArgs as { sections: string[] };
      const snapshot = session.snapshot();
      const register = getArchetypeProfile(snapshot.identity.archetypeId)?.registers
        .find((candidate) => candidate.id === snapshot.style.registerId);
      if (!register) return toolResult({ ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: "Commit a register with commitStyleChoice before authoring a blueprint.",
      }] });
      const permitted = new Set(Object.keys(register.recipes ?? {}));
      const unpermitted = args.sections.filter((name) => !permitted.has(name));
      if (unpermitted.length > 0) return toolResult({ ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: `Register "${register.id}" does not admit ${unpermitted.join(", ")}. Choose from: ${[...permitted].sort().join(", ")}.`,
      }] });
      const duplicates = args.sections.filter((name, index) => args.sections.indexOf(name) !== index);
      if (duplicates.length > 0) return toolResult({ ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: `Each section may appear once; ${[...new Set(duplicates)].join(", ")} is repeated.`,
      }] });
      const rebuilt = options.seedForBlueprint?.(snapshot.style, args.sections);
      if (!rebuilt) return toolResult({ ok: false, diagnostics: [{
        code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: "This session cannot rebuild a page from an authored blueprint.",
      }] });
      return apply({
        type: "setStyleCommitment",
        style: snapshot.style,
        artistry: rebuilt.artistry,
        nodes: rebuilt.nodes,
      });
    },
  };
  const getDocument: AgentTool<typeof emptySchema> = {
    name: "getDocument",
    label: "Read page document",
    description: "Read the current validated PageDocument before making targeted changes.",
    parameters: emptySchema,
    execute: async () => ({
      content: [{ type: "text", text: JSON.stringify(session.snapshot(), null, 2) }],
      details: { operationCount: session.operationCount },
    }),
  };
  const getCatalog: AgentTool<typeof emptySchema> = {
    name: "getCatalog",
    label: "Read compatible catalog",
    description: "Read only the components, variants, schemas, and examples retrieved for this intent and archetype.",
    parameters: emptySchema,
    execute: async () => ({
      content: [{ type: "text", text: JSON.stringify({
        ...retrieval,
        artistry: getArchetypeProfile(retrieval.archetypeId)?.registers.find((candidate) => candidate.id === session.snapshot().style.registerId)?.artistry,
        registerShortlist: options.registerShortlist?.map((candidate) => ({ id: candidate.register.id, label: candidate.register.label, score: candidate.score, reasons: candidate.reasons, defaults: candidate.register.defaults, allowedAxes: candidate.register.allowedAxes, mediaRecipe: candidate.register.mediaRecipe })),
        approvedEscapeHatches: [],
        availableAssets: assetRegistry,
      }, null, 2) }],
      details: { catalogDigest: retrieval.catalogDigest },
    }),
  };
  const generate = async (request: CreativeAssetRequest) => {
    if (!options.creativeAssetGenerator) throw new Error("The v7 creative asset generator is unavailable.");
    const generated = await options.creativeAssetGenerator.generate(request);
    // Capability implementations may carry renderer-only bytes. Project to the bounded author view
    // before registration or tool return so raw SVG/data URLs never enter model context.
    const asset: AvailableAuthoringAsset = {
      id: generated.id,
      kind: generated.kind,
      description: generated.description,
      altRequired: generated.altRequired,
      ...(generated.lifecycle ? { lifecycle: generated.lifecycle } : {}),
      ...(generated.semantics ? { semantics: generated.semantics } : {}),
    };
    if (assetRegistry.some((candidate) => candidate.id === asset.id)) {
      return {
        content: [{ type: "text" as const, text: `reused — registered asset id ${asset.id}` }],
        details: { asset },
      };
    }
    assetRegistry.push(asset);
    return {
      content: [{ type: "text" as const, text: `created — registered asset id ${asset.id}; bind it to a compatible semantic asset slot with bindAsset` }],
      details: { asset },
    };
  };
  const creativeTools: AgentTool<any>[] = [];
  if (options.creativeAssetGenerator) {
    const focalCapabilities = new Set<DavinciBenchCapability>([
      "generate_cinemagraph", "add_screen_fx", "add_lens", "add_mirror_hero", "add_interactive_character",
    ]);
    const usedFocalCapabilities = new Set<DavinciBenchCapability>();
    const capabilityTool = (
      capability: DavinciBenchCapability,
      label: string,
      description: string,
      parameters: typeof creativeAssetSchema | typeof screenFxSchema = creativeAssetSchema,
    ): AgentTool<any> => ({
      name: capability,
      label,
      description: `${description} Returns a bounded registered asset id; raw HTML, JavaScript, provider payloads, and SVG markup are never exposed.`,
      parameters,
      execute: async (_id: string, input: unknown) => {
        const rawArgs = input as Static<typeof creativeAssetSchema> & { effect?: CreativeAssetRequest["effect"] };
        if (focalCapabilities.has(capability) && usedFocalCapabilities.has(capability)) {
          return toolResult({ ok: false, diagnostics: [{
            code: "V7_OPERATION_REJECTED",
            severity: "error",
            owner: "author",
            message: `${capability} is limited to one focal use per page.`,
          }] });
        }
        const result = await generate({ capability, subject: rawArgs.subject, alt: rawArgs.alt, ...(rawArgs.effect ? { effect: rawArgs.effect } : {}) });
        if (focalCapabilities.has(capability)) usedFocalCapabilities.add(capability);
        return result;
      },
    });
    creativeTools.push(
      capabilityTool("generate_illustration", "Generate governed illustration", "Create identity-token-driven vector or raster illustration."),
      capabilityTool("generate_cinemagraph", "Generate governed cinemagraph", "Create a reduced-motion-safe focal loop with a static fallback."),
      capabilityTool("generate_ascii_motion", "Generate governed ASCII motion", "Create a typographic motion field with a complete still state."),
      capabilityTool("generate_ascii_art", "Generate governed ASCII art", "Create a static typographic image."),
      capabilityTool("add_screen_fx", "Add governed screen effect", "Create a bounded screen treatment without mutating arbitrary CSS.", screenFxSchema),
      capabilityTool("add_lens", "Add governed lens scene", "Create a safe native lens-style focal asset."),
      capabilityTool("add_mirror_hero", "Add governed mirror hero", "Create a safe mirrored hero visual with deterministic fallback."),
      capabilityTool("add_interactive_character", "Add governed character", "Create a semantic character visual; unsafe Bench HTML is replaced by a native fallback."),
    );
  }
  return {
    session,
    tools: [getDocument, getCatalog, commitStyleChoice, ...creativeTools, setArtistryIntent, addNode, setProps, setPropsBatch, replaceNode, moveNode, setPlacement, setVariant, bindAsset, commitBlueprint],
  };
}

export interface AuthoringToolEvent {
  toolCallId: string;
  toolName: string;
  args: unknown;
}

export interface AuthoringRunContext {
  systemPrompt: string;
  userTurn: string;
  tools: AgentTool<any>[];
  maxToolCalls: number;
  meter?: JobCostMeter;
  onToolStart?: (event: AuthoringToolEvent) => void;
}

export interface AuthoringRunResult {
  summary: string;
  toolCalls: Array<{ name: string; args: unknown }>;
}

export type RunAuthoringAgent = (context: AuthoringRunContext) => Promise<AuthoringRunResult>;

export class GovernedOpeningToolState {
  #styleCommitted = false;
  #substantiveMutationAccepted = false;

  nextRequiredTool(): "commitStyleChoice" | "setProps" | undefined {
    return !this.#styleCommitted
      ? "commitStyleChoice"
      : !this.#substantiveMutationAccepted
        ? "setProps"
        : undefined;
  }

  observe(toolName: string, result: unknown, isError: boolean): void {
    const accepted = !isError && (result as { details?: { accepted?: boolean } } | undefined)?.details?.accepted === true;
    if (accepted && toolName === "commitStyleChoice") this.#styleCommitted = true;
    if (accepted && ["setProps", "setPropsBatch", "addNode", "replaceNode", "moveNode", "bindAsset", "setArtistryIntent"].includes(toolName)) {
      this.#substantiveMutationAccepted = true;
    }
  }
}

export function selectAuthoringPhaseTools<T extends { name: string }>(
  allTools: readonly T[],
  requiredTool: "commitStyleChoice" | "setProps" | undefined,
): T[] {
  if (!requiredTool) return [...allTools];
  const selected = allTools.filter((tool) => tool.name === requiredTool);
  if (selected.length !== 1) {
    throw new Error(`Governed authoring tool ${requiredTool} is not uniquely present in the tool catalog.`);
  }
  return selected;
}

export function shouldForceGovernedOpeningTools(
  provider: string,
  api: string,
  tools: readonly { name: string }[],
): boolean {
  return provider === "xai" && api === "openai-completions" &&
    tools.some((tool) => tool.name === "commitStyleChoice") &&
    tools.some((tool) => tool.name === "setProps");
}

export function isRetryableAuthoringTransportFailure(
  provider: string,
  promptError: unknown,
  lastAssistant?: { stopReason?: string; errorMessage?: string },
): boolean {
  if (provider !== "xai") return false;
  const detail = promptError instanceof Error
    ? promptError.message
    : lastAssistant?.errorMessage ?? "";
  return (promptError !== undefined || lastAssistant?.stopReason === "error") &&
    (/connection error/i.test(detail) ||
      /required function .+ is not present in the provided tools/i.test(detail));
}

export function isMissingForcedAuthoringToolFailure(error: unknown): boolean {
  const detail = error instanceof Error ? error.message : String(error ?? "");
  return /required function .+ is not present in the provided tools/i.test(detail);
}

export const runDefaultAuthoringAgent: RunAuthoringAgent = async (context) => {
  const model = getAsaModel("generation");
  const apiKey = getAsaApiKey("generation");
  const calls: Array<{ name: string; args: unknown }> = [];
  const openingTools = new GovernedOpeningToolState();
  // Only fresh-document authoring exposes commitStyleChoice. Evidence-targeted repair starts from an
  // already committed document and deliberately omits that tool, so it must retain its restricted set.
  const forceGovernedOpeningTools = shouldForceGovernedOpeningTools(model.provider, model.api, context.tools);
  let enableGovernedOpeningToolChoice = forceGovernedOpeningTools;
  const providerTools = (): AgentTool<any>[] => selectAuthoringPhaseTools(
    context.tools,
    forceGovernedOpeningTools ? openingTools.nextRequiredTool() : undefined,
  );
  const agent = new Agent({
    initialState: {
      systemPrompt: context.systemPrompt,
      model,
      tools: providerTools() as never,
      thinkingLevel: model.reasoning ? "low" : "off",
    },
    ...(apiKey ? { getApiKey: () => apiKey } : {}),
    ...(forceGovernedOpeningTools ? {
      streamFn: (activeModel, activeContext, options) => {
        context.meter?.assertCanStartCall();
        const requiredTool = enableGovernedOpeningToolChoice ? openingTools.nextRequiredTool() : undefined;
        return streamSimple(activeModel, activeContext, {
          ...options,
          ...(requiredTool ? { toolChoice: { type: "function", function: { name: requiredTool } } } : {}),
        } as never);
      },
      afterToolCall: async ({ toolCall, result, isError }) => {
        openingTools.observe(toolCall.name, result, isError);
        // The current loop advances through prepareNextTurnWithContext below. Keep Agent state aligned
        // as well so a bounded recovery prompt resumes with the correct phase tool set.
        agent.state.tools = providerTools() as never;
        return undefined;
      },
      prepareNextTurnWithContext: ({ context: activeContext }) => ({
        context: { ...activeContext, tools: providerTools() as never },
      }),
    } : {}),
    toolExecution: "sequential",
  });
  let budgetHit = false;
  agent.subscribe((event) => {
    if (event.type !== "tool_execution_start") return;
    calls.push({ name: event.toolName, args: event.args });
    context.onToolStart?.({ toolCallId: event.toolCallId, toolName: event.toolName, args: event.args });
    if (calls.length > context.maxToolCalls) {
      budgetHit = true;
      agent.abort();
    }
  });
  type AuthoringAssistantMessage = {
    role: string;
    content: Array<{ type: string; text?: string }>;
    stopReason?: string;
    errorMessage?: string;
  };
  const messages = (): AuthoringAssistantMessage[] =>
    agent.state.messages as unknown as AuthoringAssistantMessage[];
  const lastAssistant = (): AuthoringAssistantMessage | undefined =>
    [...messages()].reverse().find((message) => message.role === "assistant");
  let promptError: unknown;
  try {
    await agent.prompt(context.userTurn);
  } catch (error) {
    promptError = error;
  }
  const firstFailure = promptError ?? lastAssistant()?.errorMessage;
  if (isRetryableAuthoringTransportFailure(model.provider, promptError, lastAssistant())) {
    if (isMissingForcedAuthoringToolFailure(firstFailure)) enableGovernedOpeningToolChoice = false;
    promptError = undefined;
    try {
      await agent.prompt(
        "The provider connection dropped after the accepted operations already present in this session. " +
        "Continue from the durable in-memory document, satisfy any remaining requirements, and finish with a short summary. " +
        "Do not repeat accepted edits.",
      );
    } catch (error) {
      promptError = error;
    }
  }
  context.meter?.recordMessages("generation", model.id, agent.state.messages);
  const callBreakdown = [...calls.reduce((counts, call) => counts.set(call.name, (counts.get(call.name) ?? 0) + 1), new Map<string, number>())]
    .map(([name, count]) => `${name}=${count}`).join(", ");
  if (budgetHit) throw new Error(`Schema authoring exceeded its ${context.maxToolCalls}-call budget (${callBreakdown || "no recorded tools"}).`);
  if (promptError) throw promptError;
  const last = lastAssistant();
  if (last?.stopReason === "error" || last?.stopReason === "aborted") {
    throw new Error(
      `Schema authoring provider ${last.stopReason} after ${calls.length} accepted tool call(s)` +
      `${callBreakdown ? ` (${callBreakdown})` : ""}: ` +
      `${last.errorMessage || "No provider error detail was returned."}`,
    );
  }
  const summary = (last?.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? "").join("").trim();
  return { summary, toolCalls: calls };
};

export interface AuthorPageOptions {
  prompt: string;
  intent: IntentPlan;
  identity: PageIdentityRef;
  initialDocument?: PageDocument;
  styleIntent?: StyleIntent;
  priorRegisterSelections?: Readonly<Record<string, number>>;
  styleSelectionMode?: "bias" | "lock";
  styleSelectionSource?: PageStyleCommitment["selectionSource"];
  assets?: readonly AvailableAuthoringAsset[];
  maxToolCalls?: number;
  meter?: JobCostMeter;
  onToolStart?: (event: AuthoringToolEvent) => void;
  /** Governed creative surface; generated bytes remain outside model context. */
  creativeAssetGenerator?: CreativeAssetGenerator;
  /** Calibration-only, machine-checkable requirements that the deterministic seed must not satisfy. */
  authorshipRequirements?: readonly V7AuthorshipRequirement[];
}

export interface AuthoredPageResult {
  document: PageDocument;
  intent: IntentPlan;
  retrieval: CatalogRetrievalResult;
  summary: string;
  toolCalls: Array<{ name: string; args: unknown }>;
  diagnostics: Diagnostic[];
  authorship: V7AuthorshipEvidence;
  styleSelectionEvidence: {
    fallbackRegisterId: string;
    committedRegisterId: string;
    shortlist: Array<{ registerId: string; score: number; reasons: readonly string[] }>;
  };
}

function promptForAuthoring(
  intent: IntentPlan,
  retrieval: CatalogRetrievalResult,
  shortlist: readonly RegisterScore[],
  authorshipRequirements: readonly V7AuthorshipRequirement[] = [],
): string {
  const profile = getArchetypeProfile(retrieval.archetypeId);
  const operationalGuidance = retrieval.archetypeId === "brutalist-maximalist"
    ? [
        "Treat the whole page as one continuous indexed proof sheet; do not leave Hero, FeatureGrid, CTA, or Footer as disconnected landing-page blocks.",
        "Create density with adjacent numbered cells, timestamps, short facts, and structural rules—not verbose paragraphs or empty fields.",
        "Keep Hero copy terse enough that the FeatureGrid heading and at least one ruled ledger row enter the 390×844 narrow viewport.",
        "On narrow, preserve the ledger as a compact table/recomposition. Do not merely stack a metric card above an off-screen feature list.",
      ]
    : [];
  const catalog = retrieval.candidates.map((candidate) => ({
    component: candidate.component,
    version: candidate.version,
    description: candidate.description,
    variants: candidate.variants,
    defaultVariant: candidate.defaultVariant,
    propsSchema: candidate.propsSchema,
    assetSlots: candidate.assetSlots,
    // A container is unusable without its slot keys — `addNode` addresses children by slot name, and
    // the name exists nowhere else in the surface. Omitted, the component is retrievable but unfillable.
    ...(Object.keys(candidate.slots).length > 0 ? { slots: candidate.slots } : {}),
    examples: candidate.examples,
  }));
  return `You are ASA v7's schema author. You compose a valid PageDocument using only the provided tools.

Rules:
- Never emit or request HTML, CSS, JavaScript, imports, framework nodes, or raw asset URLs.
- Your first mutating tool call must be commitStyleChoice using one register from the shortlist.
- Read the current document before targeted edits.
- Every mutation is transactional and may be rejected; correct the arguments instead of bypassing validation.
- Use only retrieved components, allowed variants, declared props, and registered asset ids.
- Preserve stable node ids when changing content. Use replaceNode only for a real semantic replacement.
- The generated seed already carries the selected register's governed topology and component recipes. Author its content with setProps; do not use replaceNode merely to restyle, re-variant, or recompose that seed. Each of those has its own operation: setProps for content, setVariant for a section's internal grammar, and moveNode/setPlacement/Field for the spine.
- A variant is how a section is built, not how it is painted: it decides whether a FeatureGrid reads as equal cards or a ruled index, whether a Hero splits or stacks. Changing one where the register permits it is the cheapest way to stop a page sharing its family's skeleton.
- After the required first setProps edit, prefer one setPropsBatch call for 2–8 remaining independent seed-node content edits. It is atomic, and every contained update still consumes one operation from the budget.
- Treat artistry as a release concern: commit one governed signature move and cite the nodes that visibly carry it.
- Make the selected archetype visible through composition, hierarchy, and responsive behavior—not merely palette, borders, or type choice.
- Never copy request-language into the page. Phrases such as "create a marketing site" are instructions, not product copy.
- Avoid generic equal-card feature grids unless the archetype recipe explicitly requires one. Use the variant's structural hierarchy.
- Never invent an escape-hatch capability. It must come from the approved catalog and retain a governed fallback.
- Do not invent product facts. Use the intent plan's facts or neutral copy.
- Satisfy every explicit acceptance requirement through a substantive document edit; do not merely mention it in your summary.
- Finish with a short summary after the document expresses the intent.

Intent plan:
${JSON.stringify(intent, null, 2)}

Explicit acceptance requirements:
${JSON.stringify(authorshipRequirements, null, 2)}

Register shortlist:
${JSON.stringify(shortlist.map((candidate) => ({ id: candidate.register.id, label: candidate.register.label, description: candidate.register.description, score: candidate.score, reasons: candidate.reasons, defaults: candidate.register.defaults, allowedAxes: candidate.register.allowedAxes, layout: candidate.register.layout, mediaRecipe: candidate.register.mediaRecipe, skills: candidate.register.skillRefs, artistry: candidate.register.artistry, verifierRubric: candidate.register.verifierRubric })), null, 2)}

Compatible catalog (lock ${retrieval.catalogDigest}):
${JSON.stringify(catalog, null, 2)}

Required artistry policy:
${JSON.stringify({
    description: profile?.description,
    constraints: profile?.constraints,
    voice: profile?.voice,
    artistry: profile?.artistry,
    verifierRubric: profile?.verifierRubric,
    operationalGuidance,
  }, null, 2)}`;
}

export async function authorPageDocument(
  options: AuthorPageOptions,
  deps: { runAgent?: RunAuthoringAgent } = {},
): Promise<AuthoredPageResult> {
  const checkedIntent = validateIntentPlan(options.intent);
  if (!checkedIntent.ok || !checkedIntent.value) throw new Error(`Invalid v7 intent: ${checkedIntent.diagnostics.map((item) => item.message).join("; ")}`);
  const profile = getArchetypeProfile(options.identity.archetypeId);
  if (!profile) throw new Error(`No v7 archetype profile exists for ${options.identity.archetypeId}.`);
  let shortlist = options.initialDocument
    ? [{ register: profile.registers.find((candidate) => candidate.id === options.initialDocument!.style.registerId) ?? profile.registers[0]!, score: 1, reasons: ["existing-document"] }]
    : shortlistRegisters(profile.registers, options.prompt, options.intent.pageKind, options.styleIntent, options.priorRegisterSelections);
  if (!options.initialDocument && options.styleSelectionMode === "lock" && options.styleIntent?.registerId) {
    const locked = profile.registers.find((candidate) => candidate.id === options.styleIntent!.registerId);
    if (!locked) throw new Error(`Register ${options.styleIntent.registerId} cannot be locked for ${profile.archetypeId}.`);
    shortlist = [{ register: locked, score: 1, reasons: ["governed-lock"] }];
  }
  const fallbackRegister = shortlist[0]?.register;
  if (!fallbackRegister) throw new Error(`No compatible v7 register exists for ${options.identity.archetypeId}/${options.intent.pageKind}.`);
  const fallbackStyle = options.initialDocument?.style ?? resolveStyleCommitment(
    fallbackRegister,
    options.styleIntent?.axes,
    options.styleSelectionSource ?? (options.styleIntent?.registerId ? "bias" : "auto"),
  );
  const retrieval = retrieveCatalogForIntent(options.intent, options.identity.archetypeId, { registerId: fallbackRegister.id });
  if (retrieval.uncoveredSections.length > 0) {
    throw new Error(`The v7 catalog does not cover intent sections: ${retrieval.uncoveredSections.join(", ")}`);
  }
  const initial = options.initialDocument ?? createPageSeedDocument(options.intent, options.identity, fallbackStyle);
  if (initial.identity.archetypeId !== options.identity.archetypeId || initial.identity.designSystemId !== options.identity.designSystemId) {
    throw new Error("Initial PageDocument identity does not match the requested authoring identity.");
  }
  const maxToolCalls = Math.max(1, Math.min(64, options.maxToolCalls ?? 24));
  const session = new AuthoringSession(initial, maxToolCalls, !options.initialDocument);
  const bundle = createAuthoringTools(session, retrieval, options.assets ?? [], {
    ...(options.creativeAssetGenerator ? { creativeAssetGenerator: options.creativeAssetGenerator } : {}),
    registerShortlist: shortlist,
    ...(!options.initialDocument ? {
      seedForStyle: (style: PageStyleCommitment) => createPageSeedDocument(options.intent, options.identity, style),
      seedForBlueprint: (style: PageStyleCommitment, blueprint: readonly string[]) =>
        createPageSeedDocument(options.intent, options.identity, style, blueprint),
    } : {}),
  });
  const run = deps.runAgent ?? runDefaultAuthoringAgent;
  const result = await run({
    systemPrompt: promptForAuthoring(options.intent, retrieval, shortlist, options.authorshipRequirements),
    userTurn: options.prompt,
    tools: bundle.tools,
    maxToolCalls,
    ...(options.meter ? { meter: options.meter } : {}),
    ...(options.onToolStart ? { onToolStart: options.onToolStart } : {}),
  });
  const document = session.snapshot();
  const compiled = compilePageDocument(document);
  if (!compiled.ok) throw new Error(`Authoring ended with an invalid document: ${compiled.diagnostics.map((item) => item.message).join("; ")}`);
  const history = session.history();
  const authorship = buildV7AuthorshipEvidence({
    initialDocument: session.initialSnapshot(),
    committedBaseline: session.authorshipBaseline(),
    finalDocument: document,
    baselineKind: options.initialDocument ? "existing-document" : "generated-seed",
    styleCommitRequired: !options.initialDocument,
    styleCommitSequence: session.styleCommitSequence,
    acceptedOperations: history.map((entry) => entry.operation),
    ...(options.authorshipRequirements ? { requirements: options.authorshipRequirements } : {}),
  });
  return {
    document,
    intent: options.intent,
    retrieval,
    summary: result.summary || `Applied ${session.operationCount} validated authoring operation${session.operationCount === 1 ? "" : "s"}.`,
    toolCalls: result.toolCalls,
    diagnostics: compiled.diagnostics,
    authorship,
    styleSelectionEvidence: {
      fallbackRegisterId: fallbackRegister.id,
      committedRegisterId: document.style.registerId,
      shortlist: shortlist.map((candidate) => ({ registerId: candidate.register.id, score: candidate.score, reasons: [...candidate.reasons] })),
    },
  };
}
