import type { ArtistryIntent, AssetBinding, Diagnostic, PageDocument, PageNode, PageProps, PageStyleCommitment,
  V7Placement,
} from "./contracts.js";
import { compilePageDocument } from "./compiler.js";

export type AuthoringOperation =
  | { type: "addNode"; node: PageNode; parentId?: string; slot?: string; index?: number }
  | { type: "setProps"; nodeId: string; props: PageProps; mode?: "merge" | "replace" }
  | { type: "replaceNode"; nodeId: string; node: PageNode }
  | { type: "moveNode"; nodeId: string; parentId?: string; slot?: string; index?: number }
  | { type: "bindAsset"; nodeId: string; slot: string; binding: AssetBinding }
  | { type: "setStyleCommitment"; style: PageStyleCommitment; artistry: ArtistryIntent; nodes?: PageNode[] }
  | { type: "setPlacement"; nodeId: string; placement: V7Placement }
  | { type: "setVariant"; nodeId: string; variant: string }
  | { type: "setArtistryIntent"; artistry: ArtistryIntent };

export interface AuthoringOperationResult {
  ok: boolean;
  document?: PageDocument;
  diagnostics: Diagnostic[];
}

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

function validateMutation(document: PageDocument): AuthoringOperationResult {
  const compiled = compilePageDocument(document);
  return compiled.ok
    ? { ok: true, document, diagnostics: compiled.diagnostics }
    : { ok: false, diagnostics: compiled.diagnostics.map((item) => ({ ...item, owner: item.owner === "document" ? "author" : item.owner })) };
}

/** Apply one immutable, transactional operation. Invalid mutations never escape as committed state. */
export function applyAuthoringOperation(document: PageDocument, operation: AuthoringOperation): AuthoringOperationResult {
  const next = cloneDocument(document);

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
      location.node.props = operation.mode === "replace"
        ? structuredClone(operation.props)
        : { ...location.node.props, ...structuredClone(operation.props) };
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
      location.container.splice(location.index, 1, structuredClone(operation.node));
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
  }

  const result = validateMutation(next);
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
  return result;
}

/** Apply several operations atomically: one failure rolls the whole batch back to the input document. */
export function applyAuthoringOperations(document: PageDocument, operations: readonly AuthoringOperation[]): AuthoringOperationResult {
  let current = cloneDocument(document);
  for (const operation of operations) {
    const result = applyAuthoringOperation(current, operation);
    if (!result.ok || !result.document) return result;
    current = result.document;
  }
  return { ok: true, document: current, diagnostics: [] };
}
