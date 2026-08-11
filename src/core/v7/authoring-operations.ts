import type { ArtistryIntent, AssetBinding, ContentObligation, Diagnostic, PageDocument, PageNode, PageProps,
  PageStyleCommitment, V7Placement,
} from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import { V7_MARK_AXES, type V7NodeMarks } from "./marks.js";
import type { V7StageGeometry } from "./stage.js";
import type { V7NodeComposition } from "./composition.js";

export type AuthoringOperation =
  | { type: "addNode"; node: PageNode; parentId?: string; slot?: string; index?: number }
  | { type: "setProps"; nodeId: string; props: PageProps; mode?: "merge" | "replace"; anchor?: string }
  | { type: "replaceNode"; nodeId: string; node: PageNode }
  | { type: "moveNode"; nodeId: string; parentId?: string; slot?: string; index?: number }
  | { type: "bindAsset"; nodeId: string; slot: string; binding: AssetBinding }
  | { type: "setStyleCommitment"; style: PageStyleCommitment; artistry: ArtistryIntent; nodes?: PageNode[] }
  | { type: "setPlacement"; nodeId: string; placement: V7Placement }
  | { type: "setMarks"; nodeId: string; marks: V7NodeMarks }
  | { type: "setVariant"; nodeId: string; variant: string }
  | { type: "setArtistryIntent"; artistry: ArtistryIntent }
  | { type: "setContentInventory"; obligations: ContentObligation[] }
  | { type: "setStage"; stage: V7StageGeometry }
  | { type: "setComposition"; nodeId: string; composition: V7NodeComposition | null };

export interface AuthoringOperationResult {
  ok: boolean;
  document?: PageDocument;
  diagnostics: Diagnostic[];
}

export type AuthoringValidationMode = "complete" | "draft";

/**
 * Relationships that are safe to leave temporarily unresolved inside an isolated transaction.
 * Schema bounds, sanitizer/CSP rules, executable-content bans, catalog/capability checks, node
 * identity, and resource ceilings are deliberately absent and therefore still fail immediately.
 */
const DRAFT_DEFERRED_CODES = new Set<Diagnostic["code"]>([
  "V7_CONTENT_ANCHOR_UNRESOLVED",
  "V7_CONTENT_OBLIGATION_UNPAID",
  "V7_CONTENT_OBLIGATION_UNBUILT",
  "V7_CONTENT_PROVENANCE_UNDECLARED",
  "V7_CONTENT_OBLIGATION_UNKNOWN_NODE",
  "V7_ASSET_SLOT_REQUIRED",
  "V7_SLOT_CARDINALITY",
  "V7_ARTISTRY_INTENT_INVALID",
  "V7_DISTINCTIVENESS_GATE_FAILED",
  "V7_STAGE_NODE_UNKNOWN",
  "V7_STAGE_NODE_NOT_TOP_LEVEL",
  "V7_CHOREO_TARGET_UNKNOWN",
  "V7_CHOREO_TRIGGER_UNKNOWN_REGION",
]);

interface NodeLocation {
  node: PageNode;
  container: PageNode[];
  index: number;
  parent?: PageNode;
  slot?: string;
}

function cloneDocument(document: PageDocument): PageDocument {
  return structuredClone(document);
}

function findNode(document: PageDocument, nodeId: string): NodeLocation | undefined {
  const visit = (container: PageNode[], parent?: PageNode, slot?: string): NodeLocation | undefined => {
    for (let index = 0; index < container.length; index++) {
      const node = container[index]!;
      if (node.id === nodeId) return { node, container, index, ...(parent ? { parent } : {}), ...(slot ? { slot } : {}) };
      for (const [childSlot, children] of Object.entries(node.slots ?? {})) {
        const found = visit(children, node, childSlot);
        if (found) return found;
      }
    }
    return undefined;
  };
  return visit(document.nodes);
}

function subtreeIds(node: PageNode): Set<string> {
  const ids = new Set<string>();
  const visit = (current: PageNode): void => {
    ids.add(current.id);
    for (const children of Object.values(current.slots ?? {})) children.forEach(visit);
  };
  visit(node);
  return ids;
}

function authorDiagnostic(
  code: Diagnostic["code"],
  message: string,
  nodeId?: string,
  path?: string,
): AuthoringOperationResult {
  return {
    ok: false,
    diagnostics: [{
      code,
      severity: "error",
      owner: "author",
      message,
      ...(nodeId ? { nodeId } : {}),
      ...(path ? { path } : {}),
    }],
  };
}

