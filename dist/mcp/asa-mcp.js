/**
 * V6 — ASA as an MCP server. Exposes ASA's deterministic design-system layer + a bench engine so ANY coding
 * agent (Claude Code / Cursor / …) can drive them by name — Open Design's "usable headless inside any agent
 * CLI" parity, pointed outward. Uses the low-level Server + request handlers so the existing TypeBox/JSON
 * schemas pass straight through as MCP inputSchemas. Transport = stdio (how the agent CLIs connect).
 *
 * The tool LOGIC lives in pure helpers (testable without a transport); the MCP handlers are thin adapters.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema, CallToolRequestSchema, ListResourcesRequestSchema, ReadResourceRequestSchema, ListPromptsRequestSchema, GetPromptRequestSchema, } from "@modelcontextprotocol/sdk/types.js";
import { createCanvas } from "@napi-rs/canvas";
import { ARCHETYPES, getArchetype, getArchetypeBody } from "../core/archetypes/index.js";
import { resolveDesignSystem } from "../core/design-system/resolve.js";
import { toDtcg, toDesignMd } from "../core/design-system/index.js";
import { renderAsciiArt } from "../core/bench/ascii-art.js";
import { AsaCommandError, AsaCommandService } from "../core/commands/asa-command-service.js";
import { localAuthorizationContext } from "../core/commands/asa-command-service.js";
import { WorkbenchSessionManager } from "../core/workbench/session.js";
import { createDbWorkbenchStore } from "../core/workbench/store.js";
import { createDbWorkbenchRevisionStore } from "../core/workbench/revisions.js";
import { V7PreviewService } from "../core/v7/preview-service.js";
import { loadV7DesignSkills, selectV7DesignSkills } from "../core/v7/design-skills.js";
import { createDbAssetRevisionStore } from "../core/workbench/asset-revisions.js";
import { createWorkbenchAssetSourceRenderer } from "../core/workbench/asset-renderer.js";
import { ObjectAssetArtifactStore } from "../core/workbench/asset-artifacts.js";
import { validateMcpInput } from "./input-validation.js";
import { ArtistryIntentSchema, ContentObligationSchema, PageStyleCommitmentSchema, V7NodeCompositionSchema, V7NodeMarksSchema, V7StageGeometrySchema, } from "../core/v7/schemas.js";
import { addNodeSchema, authoringNodeSchema, bindAssetSchema, moveNodeSchema, replaceNodeSchema, setPropsSchema, } from "../core/v7/authoring-tool-schemas.js";
// ─── Pure tool logic (transport-agnostic, unit-testable) ───────────────────────
export function listIdentities() {
    return ARCHETYPES.map((a) => ({ id: a.id, name: a.name, description: a.description }));
}
/** Resolve an identity to its ownable file forms (deterministic; no LLM). Throws on an unknown id. */
export function resolveIdentityFile(archetypeId, prompt) {
    const archetype = getArchetype(archetypeId);
    if (!archetype)
        throw new Error(`unknown identity "${archetypeId}"`);
    const ds = resolveDesignSystem(archetype, { id: `mcp-${archetypeId}`, ...(prompt ? { prompt } : {}) });
    return { dtcg: toDtcg(ds), designMd: toDesignMd(ds) };
}
/** A decodable, on-brand monogram source for the ascii engine (self-contained — no image provider needed). */
function monogramBytes(ds) {
    const c = createCanvas(400, 300);
    const x = c.getContext("2d");
    x.fillStyle = ds.tokens.color.bg.hex;
    x.fillRect(0, 0, 400, 300);
    x.fillStyle = ds.tokens.color.accent.hex;
    x.font = "bold 200px sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText((ds.meta.name[0] ?? "A").toUpperCase(), 200, 150);
    return c.encodeSync("png");
}
/** Render bespoke IMAGE→ASCII art in a chosen identity's palette (the deterministic bench engine). */
export async function renderAsciiInIdentity(args) {
    const archetype = getArchetype(args.archetypeId ?? "swiss-modernist") ?? ARCHETYPES[0];
    const ds = resolveDesignSystem(archetype, { id: "mcp-ascii" });
    const c = ds.tokens.color;
    const { fragment } = await renderAsciiArt(monogramBytes(ds), {
        id: "mcp",
        cols: args.cols ?? 80,
        palette: [c.accent.hex, c.fg.hex, c.muted.hex, c.surface.hex],
        background: c.bg.hex,
        color: args.color ?? "quantize",
        selector: args.style ?? "luminance",
        label: `${ds.meta.name} ascii art`,
    });
    return fragment;
}
// ─── MCP tool definitions (name → JSON inputSchema + handler) ───────────────────
const TOOLS = [
    {
        name: "asa_list_identities",
        description: "List ASA's aesthetic identities (id, name, description) — the design directions you can resolve.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        run: async () => JSON.stringify(listIdentities(), null, 2),
    },
    {
        name: "asa_resolve_identity",
        description: "Resolve an ASA identity to its ownable design-system files: a DTCG token document + a human DESIGN.md. Deterministic — same id+prompt → same system.",
        inputSchema: {
            type: "object",
            properties: {
                archetypeId: { type: "string", description: "An identity id from asa_list_identities." },
                prompt: { type: "string", description: "Optional brief recorded into the identity." },
            },
            required: ["archetypeId"],
            additionalProperties: false,
        },
        run: async (a) => {
            const { dtcg, designMd } = resolveIdentityFile(a.archetypeId, a.prompt);
            return `# DESIGN.md\n\n${designMd}\n\n# tokens (DTCG)\n\n\`\`\`json\n${JSON.stringify(dtcg, null, 2)}\n\`\`\``;
        },
    },
    {
        name: "asa_render_ascii_art",
        description: "Render bespoke image→ASCII art in an ASA identity's palette using the deterministic bench engine. Returns an editable coloured <pre> fragment.",
        inputSchema: {
            type: "object",
            properties: {
                archetypeId: { type: "string", description: "Identity id (default swiss-modernist)." },
                cols: { type: "number", description: "Character columns (24-200, default 80)." },
                style: { type: "string", enum: ["luminance", "edge", "dog", "dither", "halftone", "contour", "crosshatch"], description: "Glyph strategy." },
                color: { type: "string", enum: ["source", "quantize", "gradient"], description: "Colouring (default quantize)." },
            },
            additionalProperties: false,
        },
        run: async (a) => renderAsciiInIdentity(a),
    },
];
const OBJECT = { type: "object", additionalProperties: false };
const ASSET_REPLACEMENTS = { type: "array", minItems: 1, maxItems: 32, items: { type: "object",
        properties: { id: { type: "string", pattern: "^[A-Za-z][A-Za-z0-9_-]{0,127}$" }, source: { type: "object" } },
        required: ["id", "source"], additionalProperties: false } };
