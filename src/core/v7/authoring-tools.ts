import type { AgentTool } from "@earendil-works/pi-agent-core";
import { Type, type Static, type TSchema } from "@sinclair/typebox";
import type { ArtistryIntent, ContentObligation, DavinciBenchCapability, Diagnostic, PageDocument, PageNode, PageStyleCommitment, StyleAxisPreferences, V7MediaLifecycle, V7MediaSemantics } from "./contracts.js";
import { anchorSlug } from "./anchors.js";
import type { AuthoringOperation, AuthoringOperationResult } from "./authoring-operations.js";
import { AuthoringSession } from "./authoring-state.js";
import { ContentObligationSchema } from "./schemas.js";
import { documentAnchorState } from "./compiler.js";
import type { CatalogRetrievalResult } from "./retrieval.js";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { resolveColumnShares } from "./compiler.js";
import { copyBudgetsFor, documentCopyBudgets } from "./copy-budgets.js";
import { supportedMarkAxes } from "./marks.js";
import { V7_STAGE_DEPTHS, V7_STAGE_HOLDS, V7_STAGE_MAX_REGIONS, V7_STAGE_MIN_REGION_NODES } from "./stage.js";
import { getArchetypeProfile, getArchetypeRegister } from "./profiles.js";
import { getV7AssetSlotPolicy } from "./asset-policy.js";
import { mediaCompatibilityError } from "./media-choreography.js";
import { createDefaultArtistryIntent } from "./artistry.js";
import { resolveStyleCommitment, type RegisterScore } from "./registers.js";
import { registerCommitmentBriefing } from "./authoring-prompt.js";
import { STYLE_AXIS_VOCABULARY, ToolId, addNodeSchema, bindAssetSchema, commitStyleChoiceSchema, creativeAssetSchema, emptySchema, everyNode, governedSetArtistryIntentSchema, governedSetMarksSchema, governedSetPlacementSchema, governedSetPropsBatchSchema, governedSetPropsSchema, governedSetVariantSchema, literalChoice, moveNodeSchema, replaceNodeSchema, screenFxSchema, setArtistryIntentSchema, setPropsSchema } from "./authoring-tool-schemas.js";

/**
 * Hand back the exact href a declared anchor produced.
 *
 * This is the half that closes the loop. Sixteen of sixteen blind authors invented anchor ids across
 * three rounds because nothing ever told them what a section could be linked to — and a guessed href
 * takes the whole transactional call down with it, silently reverting the copy it carried. An author
 * that names a section is now told the string to use, on the same channel that already carries copy
 * budgets and refusals, so it never has to guess or remember.
 */
function withAnchorEcho(
  result: ReturnType<typeof toolResult>,
  updates: readonly { nodeId: string; anchor?: string | undefined }[],
  /** The COMMITTED document. The echo is a promise the author will link against; it must be
   *  derived from what the page now renders, never from the request. r13: the args-derived echo
   *  said "#contents is now reachable" while declaredAnchors had refused the name, and the author
   *  shipped four dangling links that surfaced one revision cycle later at release. */
  snapshot: PageDocument,
): ReturnType<typeof toolResult> {
  if (!result.details.accepted) return result;
  const requested = updates.filter((update) => typeof update.anchor === "string" && update.anchor.trim());
  if (requested.length === 0) return result;
  const state = documentAnchorState(snapshot);
  const nodeById = new Map(state.flat.map((node) => [node.id, node]));
  const lines = requested.map((update) => {
    const node = nodeById.get(update.nodeId);
    const slug = anchorSlug(update.anchor!);
    if (node && slug && (state.index.get(slug) === state.renderedIdFor(node) || state.ownIdsOf(node).includes(slug))) {
      return `${update.nodeId} is now reachable as #${slug}`;
    }
    // The name was refused (conflict) or unusable (no letters/digits). Do not reject the call —
    // the r10 lesson stands, a refusal takes the batch's copy with it — but never promise a name
    // the page does not answer to. Say what happened and what to link instead.
    const conflict = state.conflicts.find((entry) => entry.nodeId === update.nodeId);
    const reason = conflict?.reason ?? "it has no letters or digits to make a name from";
    const fallback = node ? state.renderedIdFor(node) : update.nodeId;
    return `${update.nodeId} asked to be named "#${slug ?? update.anchor}", but ${reason}; the name was NOT taken. ${update.nodeId} stays reachable as #${fallback} — link with that, or name it something else`;
  }).join("; ");
  return {
    ...result,
    content: [{ type: "text" as const, text: `${result.content[0]!.text} — ${lines}. Link to these exact ids.` }],
  };
}

/** Exported for tests: the exact text a refusal sends to the model. */
export function toolResultForTest(result: AuthoringOperationResult): { content: { type: "text"; text: string }[] } {
  return toolResult(result);
}