function targetContainer(
  document: PageDocument,
  parentId: string | undefined,
  slot: string | undefined,
): { container: PageNode[]; parent?: PageNode } | AuthoringOperationResult {
  if (!parentId && slot) return authorDiagnostic("V7_OPERATION_TARGET_INVALID", "A slot requires a parentId.");
  if (!parentId) return { container: document.nodes };
  if (!slot) return authorDiagnostic("V7_OPERATION_TARGET_INVALID", "A nested target requires a slot name.", parentId);
  const parent = findNode(document, parentId)?.node;
  if (!parent) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Target parent "${parentId}" was not found.`, parentId);
  parent.slots ??= {};
  parent.slots[slot] ??= [];
  return { container: parent.slots[slot]!, parent };
}

function insertAt(container: PageNode[], node: PageNode, index: number | undefined): AuthoringOperationResult | undefined {
  const targetIndex = index ?? container.length;
  if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex > container.length) {
    return authorDiagnostic(
      "V7_OPERATION_TARGET_INVALID",
      `Insertion index ${String(index)} is outside 0–${container.length}.`,
      node.id,
    );
  }
  container.splice(targetIndex, 0, node);
  return undefined;
}

/**
 * A bare `#` is an absence, not a destination.
 *
 * The first live run degraded a seed navbar's working `#system` and `#start` links to `"#"` — the
 * placeholder every web author types when a target is undecided — and the compiler refused the call
 * as a dead end. That refusal was correct about the page and wrong about the author: it also
 * discarded the real copy travelling in the same transactional call, and the model then re-sent the
 * identical arguments until its budget was gone.
 *
 * Detection was never the problem; refusing was. An undecided link means "leave it", so a `#` written
 * over a link that already had a target keeps the target, and the author is told. A `#` with nothing
 * behind it is still a dead end and still refused, because there is nothing to preserve.
 */
function retainDecidedHrefs(previous: unknown, next: unknown, kept: string[]): unknown {
  if (Array.isArray(next)) {
    const before = Array.isArray(previous) ? previous : [];
    return next.map((item, index) => retainDecidedHrefs(before[index], item, kept));
  }
  if (!next || typeof next !== "object") return next;
  const before = (previous && typeof previous === "object" ? previous : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(next as Record<string, unknown>)) {
    if (key === "href" && value === "#" && typeof before[key] === "string" && before[key] !== "#") {
      // Only when this link is still the SAME link. Matching by position alone would hand a brand-new
      // entry its neighbour's destination — rewriting [System, Start] as [Issue, Lead, Index] would
      // silently point "Issue" at #system. A wrong link reaches a reader; a refusal only reaches the
      // author, so the ambiguous case stays refused.
      const nextLabel = (next as Record<string, unknown>)["label"];
      const sameLink = nextLabel === undefined || nextLabel === before["label"];
      if (sameLink) {
        out[key] = before[key];
        kept.push(before[key] as string);
        continue;
      }
    }
    out[key] = retainDecidedHrefs(before[key], value, kept);
  }
  return out;
}

function validateMutation(document: PageDocument, validationMode: AuthoringValidationMode): AuthoringOperationResult {
  // Obligations report rather than enforce here: a debt declared before the copy that pays it
  // exists must not wedge the session (two outstanding debts can never be paid one transactional
  // operation at a time). Release compilation enforces.
  //
  // Internal links are the same shape a third time: an r10 author split one batch into four purely
  // so every anchor a later call referenced was already committed. Release compilation still enforces,
  // so a link that never gets its section cannot ship.
  //
  // Staged motion is the same shape and cost round 9 a measurable result: depth and the mark that
  // reads it are two declarations, so under enforce whichever is made first is refused and gone. An
  // author staged a legal three-plane region and still ended with no parallax, having marked first.
  // The composition it arrived at was valid; only the order it arrived in was not.
  // diagramLabelGate joins the report set for the r10 batch reason alone — a Diagram's geometry is
  // one call, but an enforced refusal rolls back the unrelated edits the same batch carried, and
  // the end-of-loop and release compiles enforce it with defaults.
  const compiled = compilePageDocument(document, { contentObligationGate: "report", stagedMotionGate: "report", internalAnchorGate: "report", diagramLabelGate: "report" });
  if (compiled.ok) return { ok: true, document, diagnostics: compiled.diagnostics };
  const diagnostics = compiled.diagnostics.map((item) => ({ ...item, owner: item.owner === "document" ? "author" as const : item.owner }));
  if (validationMode === "draft" && diagnostics.filter((item) => item.severity === "error").every((item) => DRAFT_DEFERRED_CODES.has(item.code))) {
    return { ok: true, document, diagnostics: diagnostics.map((item) => item.severity === "error"
      ? { ...item, severity: "warning" as const, message: `Draft incomplete: ${item.message}` }
      : item) };
  }
  return { ok: false, diagnostics };
}

/** Apply one immutable, transactional operation. Invalid mutations never escape as committed state. */
export function applyAuthoringOperation(
  document: PageDocument,
  operation: AuthoringOperation,
  options: { validationMode?: AuthoringValidationMode } = {},
): AuthoringOperationResult {
  const next = cloneDocument(document);
  const keptHrefs: string[] = [];

  switch (operation.type) {
    case "addNode": {
      const target = targetContainer(next, operation.parentId, operation.slot);
      if ("ok" in target) return target;
      const inserted = insertAt(target.container, structuredClone(operation.node), operation.index);
      if (inserted) return inserted;
      break;
    }
    case "setProps": {
      const location = findNode(next, operation.nodeId);
      if (!location) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Node "${operation.nodeId}" was not found.`, operation.nodeId);
      // Rides the copy edit rather than costing its own operation: a section names itself in the same
      // call that writes its heading, so declaring anchors never competes with the 24-op budget.
      if (operation.anchor !== undefined) location.node.anchor = operation.anchor;
      const incoming = retainDecidedHrefs(location.node.props, structuredClone(operation.props), keptHrefs) as PageProps;
      location.node.props = operation.mode === "replace"
        ? incoming
        : { ...location.node.props, ...incoming };
      break;
    }
    case "setPlacement": {
      // Spine position is a node field, not a prop, so it needs its own operation. Without one the
      // only route is replaceNode, which the system prompt reserves for real semantic replacement —
      // and an agent that obeys that instruction can never place a section at all.
      const location = findNode(next, operation.nodeId);
      if (!location) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Node "${operation.nodeId}" was not found.`, operation.nodeId);
      if (location.parent) {
        return authorDiagnostic("V7_PLACEMENT_NOT_TOP_LEVEL", `Node "${operation.nodeId}" is a slot child; placement belongs to the section that contains it.`, operation.nodeId);
      }
      if (operation.placement === "flow") delete location.node.placement;
      else location.node.placement = operation.placement;
      break;
    }
    case "setMarks": {
      // Marks are node fields like placement and variant, so they need their own operation for the
      // same reason: without one the only route is replaceNode, which the system prompt reserves for
      // semantic replacement — and layer 3 would be declarable but unauthorable.
      const location = findNode(next, operation.nodeId);
      if (!location) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Node "${operation.nodeId}" was not found.`, operation.nodeId);
      // Merge, so setting one axis never silently clears another; "none" is how an axis is removed.
      const merged: V7NodeMarks = { ...location.node.marks, ...operation.marks };
      for (const axis of V7_MARK_AXES) if (merged[axis] === "none") delete merged[axis];
      if (Object.keys(merged).length === 0) delete location.node.marks;
      else location.node.marks = merged;
      break;
    }
    case "setVariant": {
      // A variant is the container's internal grammar — FeatureGrid `cards` versus `ruled-list` is the
      // difference both round-4 reviewers named between "the shared skeleton" and the one page whose
      // composition read as authored. Like placement it is a node field rather than a prop, so without
      // its own operation the only route was replaceNode, which the system prompt reserves for real
      // semantic replacement. Three authors read that rule correctly and left every variant untouched.
      // The permitted set is the register recipe's; the compiler re-checks it, this only makes it reachable.
      const location = findNode(next, operation.nodeId);
      if (!location) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Node "${operation.nodeId}" was not found.`, operation.nodeId);
      location.node.variant = operation.variant;
      break;
    }
    case "replaceNode": {
      const location = findNode(next, operation.nodeId);
      if (!location) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Node "${operation.nodeId}" was not found.`, operation.nodeId);
      // The replacement takes the old node's PLACE, so it inherits the statements about that place —
      // anchor, placement, marks — unless it makes its own (only `anchor` is expressible on the
      // incoming node; the other two have dedicated governed operations). replaceNode is reserved
      // for semantic replacement of WHAT a section is, and before r13 it silently destroyed all
      // three: an author that had named a section, then replaced its content, shipped dangling
      // links with every call accepted. Silent destruction of authored state is the defect class.
      const replacement = structuredClone(operation.node);
      if (replacement.anchor === undefined && location.node.anchor !== undefined) replacement.anchor = location.node.anchor;
      if (location.node.placement !== undefined) replacement.placement = location.node.placement;
      if (location.node.marks !== undefined) replacement.marks = structuredClone(location.node.marks);
      location.container.splice(location.index, 1, replacement);
      break;
    }
    case "moveNode": {
      const location = findNode(next, operation.nodeId);
      if (!location) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Node "${operation.nodeId}" was not found.`, operation.nodeId);
      if (operation.parentId && subtreeIds(location.node).has(operation.parentId)) {
        return authorDiagnostic(
          "V7_OPERATION_TARGET_INVALID",
          `Node "${operation.nodeId}" cannot move inside its own subtree.`,
          operation.nodeId,
        );
      }
      const [moving] = location.container.splice(location.index, 1);
      const target = targetContainer(next, operation.parentId, operation.slot);
      if ("ok" in target) return target;
      const inserted = insertAt(target.container, moving!, operation.index);
      if (inserted) return inserted;
      break;
    }
    case "bindAsset": {
      const location = findNode(next, operation.nodeId);
      if (!location) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Node "${operation.nodeId}" was not found.`, operation.nodeId);
      location.node.bindings ??= {};
      location.node.bindings.assets ??= {};
      location.node.bindings.assets[operation.slot] = structuredClone(operation.binding);
      break;
    }
    case "setArtistryIntent": {
      next.artistry = structuredClone(operation.artistry);
      break;
    }
    case "setStyleCommitment": {
      next.style = structuredClone(operation.style);
      next.artistry = structuredClone(operation.artistry);
      if (operation.nodes) next.nodes = structuredClone(operation.nodes);
      break;
    }
    case "setContentInventory": {
      next.content = { obligations: structuredClone(operation.obligations) };
      break;
    }
    case "setStage": {
      // The stage is a set of regions over the whole spine, so it replaces wholesale rather than
      // merging: two calls that each add a region could otherwise build an overlap neither declared.
      // An empty region list removes the stage and returns the page to a flat stack.
      if (operation.stage.regions.length === 0) delete next.stage;
      else next.stage = structuredClone(operation.stage);
      break;
    }
    case "setComposition": {
      const location = findNode(next, operation.nodeId);
      if (!location) return authorDiagnostic("V7_OPERATION_NODE_NOT_FOUND", `Node "${operation.nodeId}" was not found.`, operation.nodeId);
      if (operation.composition) location.node.composition = structuredClone(operation.composition);
      else delete location.node.composition;
      break;
    }
  }

  const result = validateMutation(next, options.validationMode ?? "complete");
  if (!result.ok) {
    return {
      ok: false,
      diagnostics: [{
        code: "V7_OPERATION_REJECTED",
        severity: "error",
        owner: "author",
        message: `${operation.type} would leave the PageDocument invalid.`,
      }, ...result.diagnostics],
    };
  }
  // Told, never silent: an author who left a link undecided learns the page kept the old target, so
  // the next edit can set it deliberately instead of rediscovering it through a refusal.
  if (result.ok && keptHrefs.length > 0) {
    return {
      ...result,
      diagnostics: [...result.diagnostics, {
        code: "V7_CONTENT_ANCHOR_UNRESOLVED",
        severity: "warning",
        owner: "author",
        nodeId: (operation as { nodeId?: string }).nodeId ?? "",
        message: `An undecided "#" link kept the target it already had (${[...new Set(keptHrefs)].join(", ")}). Set it deliberately by naming the section with "anchor" and linking to the id you are given.`,
      }],
    };
  }
  return result;
}

/** Apply several operations atomically: one failure rolls the whole batch back to the input document. */
export function applyAuthoringOperations(
  document: PageDocument,
  operations: readonly AuthoringOperation[],
  options: { validationMode?: AuthoringValidationMode } = {},
): AuthoringOperationResult {
  let current = cloneDocument(document);
  for (const operation of operations) {
    const result = applyAuthoringOperation(current, operation, options);
    if (!result.ok || !result.document) return result;
    current = result.document;
  }
  return { ok: true, document: current, diagnostics: [] };
}
