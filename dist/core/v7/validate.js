import { Value } from "@sinclair/typebox/value";
import { PageDocumentSchema } from "./schemas.js";
/**
 * The one absolute path where implementation may enter a document — Rung 4 of
 * docs/ASA_V8_LADDER.md. Absolute, never a suffix: see the guard below for why that distinction is
 * the whole security property.
 */
const ESCAPE_HATCH_AUTHORED_PATH = "/artistry/escapeHatch/authored";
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
function schemaDiagnostics(input) {
    return [...Value.Errors(PageDocumentSchema, input)].map((error) => ({
        code: error.path.startsWith("/artistry") ? "V7_ARTISTRY_INTENT_INVALID" : "V7_SCHEMA_INVALID",
        severity: "error",
        owner: "document",
        path: error.path || "/",
        message: error.message,
    }));
}
function inspectValue(value, path, diagnostics, seen) {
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
    if (value === null || typeof value !== "object")
        return;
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
    }
    else {
        for (const [key, child] of Object.entries(value)) {
            // The single sanctioned place implementation may enter a document, and the reason the rule
            // holds everywhere else. `html`/`css` are forbidden in PROPS because that is smuggling — it
            // routes around the catalog with nothing checking the result. The authored escape hatch is the
            // opposite: it is declared, it names a fallback, `sanitizeArtistryFragment` refuses it
            // fail-closed, the schema caps its size, and every downstream gate reads what it rendered.
            // ANCHORED to the document root, not suffix-matched. A suffix test would exempt any nested
            // object that happened to sit at `…/artistry/escapeHatch/authored` — a node's props could
            // carry that shape and smuggle `html` through the one guard that exists to stop exactly that.
            // Anywhere but this single absolute path, this is still a hard error.
            if (FORBIDDEN_KEYS.has(key) && path !== ESCAPE_HATCH_AUTHORED_PATH) {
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
function inspectNodes(nodes, diagnostics) {
    const ids = new Set();
    let count = 0;
    const visit = (node, depth, path) => {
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
export function validatePageDocument(input) {
    const diagnostics = schemaDiagnostics(input);
    inspectValue(input, "", diagnostics, new Set());
    if (diagnostics.length === 0)
        inspectNodes(input.nodes, diagnostics);
    return diagnostics.length === 0
        ? { ok: true, value: input, diagnostics }
        : { ok: false, diagnostics };
}
//# sourceMappingURL=validate.js.map