import { Value } from "@sinclair/typebox/value";
import type { Diagnostic, PageDocument, PageNode, ValidationResult } from "./contracts.js";
import { PageDocumentSchema } from "./schemas.js";

const MAX_DEPTH = 24;
const MAX_NODES = 512;
const MAX_STRING_LENGTH = 20_000;
const FORBIDDEN_KEYS = new Set([
  "html",
  "css",
  "javascript",
  "script",
  "imports",
  "overrides",
  "dangerouslySetInnerHTML",
  "__html",
  "innerHTML",
]);

function schemaDiagnostics(input: unknown): Diagnostic[] {
  return [...Value.Errors(PageDocumentSchema, input)].map((error) => ({
    code: error.path.startsWith("/artistry") ? "V7_ARTISTRY_INTENT_INVALID" as const : "V7_SCHEMA_INVALID" as const,
    severity: "error",
    owner: "document",
    path: error.path || "/",
    message: error.message,
  }));
}

function inspectValue(value: unknown, path: string, diagnostics: Diagnostic[], seen: Set<unknown>): void {
  if (typeof value === "string") {
    if (value.length > MAX_STRING_LENGTH) {
      diagnostics.push({
        code: "V7_DOCUMENT_LIMIT_EXCEEDED",
        severity: "error",
        owner: "document",
        path,
        message: `String exceeds the ${MAX_STRING_LENGTH}-character document limit.`,
      });
    }
    return;
  }
  if (value === null || typeof value !== "object") return;
  if (seen.has(value)) {
    diagnostics.push({
      code: "V7_DOCUMENT_UNSAFE_VALUE",
      severity: "error",
      owner: "document",
      path,
      message: "Cyclic values are not allowed in a PageDocument.",
    });
    return;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    value.forEach((item, index) => inspectValue(item, `${path}/${index}`, diagnostics, seen));
  } else {
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        diagnostics.push({
          code: "V7_DOCUMENT_UNSAFE_VALUE",
          severity: "error",
          owner: "document",
          path: `${path}/${key}`,
          message: `Raw implementation field "${key}" is forbidden in PageDocument data.`,
        });
      }
      inspectValue(child, `${path}/${key}`, diagnostics, seen);
    }
  }
  seen.delete(value);
}

function inspectNodes(nodes: PageNode[], diagnostics: Diagnostic[]): void {
  const ids = new Set<string>();
  let count = 0;

  const visit = (node: PageNode, depth: number, path: string): void => {
    count++;
    if (depth > MAX_DEPTH) {
      diagnostics.push({
        code: "V7_DOCUMENT_LIMIT_EXCEEDED",
        severity: "error",
        owner: "document",
        nodeId: node.id,
        path,
        message: `Node depth exceeds the maximum of ${MAX_DEPTH}.`,
      });
    }
    if (ids.has(node.id)) {
      diagnostics.push({
        code: "V7_NODE_DUPLICATE_ID",
        severity: "error",
        owner: "document",
        nodeId: node.id,
        path,
        message: `Node id "${node.id}" is not unique.`,
      });
    }
    ids.add(node.id);
    for (const [slot, children] of Object.entries(node.slots ?? {})) {
      children.forEach((child, index) => visit(child, depth + 1, `${path}/slots/${slot}/${index}`));
    }
  };

  nodes.forEach((node, index) => visit(node, 1, `/nodes/${index}`));
  if (count > MAX_NODES) {
    diagnostics.push({
      code: "V7_DOCUMENT_LIMIT_EXCEEDED",
      severity: "error",
      owner: "document",
      path: "/nodes",
      message: `Document contains ${count} nodes; the maximum is ${MAX_NODES}.`,
    });
  }
}

export function validatePageDocument(input: unknown): ValidationResult<PageDocument> {
  const diagnostics = schemaDiagnostics(input);
  inspectValue(input, "", diagnostics, new Set());
  if (diagnostics.length === 0) inspectNodes((input as PageDocument).nodes, diagnostics);
  return diagnostics.length === 0
    ? { ok: true, value: input as PageDocument, diagnostics }
    : { ok: false, diagnostics };
}