const NORMALIZED = { type: "number", minimum: 0, maximum: 1 };
// MCP never accepts authored escape fragments. The internal/legacy ladder may still consume the
// sanitized escape-hatch record, but public clients can only cite a promoted capability.
const MCP_ARTISTRY_INTENT_SCHEMA = { ...ArtistryIntentSchema,
    properties: { ...ArtistryIntentSchema.properties, escapeHatch: {
            type: "object", additionalProperties: false,
            properties: {
                capabilityId: { type: "string", minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" },
                capabilityVersion: { type: "integer", minimum: 1, maximum: 1000 },
                targetNodeId: { type: "string", minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" },
                fallbackNodeId: { type: "string", minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" },
                justification: { type: "string", minLength: 24, maxLength: 600 },
            },
            required: ["capabilityId", "capabilityVersion", "targetNodeId", "fallbackNodeId", "justification"],
        } },
};
const EMPTY_STAGE_SCHEMA = { type: "object", additionalProperties: false,
    properties: { regions: { type: "array", maxItems: 0, items: false } }, required: ["regions"] };
const ASSET_MASK_SCHEMA = { oneOf: [
        { type: "null" },
        { ...OBJECT, properties: { kind: { const: "inset" }, top: NORMALIZED, right: NORMALIZED, bottom: NORMALIZED, left: NORMALIZED }, required: ["kind", "top", "right", "bottom", "left"] },
        { ...OBJECT, properties: { kind: { const: "ellipse" }, cx: NORMALIZED, cy: NORMALIZED, rx: { ...NORMALIZED, exclusiveMinimum: 0 }, ry: { ...NORMALIZED, exclusiveMinimum: 0 } }, required: ["kind", "cx", "cy", "rx", "ry"] },
        { ...OBJECT, properties: { kind: { const: "polygon" }, points: { type: "array", minItems: 3, maxItems: 12, items: { ...OBJECT, properties: { x: NORMALIZED, y: NORMALIZED }, required: ["x", "y"] } } }, required: ["kind", "points"] },
    ] };
const ASSET_EDIT_OPERATION_SCHEMA = { oneOf: [
        { ...OBJECT, properties: { type: { const: "setPalette" }, palette: { type: "object", minProperties: 1, maxProperties: 32,
                    propertyNames: { pattern: "^[A-Za-z][A-Za-z0-9_.-]{0,63}$" }, additionalProperties: { type: "string", pattern: "^#[a-fA-F0-9]{6}(?:[a-fA-F0-9]{2})?$" } } }, required: ["type", "palette"] },
        { ...OBJECT, properties: { type: { const: "setCrop" }, crop: { ...OBJECT, properties: { x: { type: "number", minimum: 0, maximum: 1 }, y: { type: "number", minimum: 0, maximum: 1 }, width: { type: "number", exclusiveMinimum: 0, maximum: 1 }, height: { type: "number", exclusiveMinimum: 0, maximum: 1 } }, required: ["x", "y", "width", "height"] } }, required: ["type", "crop"] },
        { ...OBJECT, properties: { type: { const: "setFocalPoint" }, focalPoint: { ...OBJECT, properties: { x: { type: "number", minimum: 0, maximum: 1 }, y: { type: "number", minimum: 0, maximum: 1 } }, required: ["x", "y"] } }, required: ["type", "focalPoint"] },
        { ...OBJECT, properties: { type: { const: "setMask" }, mask: ASSET_MASK_SCHEMA }, required: ["type", "mask"] },
        { ...OBJECT, properties: { type: { const: "setGeometry" }, geometry: { type: "object" } }, required: ["type", "geometry"] },
        { ...OBJECT, properties: { type: { const: "bindTokens" }, tokens: { type: "array", maxItems: 64, uniqueItems: true, items: { type: "string", pattern: "^[A-Za-z][A-Za-z0-9_.-]{0,127}$" } } }, required: ["type", "tokens"] },
        { ...OBJECT, properties: { type: { const: "regenerateRegions" }, regionIds: { type: "array", minItems: 1, maxItems: 32, uniqueItems: true, items: { type: "string", pattern: "^[A-Za-z][A-Za-z0-9_-]{0,127}$" } } }, required: ["type", "regionIds"] },
        { ...OBJECT, properties: { type: { const: "replaceRegions" }, replacements: ASSET_REPLACEMENTS }, required: ["type", "replacements"] },
        { ...OBJECT, properties: { type: { const: "replaceLayers" }, replacements: ASSET_REPLACEMENTS }, required: ["type", "replacements"] },
    ] };
const SELECT_SKILLS_TOOL = { name: "asa_select_skills", description: "Select at most four curated local design skills for a brief and register.",
    inputSchema: { type: "object", properties: { brief: { type: "string", minLength: 1, maxLength: 20_000 },
            registerId: { type: "string", minLength: 1, maxLength: 128 }, capabilities: { type: "array", maxItems: 32,
                uniqueItems: true, items: { type: "string", minLength: 1, maxLength: 128 } } }, required: ["brief"], additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false } };
const MCP_COMMAND_TOOLS = [
    { name: "asa_list_systems", description: "List tenant-owned Workbench systems.", inputSchema: { ...OBJECT, properties: { limit: { type: "integer", minimum: 1, maximum: 500 } } }, annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false } },
    { name: "asa_create_system", description: "Create a tenant-owned Workbench system and deterministic governed seed page from an ASA identity.", inputSchema: { ...OBJECT, properties: { prompt: { type: "string", minLength: 1, maxLength: 20000 }, archetypeId: { type: "string" }, title: { type: "string", maxLength: 200 } }, required: ["prompt", "archetypeId"] }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_begin_draft", description: "Open one session-scoped governed or expressive V7 draft from a Workbench page's active immutable revision.", inputSchema: { ...OBJECT, properties: { systemId: { type: "string" }, pageId: { type: "string" }, qualityTier: { enum: ["governed", "expressive"], default: "governed" } }, required: ["systemId", "pageId"] }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_get_document", description: "Read the active draft and its operation provenance.", inputSchema: { ...OBJECT, properties: {} }, annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false } },
    { name: "asa_get_catalog", description: "Read the compatible governed component catalog for the active draft's brief, identity, register, and current blueprint.", inputSchema: { ...OBJECT, properties: {} }, annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false } },
    { name: "asa_add_node", description: "Add one governed PageDocument node to the active draft.", inputSchema: addNodeSchema, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_set_props", description: "Merge or replace governed properties on one node.", inputSchema: setPropsSchema, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_set_props_batch", description: "Atomically apply 2–8 governed property updates. One rejected update rolls back the whole batch while preserving per-operation provenance.", inputSchema: { ...OBJECT, properties: { updates: { type: "array", minItems: 2, maxItems: 8, items: setPropsSchema } }, required: ["updates"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_replace_node", description: "Replace one node while retaining its governed placement metadata.", inputSchema: replaceNodeSchema, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_move_node", description: "Move one node within the PageDocument hierarchy.", inputSchema: moveNodeSchema, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_set_placement", description: "Set a top-level node's governed composition placement.", inputSchema: { ...OBJECT, properties: { nodeId: { type: "string" }, placement: { enum: ["flow", "full-bleed", "inset", "offset-start", "offset-end"] } }, required: ["nodeId", "placement"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_set_marks", description: "Set declarative visual/motion marks on one governed node.", inputSchema: { ...OBJECT, properties: { nodeId: { type: "string" }, marks: V7NodeMarksSchema }, required: ["nodeId", "marks"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_set_composition", description: "Set or clear one node's bounded grid/layer, overlap, transform, clipping, mask, and responsive composition record.", inputSchema: { ...OBJECT, properties: { nodeId: { type: "string" }, composition: { anyOf: [V7NodeCompositionSchema, { type: "null" }] } }, required: ["nodeId", "composition"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_set_variant", description: "Select a catalog-approved component variant.", inputSchema: { ...OBJECT, properties: { nodeId: { type: "string" }, variant: { type: "string" } }, required: ["nodeId", "variant"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_bind_asset", description: "Bind a provenance-checked ASA asset to a node slot.", inputSchema: bindAssetSchema, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_set_stage", description: "Replace the bounded declarative stage geometry for the active draft; an empty regions list clears it.", inputSchema: { ...OBJECT, properties: { stage: { anyOf: [V7StageGeometrySchema, EMPTY_STAGE_SCHEMA] } }, required: ["stage"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_set_artistry_intent", description: "Set the page's governed artistry intent and evidence contract. Public MCP accepts promoted capability references, never raw HTML or CSS.", inputSchema: { ...OBJECT, properties: { artistry: MCP_ARTISTRY_INTENT_SCHEMA }, required: ["artistry"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_set_content_inventory", description: "Declare brief obligations and their authored evidence without consuming structural operation budget.", inputSchema: { ...OBJECT, properties: { obligations: { type: "array", maxItems: 32, items: ContentObligationSchema } }, required: ["obligations"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_commit_style_choice", description: "Commit one governed register style and its initial authored nodes.", inputSchema: { ...OBJECT, properties: { style: PageStyleCommitmentSchema, artistry: MCP_ARTISTRY_INTENT_SCHEMA, nodes: { type: "array", maxItems: 128, items: authoringNodeSchema } }, required: ["style", "artistry"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_commit_blueprint", description: "Replace the register's suggested section sequence with 2–12 unique permitted components and rebuild the draft body.", inputSchema: { ...OBJECT, properties: { sections: { type: "array", minItems: 2, maxItems: 12, uniqueItems: true, items: { type: "string" } } }, required: ["sections"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_preview_page", description: "Render narrow, medium, and wide views into one bounded contact sheet with mechanical diagnostics.", inputSchema: { ...OBJECT, properties: {} }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_inspect_node", description: "Capture one governed node and return computed placement, clipping, and stacking data.", inputSchema: { ...OBJECT, properties: { nodeId: { type: "string" }, viewport: { enum: ["narrow", "medium", "wide"] } }, required: ["nodeId", "viewport"] }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_validate_draft", description: "Run full release validation without changing committed state.", inputSchema: { ...OBJECT, properties: {} }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_commit_draft", description: "Atomically compile, render, and commit an immutable page revision after all hard gates pass.", inputSchema: { ...OBJECT, properties: {} }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_discard_draft", description: "Discard the ephemeral active draft; committed state is unchanged.", inputSchema: { ...OBJECT, properties: {} }, annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false } },
    { name: "asa_create_candidate_set", description: "Create exactly three isolated candidate drafts from the same committed brief and identity.", inputSchema: { ...OBJECT, properties: { count: { type: "integer", enum: [3] } } }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_sample_candidate_set", description: "Ask a tool-capable MCP client's model to author three fresh-context candidate drafts. Never invokes an ASA-owned model provider.", inputSchema: { ...OBJECT, properties: { count: { type: "integer", enum: [3] }, maxTurns: { type: "integer", minimum: 1, maximum: 24 } } }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_select_candidate", description: "Select one candidate as the target of ordinary granular draft tools.", inputSchema: { ...OBJECT, properties: { candidateId: { type: "string" } }, required: ["candidateId"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_rank_candidates", description: "Validate unique captured candidates and deterministically rank client visual judgements bound to ASA-owned preview digests. Missing usage is unpriced.", inputSchema: { ...OBJECT, properties: { judgements: { type: "array", minItems: 1, maxItems: 3, items: { type: "object", properties: { candidateId: { type: "string" }, score: { type: "number", minimum: 0, maximum: 100 }, previewDigest: { type: "string", pattern: "^sha256:[a-f0-9]{64}$" } }, required: ["candidateId", "score", "previewDigest"], additionalProperties: false } }, usage: { type: "object" } }, required: ["judgements"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_promote_candidate", description: "Promote one ranked candidate; only it may subsequently be refined or committed.", inputSchema: { ...OBJECT, properties: { candidateId: { type: "string" } }, required: ["candidateId"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_activate_run", description: "Restore a page by activating an existing immutable run without rewriting its contents.", inputSchema: { ...OBJECT, properties: { pageId: { type: "string" }, runId: { type: "string" } }, required: ["pageId", "runId"] }, annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false } },
    { name: "asa_prepare_publish", description: "Prepare an accepted immutable run for publication and return blockers, digest, visible changes, and a short-lived confirmation token.", inputSchema: { ...OBJECT, properties: { runId: { type: "string" } }, required: ["runId"] }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
    { name: "asa_publish_run", description: "Publish exactly the prepared immutable run. Requires asa:publish and the unexpired digest-bound confirmation token.", inputSchema: { ...OBJECT, properties: { runId: { type: "string" }, preparedDigest: { type: "string" }, confirmationToken: { type: "string" } }, required: ["runId", "preparedDigest", "confirmationToken"] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
    { name: "asa_inspect_asset", description: "Inspect an owned asset and its immutable editable-source revision history.", inputSchema: { ...OBJECT, properties: { systemId: { type: "string" }, assetId: { type: "string" }, revision: { type: "integer", minimum: 1 } }, required: ["systemId", "assetId"] }, annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false } },
    { name: "asa_revise_asset", description: "Apply one typed palette, crop, focal-point, mask, geometry, layer, token, or selective-region edit and create an immutable rendered source revision.", inputSchema: { ...OBJECT, properties: { systemId: { type: "string" }, assetId: { type: "string" }, baseRevision: { type: ["integer", "null"] }, operation: ASSET_EDIT_OPERATION_SCHEMA }, required: ["systemId", "assetId", "baseRevision", "operation"] }, annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false } },
];
function operationFor(name, args) {
    switch (name) {
        case "asa_add_node": return { type: "addNode", ...args };
        case "asa_set_props": return { type: "setProps", ...args };
        case "asa_replace_node": return { type: "replaceNode", ...args };
        case "asa_move_node": return { type: "moveNode", ...args };
        case "asa_set_placement": return { type: "setPlacement", ...args };
        case "asa_set_marks": return { type: "setMarks", ...args };
        case "asa_set_composition": return { type: "setComposition", ...args };
        case "asa_set_variant": return { type: "setVariant", ...args };
        case "asa_bind_asset": return { type: "bindAsset", ...args };
        case "asa_set_stage": return { type: "setStage", ...args };
        case "asa_set_artistry_intent": return { type: "setArtistryIntent", ...args };
        case "asa_set_content_inventory": return { type: "setContentInventory", ...args };
        case "asa_commit_style_choice": return { type: "setStyleCommitment", ...args };
        default: return null;
    }
}
function rejectPublicAuthoredEscape(name, args) {
    if (name !== "asa_set_artistry_intent" && name !== "asa_commit_style_choice")
        return;
    const artistry = args.artistry;
    if (!artistry || typeof artistry !== "object" || Array.isArray(artistry))
        return;
    const escapeHatch = artistry.escapeHatch;
    if (!escapeHatch || typeof escapeHatch !== "object" || Array.isArray(escapeHatch))
        return;
    if (Object.prototype.hasOwnProperty.call(escapeHatch, "authored")) {
        throw new AsaCommandError("ASA_MCP_RAW_CONTENT_FORBIDDEN", "Public MCP authoring never accepts raw HTML or CSS. Cite a promoted capability or use governed nodes.");
    }
}
function validateToolArguments(name, args) {
    const definition = TOOLS.find((tool) => tool.name === name) ?? (SELECT_SKILLS_TOOL.name === name ? SELECT_SKILLS_TOOL : undefined)
        ?? MCP_COMMAND_TOOLS.find((tool) => tool.name === name);
    if (!definition)
        return;
    const issues = validateMcpInput(definition.inputSchema, args);
    if (issues.length > 0)
        throw new AsaCommandError("ASA_MCP_INPUT_INVALID", `Invalid input for ${name}.`, { issues });
}
function structuredRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? value
        : { value };
}
function isMutatingTool(name) {
    return MCP_COMMAND_TOOLS.find((tool) => tool.name === name)?.annotations.readOnlyHint === false;
}
function mutationStructuredResult(name, value) {
    const record = structuredRecord(value);
    if (!isMutatingTool(name))
        return record;
    const draft = record.draft && typeof record.draft === "object" && !Array.isArray(record.draft)
        ? record.draft : undefined;
    const blockers = Array.isArray(record.blockers) ? record.blockers.filter((item) => typeof item === "string") : [];
    const directDiagnostics = Array.isArray(record.diagnostics) ? record.diagnostics
        : Array.isArray(record.warnings) ? record.warnings
            : draft && Array.isArray(draft.warnings) ? draft.warnings : [];
    const diagnostics = directDiagnostics.length > 0 ? directDiagnostics
        : blockers.map((code) => ({ code, severity: "error", owner: "release", message: code }));
    const operationProvenance = Array.isArray(record.operationProvenance) ? record.operationProvenance
        : draft && Array.isArray(draft.operationProvenance) ? draft.operationProvenance
            : name === "asa_revise_asset" && record.provenance && typeof record.provenance === "object" ? [record.provenance] : [];
    const identifiers = {};
    for (const key of ["systemId", "pageId", "draftId", "baseRunId", "candidateSetId", "candidateId", "runId",
        "documentDigest", "renderedDigest", "assetId", "revision"]) {
        const candidate = record[key] ?? draft?.[key];
        if (typeof candidate === "string" || typeof candidate === "number" || candidate === null)
            identifiers[key] = candidate;
    }
    if (name === "asa_create_system" && typeof record.id === "string")
        identifiers.systemId = record.id;
    const accepted = typeof record.accepted === "boolean" ? record.accepted
        : typeof record.valid === "boolean" ? record.valid : blockers.length === 0;
    return { ...record, accepted, diagnostics, revisionIdentifiers: identifiers, operationProvenance };
}
function mutationStructuredError(name, payload) {
    if (!isMutatingTool(name))
        return payload;
    return { ...payload, accepted: false, diagnostics: [{ code: payload.code, severity: "error", owner: "server",
                message: payload.message }], revisionIdentifiers: {}, operationProvenance: [] };
}
export function expressiveClientAllowlist(value = process.env["ASA_MCP_EXPRESSIVE_CLIENTS"] ?? "") {
    const exactClient = /^[a-z0-9][a-z0-9._+-]{0,127}@[a-z0-9][a-z0-9._+-]{0,127}$/;
    return new Set(value.split(",").map((entry) => entry.trim().toLowerCase())
        .filter((entry) => exactClient.test(entry) && !entry.includes("*")));
}
export function expressiveClientCertificationKey(client) {
    if (!client.version)
        return null;
    const key = `${client.name}@${client.version}`.toLowerCase();
    return expressiveClientAllowlist(key).has(key) ? key : null;
}
/** Build the ASA MCP server (tools + identity resources). Connect it to a transport to serve. */
export function createAsaMcpServer(options = {}) {
    const skillRegistry = loadV7DesignSkills();
    const server = new Server({ name: "asa", version: "7.0.0" }, { capabilities: { tools: {}, resources: { listChanged: true }, prompts: {}, logging: {} },
        instructions: "ASA is a server-authoritative design engine. Begin a draft, mutate it with granular tools, validate, then commit an immutable revision." });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({
        tools: [
            ...TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema,
                annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false } })),
            SELECT_SKILLS_TOOL,
            ...(options.commands ? MCP_COMMAND_TOOLS : []),
        ],
    }));
    server.setRequestHandler(CallToolRequestSchema, async (req, extra) => {
        const connectedClient = server.getClientVersion();
        if (connectedClient && options.commands) {
            options.commands.adoptClientIdentity(connectedClient);
            const certificationKey = expressiveClientCertificationKey(connectedClient);
            const certified = certificationKey !== null && expressiveClientAllowlist().has(certificationKey);
            // Tool-capable sampling permits candidate orchestration, but does not prove that the sampled
            // model can consume image results. Expressive authorization is granted only after the exact
            // client has passed the visual certification matrix and entered the explicit allowlist.
            options.commands.setExpressiveAuthorization(certified);
        }
        const tool = TOOLS.find((t) => t.name === req.params.name);
        try {
            const args = (req.params.arguments ?? {});
            rejectPublicAuthoredEscape(req.params.name, args);
            validateToolArguments(req.params.name, args);
            if (tool) {
                options.commands?.authorize("asa:read");
                const text = await tool.run(args);
                return { content: [{ type: "text", text }] };
            }
            if (req.params.name === "asa_select_skills") {
                options.commands?.authorize("asa:read");
                const selected = selectV7DesignSkills(skillRegistry, args);
                return { content: [{ type: "text", text: JSON.stringify({ skills: selected, diagnostics: skillRegistry.diagnostics }, null, 2) }],
                    structuredContent: { skills: selected, diagnostics: skillRegistry.diagnostics } };
            }
            if (!options.commands)
                throw new AsaCommandError("ASA_TOOL_UNKNOWN", `unknown tool ${req.params.name}`);
            const operation = operationFor(req.params.name, args);
            let result;
            if (operation)
                result = options.commands.apply(operation);
            else if (req.params.name === "asa_list_systems")
                result = await options.commands.listSystems(args.limit);
            else if (req.params.name === "asa_create_system")
                result = await options.commands.createSystem(args);
            else if (req.params.name === "asa_begin_draft")
                result = await options.commands.beginDraft(args);
            else if (req.params.name === "asa_get_document")
                result = options.commands.getDocument();
            else if (req.params.name === "asa_get_catalog")
                result = await options.commands.getCatalog();
            else if (req.params.name === "asa_set_props_batch")
                result = options.commands.applyBatch(args.updates.map((update) => ({ type: "setProps", ...update })));
            else if (req.params.name === "asa_commit_blueprint")
                result = await options.commands.commitBlueprint(args);
            else if (req.params.name === "asa_preview_page" || req.params.name === "asa_inspect_node") {
                const visual = req.params.name === "asa_preview_page"
                    ? await options.commands.previewPage(extra.signal)
                    : await options.commands.inspectNode(args, extra.signal);
                const { image, ...structured } = visual;
                const enriched = mutationStructuredResult(req.params.name, structured);
                return { content: [
                        { type: "text", text: JSON.stringify(enriched, null, 2) },
                        { type: "image", data: image.toString("base64"), mimeType: visual.mimeType },
                    ], structuredContent: enriched };
            }
            else if (req.params.name === "asa_validate_draft")
                result = options.commands.validateDraft();
            else if (req.params.name === "asa_commit_draft")
                result = await options.commands.commitDraft();
            else if (req.params.name === "asa_discard_draft") {
                const operationProvenance = options.commands.draftOperationProvenance();
                result = { ...options.commands.discardDraft(), operationProvenance };
            }
            else if (req.params.name === "asa_create_candidate_set")
                result = options.commands.createCandidateSet(args);
            else if (req.params.name === "asa_sample_candidate_set") {
                const commands = options.commands;
                if (!server.getClientCapabilities()?.sampling?.tools) {
                    throw new AsaCommandError("ASA_SAMPLING_UNAVAILABLE", "This client did not advertise MCP sampling with tool support. Use asa_create_candidate_set and author each candidate manually.");
                }
                const set = commands.createCandidateSet({ count: 3 });
                const maxTurns = Math.max(1, Math.min(24, Number(args.maxTurns ?? 16)));
                const samplingTools = MCP_COMMAND_TOOLS.filter((tool) => operationFor(tool.name, {}) ||
                    ["asa_get_document", "asa_get_catalog", "asa_set_props_batch", "asa_commit_blueprint",
                        "asa_preview_page", "asa_inspect_node", "asa_validate_draft"].includes(tool.name));
                let completedCount = 0;
                const completed = await Promise.all(set.candidateIds.map(async (candidateId, index) => {
                    const draft = commands.candidateDocument(candidateId);
                    const system = await commands.getSystem(draft.systemId);
                    const messages = [{ role: "user", content: { type: "text",
                                text: `Author independent design candidate ${index + 1} for this brief: ${system.prompt}\nUse only the supplied granular ASA tools. Inspect the PageDocument, make a distinctive complete composition, preview it, repair visible issues, and validate it. Do not commit or publish.` } }];
                    let stopReason = "max-turns";
                    let turns = 0;
                    const reportedUsage = [];
                    for (; turns < maxTurns; turns += 1) {
                        if (extra.signal.aborted)
                            throw new AsaCommandError("ASA_CANCELLED", "Candidate sampling was cancelled.");
                        const sampled = await server.createMessage({ messages: messages, maxTokens: 4096,
                            systemPrompt: "You are authoring one isolated ASA PageDocument candidate. Prefer strong composition, hierarchy, typography, and responsive coherence while respecting all tool schemas and diagnostics.",
                            tools: samplingTools, toolChoice: { mode: "auto" }, includeContext: "thisServer" }, { signal: extra.signal });
                        const usage = sampled._meta?.usage;
                        if (usage && typeof usage === "object") {
                            const raw = usage;
                            reportedUsage.push({
                                ...(typeof raw.inputTokens === "number" ? { inputTokens: raw.inputTokens } : {}),
                                ...(typeof raw.outputTokens === "number" ? { outputTokens: raw.outputTokens } : {}),
                                ...(typeof raw.costUsd === "number" ? { costUsd: raw.costUsd } : {}),
                            });
                        }
                        else
                            reportedUsage.push({});
                        const blocks = Array.isArray(sampled.content) ? sampled.content : [sampled.content];
                        messages.push({ role: "assistant", content: sampled.content });
                        const uses = blocks.filter((block) => block.type === "tool_use");
                        if (uses.length === 0) {
                            stopReason = sampled.stopReason ?? "completed";
                            break;
                        }
                        const results = [];
                        for (const use of uses) {
                            try {
                                const input = use.input;
                                rejectPublicAuthoredEscape(use.name, input);
                                validateToolArguments(use.name, input);
                                const op = operationFor(use.name, input);
                                let value;
                                let imageContent;
                                if (op)
                                    value = commands.applyCandidate(candidateId, op);
                                else if (use.name === "asa_get_document")
                                    value = commands.candidateDocument(candidateId);
                                else if (use.name === "asa_get_catalog")
                                    value = await commands.candidateCatalog(candidateId);
                                else if (use.name === "asa_set_props_batch")
                                    value = commands.applyCandidateBatch(candidateId, input.updates.map((update) => ({ type: "setProps", ...update })));
                                else if (use.name === "asa_commit_blueprint")
                                    value = await commands.commitCandidateBlueprint(candidateId, input);
                                else if (use.name === "asa_validate_draft")
                                    value = commands.validateCandidate(candidateId);
                                else if (use.name === "asa_preview_page") {
                                    const visual = await commands.previewCandidate(candidateId, extra.signal);
                                    const { image, ...structured } = visual;
                                    value = structured;
                                    imageContent = { type: "image", data: image.toString("base64"), mimeType: visual.mimeType };
                                }
                                else if (use.name === "asa_inspect_node") {
                                    const visual = await commands.inspectCandidate(candidateId, input, extra.signal);
                                    const { image, ...structured } = visual;
                                    value = structured;
                                    imageContent = { type: "image", data: image.toString("base64"), mimeType: visual.mimeType };
                                }
                                else
                                    throw new AsaCommandError("ASA_SAMPLING_TOOL_FORBIDDEN", `Sampling cannot call ${use.name}.`);
                                results.push({ type: "tool_result", toolUseId: use.id, content: [
                                        { type: "text", text: JSON.stringify(value) }, ...(imageContent ? [imageContent] : []),
                                    ] });
                            }
                            catch (error) {
                                const payload = error instanceof AsaCommandError ? { code: error.code, message: error.message, details: error.details }
                                    : { code: "ASA_SAMPLING_TOOL_ERROR", message: error instanceof Error ? error.message : String(error) };
                                results.push({ type: "tool_result", toolUseId: use.id, content: [{ type: "text", text: JSON.stringify(payload) }], isError: true });
                            }
                        }
                        messages.push({ role: "user", content: results });
                    }
                    const completion = { candidateId, turns: Math.min(turns + 1, maxTurns), stopReason, reportedUsage };
                    const progressToken = extra._meta?.progressToken;
                    completedCount += 1;
                    if (progressToken !== undefined)
                        await extra.sendNotification({ method: "notifications/progress",
                            params: { progressToken, progress: completedCount, total: 3, message: `Authored candidate ${completedCount} of 3` } });
                    return completion;
                }));
                const allUsage = completed.flatMap((candidate) => candidate.reportedUsage);
                const sumIfComplete = (key) => allUsage.length > 0 && allUsage.every((usage) => typeof usage[key] === "number")
                    ? allUsage.reduce((sum, usage) => sum + usage[key], 0)
                    : undefined;
                const inputTokens = sumIfComplete("inputTokens");
                const outputTokens = sumIfComplete("outputTokens");
                const costUsd = sumIfComplete("costUsd");
                result = { candidateSet: set, completed: completed.map(({ reportedUsage: _reportedUsage, ...candidate }) => candidate),
                    usage: { ...(inputTokens !== undefined ? { inputTokens } : {}), ...(outputTokens !== undefined ? { outputTokens } : {}),
                        ...(costUsd !== undefined ? { costUsd } : {}), priced: costUsd !== undefined } };
            }
            else if (req.params.name === "asa_select_candidate")
                result = options.commands.selectCandidate(args);
            else if (req.params.name === "asa_rank_candidates")
                result = options.commands.rankCandidates(args);
            else if (req.params.name === "asa_promote_candidate")
                result = options.commands.promoteCandidate(args);
            else if (req.params.name === "asa_activate_run")
                result = await options.commands.activateRun(args);
            else if (req.params.name === "asa_prepare_publish")
                result = await options.commands.preparePublish(args);
            else if (req.params.name === "asa_publish_run")
                result = await options.commands.publishRun(args);
            else if (req.params.name === "asa_inspect_asset")
                result = await options.commands.inspectAsset(args);
            else if (req.params.name === "asa_revise_asset")
                result = await options.commands.reviseAsset(args);
            else
                throw new AsaCommandError("ASA_TOOL_UNKNOWN", `unknown tool ${req.params.name}`);
            if (["asa_create_system", "asa_commit_draft", "asa_revise_asset"].includes(req.params.name)) {
                await server.sendResourceListChanged();
            }
            const structured = mutationStructuredResult(req.params.name, result);
            return { content: [{ type: "text", text: JSON.stringify(structured, null, 2) }], structuredContent: structured };
        }
        catch (e) {
            const payload = e instanceof AsaCommandError ? { code: e.code, message: e.message, details: e.details }
                : { code: "ASA_INTERNAL_ERROR", message: e instanceof Error ? e.message : String(e) };
            const structured = mutationStructuredError(req.params.name, payload);
            return { content: [{ type: "text", text: JSON.stringify(structured) }], structuredContent: structured, isError: true };
        }
    });
    // Identities (resolved DTCG token docs) + archetypes (the house-style SKILL FILES: machine axes
    // + prose dossier) as resources — an agent can read either by uri.
    server.setRequestHandler(ListResourcesRequestSchema, async (req) => {
        const systems = options.commands
            ? await Promise.all((await options.commands.listSystems()).map((summary) => options.commands.getSystem(summary.id)))
            : [];
        const pageAndRunResources = options.commands ? (await Promise.all(systems.flatMap((system) => system.pages.map(async (page) => [
            { uri: `asa://pages/${page.id}`, name: page.title ?? `Page ${page.idx}`, mimeType: "application/json" },
            ...(await options.commands.listRuns(page.id)).map((run) => ({ uri: `asa://pages/${page.id}/runs/${run.runId}`,
                name: `Run ${run.runId}`, mimeType: "application/json" })),
        ])))).flat() : [];
        const assetRevisionResources = options.commands ? (await Promise.all(systems.flatMap((system) => system.assets.map(async (asset) => (await options.commands.listAssetRevisionResources({ systemId: system.id, assetId: asset.id })).map((revision) => ({
            uri: `asa://assets/${asset.id}/revisions/${revision.revision}`,
            name: `Asset ${asset.id} revision ${revision.revision}`,
            mimeType: "application/json",
        })))))).flat() : [];
        const resources = [
            ...ARCHETYPES.map((a) => ({
                uri: `asa://identity/${a.id}`,
                name: a.name,
                description: a.description,
                mimeType: "application/json",
            })),
            ...skillRegistry.skills.map((skill) => ({ uri: `asa://skills/${skill.id}`, name: skill.id,
                description: skill.summary, mimeType: "text/markdown" })),
            ...systems.flatMap((system) => [
                { uri: `asa://systems/${system.id}`, name: `Workbench system ${system.id}`, mimeType: "application/json" },
                { uri: `asa://systems/${system.id}/design-system`, name: `Design system ${system.id}`, mimeType: "application/json" },
            ]),
            ...pageAndRunResources,
            ...systems.flatMap((system) => system.assets.map((asset) => ({ uri: `asa://assets/${asset.id}`, name: asset.slot, mimeType: "application/json" }))),
            ...assetRevisionResources,
            ...ARCHETYPES.map((a) => ({
                uri: `asa://archetype/${a.id}`,
                name: `${a.name} — house style`,
                description: `The ${a.name} archetype as a skill file: machine axes + the prose dossier.`,
                mimeType: "text/markdown",
            })),
        ];
        const offset = req.params?.cursor ? Number(req.params.cursor) : 0;
        if (!Number.isInteger(offset) || offset < 0 || offset > resources.length)
            throw new Error("Invalid resource cursor.");
        const page = resources.slice(offset, offset + 100);
        const next = offset + page.length;
        return { resources: page, ...(next < resources.length ? { nextCursor: String(next) } : {}) };
    });
    server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
        options.commands?.authorize("asa:read");
        if (req.params.uri.startsWith("asa://skills/")) {
            const id = req.params.uri.slice("asa://skills/".length);
            const skill = skillRegistry.skills.find((candidate) => candidate.id === id);
            if (!skill)
                throw new AsaCommandError("ASA_SKILL_UNKNOWN", `Unknown skill ${id}.`);
            const text = `---\nid: ${skill.id}\nsummary: ${skill.summary}\nversion: ${skill.version}\n---\n${skill.body}`;
            return { contents: [{ uri: req.params.uri, mimeType: "text/markdown", text }] };
        }
        if (req.params.uri.startsWith("asa://systems/") && options.commands) {
            const match = /^asa:\/\/systems\/([^/]+)(?:\/(design-system))?$/.exec(req.params.uri);
            if (!match)
                throw new AsaCommandError("ASA_RESOURCE_INVALID", "Invalid system resource URI.");
            const system = await options.commands.getSystem(match[1]);
            const value = match[2] ? system.ds : { ...system, ds: undefined };
            return { contents: [{ uri: req.params.uri, mimeType: "application/json", text: JSON.stringify(value, null, 2) }] };
        }
        if (req.params.uri.startsWith("asa://pages/") && options.commands) {
            const match = /^asa:\/\/pages\/([^/]+)(?:\/runs\/([^/]+))?$/.exec(req.params.uri);
            if (!match)
                throw new AsaCommandError("ASA_RESOURCE_INVALID", "Invalid page resource URI.");
            const value = match[2] ? await options.commands.getRun(match[2]) : await options.commands.getPage(match[1]);
            if (match[2]) {
                const revision = value;
                if (revision.pageId !== match[1])
                    throw new AsaCommandError("ASA_NOT_FOUND", "Run does not belong to this page.");
            }
            return { contents: [{ uri: req.params.uri, mimeType: "application/json", text: JSON.stringify(value, null, 2) }] };
        }
        if (req.params.uri.startsWith("asa://assets/") && options.commands) {
            const match = /^asa:\/\/assets\/([^/]+)(?:\/revisions\/(\d+))?$/.exec(req.params.uri);
            if (!match)
                throw new AsaCommandError("ASA_RESOURCE_INVALID", "Invalid asset resource URI.");
            const assetId = match[1];
            const systems = await Promise.all((await options.commands.listSystems()).map((summary) => options.commands.getSystem(summary.id)));
            const system = systems.find((candidate) => candidate.assets.some((asset) => asset.id === assetId));
            if (!system)
                throw new AsaCommandError("ASA_NOT_FOUND", "Asset not found.");
            const value = match[2]
                ? await options.commands.inspectAsset({ systemId: system.id, assetId, revision: Number(match[2]) })
                : system.assets.find((candidate) => candidate.id === assetId);
            return { contents: [{ uri: req.params.uri, mimeType: "application/json", text: JSON.stringify(value, null, 2) }] };
        }
        if (req.params.uri.startsWith("asa://archetype/")) {
            const id = req.params.uri.replace("asa://archetype/", "");
            const a = getArchetype(id);
            if (!a)
                throw new Error(`unknown archetype "${id}"`);
            const body = getArchetypeBody(id);
            const md = [
                "---",
                `id: ${a.id}`,
                `name: ${a.name}`,
                `description: ${a.description}`,
                `colorMood: ${a.colorMood}`,
                `typographyStance: ${a.typographyStance}`,
                `layoutStance: ${a.layoutStance}`,
                ...(a.permissions.length ? [`permissions: [${a.permissions.join(", ")}]`] : []),
                "---",
                "",
                body ?? `*(no dossier — the terse techniques list is all this archetype carries)*\n\n${a.techniques.map((t) => `- ${t}`).join("\n")}`,
            ].join("\n");
            return { contents: [{ uri: req.params.uri, mimeType: "text/markdown", text: md }] };
        }
        const id = req.params.uri.replace("asa://identity/", "");
        const { dtcg } = resolveIdentityFile(id);
        return { contents: [{ uri: req.params.uri, mimeType: "application/json", text: JSON.stringify(dtcg, null, 2) }] };
    });
    const prompts = [
        { name: "start-expressive-design", description: "Start a transactional expressive design pass." },
        { name: "review-responsive-composition", description: "Review narrow, medium, and wide composition evidence." },
        { name: "compare-candidates", description: "Compare valid isolated candidates and select one winner." },
        { name: "refine-selected-run", description: "Refine an immutable selected run through a new draft." },
    ];
    server.setRequestHandler(ListPromptsRequestSchema, async () => ({ prompts }));
    server.setRequestHandler(GetPromptRequestSchema, async (req) => {
        if (!prompts.some((prompt) => prompt.name === req.params.name))
            throw new Error(`unknown prompt ${req.params.name}`);
        const text = req.params.name === "start-expressive-design"
            ? "Use asa_list_systems, choose a page, call asa_begin_draft with qualityTier expressive, inspect asa_get_document, author through granular mutation tools, capture exact visual evidence, validate, and commit only when all hard gates pass."
            : req.params.name === "review-responsive-composition"
                ? "Review all three viewports for overflow, hierarchy, alignment, contrast, clipping, typography, and responsive intent. Return concrete node-level changes."
                : req.params.name === "compare-candidates"
                    ? "Compare only mechanically valid candidates. Reject near-duplicate compositions, rank visible design quality, and promote exactly one winner."
                    : "Begin from the selected immutable run, make bounded node-level improvements, validate the complete document, and commit a child revision.";
        return { description: prompts.find((prompt) => prompt.name === req.params.name).description,
            messages: [{ role: "user", content: { type: "text", text } }] };
    });
    return server;
}
/** Stdio server assembly used by the protocol-clean `src/mcp/stdio.ts` executable entrypoint. */
export async function runStdio() {
    const preview = new V7PreviewService();
    const commands = new AsaCommandService(localAuthorizationContext({ name: "stdio" }), new WorkbenchSessionManager(createDbWorkbenchStore()), createDbWorkbenchRevisionStore(), { preview, assets: createDbAssetRevisionStore(), assetArtifacts: new ObjectAssetArtifactStore(),
        renderAssetSource: createWorkbenchAssetSourceRenderer() });
    const server = createAsaMcpServer({ commands });
    server.onclose = () => { commands.close(); void preview.close(); };
    await server.connect(new StdioServerTransport());
}
//# sourceMappingURL=asa-mcp.js.map