function toolResult(result: AuthoringOperationResult) {
  // Warnings ride the accepted result. An operation can be valid and still leave the page degraded —
  // display text the container-fit cap will shrink below display scale, say — and burying that in
  // details the model never sees turns a negotiable finding into a silent override.
  const warnings = result.ok ? result.diagnostics.filter((item) => item.severity === "warning") : [];
  // Only `content` text reaches the model — pi-ai's provider serialization keeps text blocks and drops
  // `details` entirely — so anything the author needs in order to act must be IN this sentence. The
  // structured nodeId and path were therefore invisible, which is worst on the operation the prompt
  // tells authors to prefer: a setPropsBatch over six nodes reported what was wrong and never which
  // node, leaving the model to guess which update to change. The first live run re-sent
  // near-identical arguments 39 times.
  const locate = (item: Diagnostic): string =>
    item.nodeId ? ` [${item.nodeId}]` : item.path ? ` [${item.path}]` : "";
  const describe = (item: Diagnostic): string => `${item.code}${locate(item)}: ${item.message}`;
  const text = !result.ok
    ? `rejected — ${result.diagnostics.map(describe).join(" | ")}`
    : warnings.length > 0
      ? `accepted, with warnings — ${warnings.map(describe).join(" | ")}`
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
    description: "Add one complete governed component node at the page root or in a named parent slot. The operation is rejected unless the entire document still compiles. Include `anchor` to name the section for internal links; the result confirms the exact #id from the committed document.",
    parameters: addNodeSchema,
    execute: async (_id, args) => withAnchorEcho(
      await apply({ type: "addNode", ...args } as AuthoringOperation),
      [{ nodeId: (args as { node: { id: string; anchor?: string } }).node.id, anchor: (args as { node: { anchor?: string } }).node.anchor }],
      session.snapshot(),
    ),
  };
  const setProps: AgentTool<any> = {
    name: "setProps",
    label: "Set component content",
    description: "Merge or replace a node's typed props. Use only properties declared by that component's retrieved schema.",
    get parameters() { return liveSetPropsSchemas().single; },
    execute: async (_id, args) => withAnchorEcho(
      await apply({ type: "setProps", ...(args as Static<typeof setPropsSchema>) } as AuthoringOperation),
      [args as { nodeId: string; anchor?: string }],
      session.snapshot(),
    ),
  };
  const setPropsBatch: AgentTool<any> = {
    name: "setPropsBatch",
    label: "Set component content batch",
    description: "Atomically merge typed props into 2–8 existing seed nodes. Every update is validated and counts toward the operation budget; one invalid update rolls back the entire batch. Any update may carry `anchor` to name its section; the result confirms each exact #id.",
    get parameters() { return liveSetPropsSchemas().batch; },
    execute: async (_id, rawArgs) => {
      const args = rawArgs as { updates: Array<Static<typeof setPropsSchema>> };
      return withAnchorEcho(toolResult(session.applyBatch(args.updates.map((update) => ({
        type: "setProps",
        ...update,
      })) as AuthoringOperation[])), args.updates, session.snapshot());
    },
  };
  const replaceNode: AgentTool<typeof replaceNodeSchema> = {
    name: "replaceNode",
    label: "Replace component",
    description: "Replace a complete node while preserving a valid page. Supply the full replacement node. The replacement keeps the old node's anchor, placement, and marks unless you supply new ones.",
    parameters: replaceNodeSchema,
    execute: async (_id, args) => withAnchorEcho(
      await apply({ type: "replaceNode", ...args } as AuthoringOperation),
      [{ nodeId: (args as { node: { id: string; anchor?: string } }).node.id, anchor: (args as { node: { anchor?: string } }).node.anchor }],
      session.snapshot(),
    ),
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
  const setMarks: AgentTool<TSchema> = {
    name: "setMarks",
    label: "Mark a section",
    description: "Give a box its own presence at rest: edge (how its boundary is drawn), surface (how it lifts off or sinks into the page), seam (how it meets the next section), emphasis (its weight). Each axis is resolved from the identity's own tokens and interpreted by the register, so never describe a colour, a length, or a breakpoint. Axes merge across calls; \"none\" removes one.",
    // Live, like setVariant: a node added mid-session must be markable.
    get parameters() { return governedSetMarksSchema(session.snapshot()); },
    execute: async (_id, args) => apply({ type: "setMarks", ...(args as { nodeId: string; marks: never }) } as AuthoringOperation),
  };
  const setStage: AgentTool<any> = {
    name: "setStage",
    label: "Stage the spine",
    description: "Group a continuous run of page-level sections into one staged volume, so the page reads as a room rather than a column of bands. depth layers or deepens the planes (real at rest, no scripting); hold makes the run's first or last section stay while the others pass it. Each section belongs to at most one region, and the run may not skip a section. Replaces any prior stage; an empty region list returns the page to a flat stack.",
    // Live, so a region can reference a section added mid-session.
    get parameters() {
      const snapshot = session.snapshot();
      const budget = getArchetypeProfile(snapshot.identity.archetypeId)?.registers
        .find((candidate) => candidate.id === snapshot.style.registerId)?.allowedStage;
      const ids = snapshot.nodes.map((node) => node.id);
      const choice = (values: readonly string[]) => values.length === 1
        ? Type.Literal(values[0]!)
        : Type.Union(values.map((value) => Type.Literal(value)) as never);
      return Type.Object({
        stage: Type.Object({
          regions: Type.Array(Type.Object({
            id: Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" }),
            // Only this page's actual sections are offerable, so a region cannot name a node that
            // does not exist or a slot child the compiler would refuse.
            nodes: Type.Array(ids.length > 0 ? choice(ids) : Type.String(), { minItems: V7_STAGE_MIN_REGION_NODES, maxItems: 16 }),
            depth: Type.Optional(choice(budget?.depth ?? V7_STAGE_DEPTHS)),
            hold: Type.Optional(choice(budget?.hold ?? V7_STAGE_HOLDS)),
          }, { additionalProperties: false }), { maxItems: V7_STAGE_MAX_REGIONS }),
        }, { additionalProperties: false }),
      }, { additionalProperties: false });
    },
    execute: async (_id, args) => apply({ type: "setStage", ...(args as { stage: never }) } as AuthoringOperation),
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
  const setContentInventory: AgentTool<any> = {
    name: "setContentInventory",
    label: "Declare content obligations",
    description: "Declare the facts the page owes its visitors — every concrete number, name, date, and offer the brief states — and where each is paid. Each obligation names a node id that carries the fact (its mustInclude literals must appear in that node's OWN copy at release — own props only, never slot children's: a container such as a Stack holds no copy of its own and is not paid by what its children say, so point coverage at the exact child that carries the words) or declines with a reason a reviewer can weigh. Set kind:\"artifact\" when the brief promises a THING rather than a fact — a floor map, a timetable, lending figures, live status. An artifact debt is not paid by copy that names it: the covering node must be a component that renders evidence (DataLedger, Diagram, StatBand, DataFigure, TelemetryRail, Gallery, MediaSection) and must carry a real payload, so a two-column table of restated brief phrases will not settle it. Every artifact obligation also declares provenance: \"brief\" when its numbers and names trace to the brief (the audit holds it to that), or \"illustrative\" when the substance is invented scaffold — legitimate for a comp, and the declaration is what keeps it honest. Replaces any prior inventory.",
    parameters: Type.Object(
      { obligations: Type.Array(ContentObligationSchema, { minItems: 1, maxItems: 32 }) },
      { additionalProperties: false },
    ),
    execute: async (_id, rawArgs) => {
      const args = rawArgs as { obligations: ContentObligation[] };
      return apply({ type: "setContentInventory", obligations: args.obligations });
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
      const committed = await apply({
        type: "setStyleCommitment",
        style,
        artistry: registerSeed?.artistry ?? createDefaultArtistryIntent(snapshot.identity.archetypeId, snapshot.nodes, selected.id),
        ...(registerSeed ? { nodes: registerSeed.nodes } : {}),
      });
      // Commitment is the moment the register stops being a candidate, so it is the moment its full
      // grammar and its composition manual are worth their tokens. A rejected commitment gets neither.
      if (!committed.details.accepted) return committed;
      return {
        ...committed,
        content: [{ type: "text" as const, text: `${committed.content[0]!.text}${registerCommitmentBriefing(selected)}` }],
      };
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
    execute: async () => {
      const snapshot = session.snapshot();
      // Budgets ride along at each node's ACTUAL column share, so narrowing a Field visibly tightens
      // what its display slots can hold before the next edit is written.
      const copyBudgets = documentCopyBudgets(snapshot.nodes, resolveColumnShares(snapshot.nodes));
      return {
        content: [{ type: "text", text: JSON.stringify({ ...snapshot, copyBudgets }, null, 2) }],
        details: { operationCount: session.operationCount },
      };
    },
  };
  const getCatalog: AgentTool<typeof emptySchema> = {
    name: "getCatalog",
    label: "Read compatible catalog",
    description: "Read only the components, variants, schemas, and examples retrieved for this intent and archetype.",
    parameters: emptySchema,
    execute: async () => ({
      content: [{ type: "text", text: JSON.stringify({
        ...retrieval,
        copyBudgets: Object.fromEntries(
          retrieval.candidates
            .map((candidate) => [candidate.component, copyBudgetsFor(candidate.component)] as const)
            .filter(([, budgets]) => budgets.length > 0),
        ),
        // Marks travel as an affordance beside copy budgets: which axes each retrieved component can
        // express, and the register's ceiling for each. setMarks's own schema enforces both — this is
        // so the author can plan a composition before spending an operation discovering the limits.
        marks: {
          supportedByComponent: Object.fromEntries(
            retrieval.candidates.map((candidate) => [candidate.component, supportedMarkAxes(candidate.component)] as const),
          ),
          registerBudget: getArchetypeProfile(retrieval.archetypeId)?.registers
            .find((candidate) => candidate.id === session.snapshot().style.registerId)?.allowedMarks,
        },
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
    tools: [getDocument, getCatalog, commitStyleChoice, ...creativeTools, setArtistryIntent, setContentInventory, addNode, setProps, setPropsBatch, replaceNode, moveNode, setPlacement, setMarks, setStage, setVariant, bindAsset, commitBlueprint],
  };
}
