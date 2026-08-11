/**
 * OpenPencil MCP tools, wrapped as pi-agent-core `AgentTool`s.
 *
 * Each entry mirrors a tool from OpenPencil's CORE_TOOLS (registry.ts) — same
 * name, same JSON-shaped params — so the LLM's calls translate 1:1 to the
 * OpenPencil RPC surface. We deliberately expose only the subset that's useful
 * for v4.0 refinement intents ("change color", "edit text", "add a section",
 * "delete this"); EXTENDED_TOOLS (variables, vector ops, codegen) are not
 * surfaced to the agent in v4.0 to keep the tool budget tight.
 *
 * The schema literals are TypeBox values matching pi-agent-core's
 * `AgentTool<TParameters extends TSchema>` requirement.
 */
import { Type } from "@sinclair/typebox";
/**
 * Build the OpenPencil tool set for an agent. Each tool's `execute` calls
 * `client.callTool(name, args)`; failures become tool errors the agent can read
 * and recover from instead of throwing out of the loop.
 *
 * The `onToolCall` callback receives every tool invocation just before it fires
 * — used by refine.ts to broadcast `refinement_tool` SSE events to the panel.
 */
export function buildOpenPencilTools(client, onToolCall) {
    function wrap(toolName, parameters) {
        return async (toolCallId, params) => {
            onToolCall?.(toolName, params);
            try {
                const result = await client.callTool(toolName, params);
                return {
                    content: [{ type: "text", text: JSON.stringify(result) }],
                    details: result,
                };
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return {
                    content: [{ type: "text", text: `Error: ${message}` }],
                    details: { error: message },
                };
            }
        };
        void parameters; // unused inside; kept for symmetry with tool definitions
    }
    // ─── Read tools ────────────────────────────────────────────────────────────
    const getSelection = {
        name: "get_selection",
        label: "Get selection",
        description: "Returns the user's current selection in OpenPencil. Useful when the user says 'this' or 'the selected element' — call this first to learn the target node id.",
        parameters: Type.Object({}),
        execute: async (toolCallId, params) => {
            onToolCall?.("get_selection", params);
            try {
                const result = await client.getSelection();
                return {
                    content: [{ type: "text", text: JSON.stringify(result) }],
                    details: result,
                };
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return {
                    content: [{ type: "text", text: `Error: ${message}` }],
                    details: { error: message },
                };
            }
        },
    };
    const getNode = {
        name: "get_node",
        label: "Inspect node",
        description: "Get detailed properties of a node by id. Use after find_nodes to read fills, layout, text content, etc.",
        parameters: Type.Object({
            id: Type.String({ description: "Node id" }),
            depth: Type.Optional(Type.Number({ description: "Max depth of children to include (0 = node only)" })),
        }),
        execute: async (toolCallId, params) => {
            onToolCall?.("get_node", params);
            try {
                const result = await client.callTool("get_node", params);
                return {
                    content: [{ type: "text", text: JSON.stringify(result) }],
                    details: result,
                };
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return {
                    content: [{ type: "text", text: `Error: ${message}` }],
                    details: { error: message },
                };
            }
        },
    };
    const findNodes = {
        name: "find_nodes",
        label: "Find nodes",
        description: "Find nodes by name substring and/or type. Use this to locate the target of a user's instruction, e.g. `name: 'hero'` to find the hero text/frame.",
        parameters: Type.Object({
            name: Type.Optional(Type.String({ description: "Name substring (case-insensitive)" })),
            type: Type.Optional(Type.Union([
                Type.Literal("FRAME"),
                Type.Literal("RECTANGLE"),
                Type.Literal("ELLIPSE"),
                Type.Literal("TEXT"),
                Type.Literal("LINE"),
                Type.Literal("STAR"),
                Type.Literal("POLYGON"),
                Type.Literal("SECTION"),
                Type.Literal("GROUP"),
                Type.Literal("COMPONENT"),
                Type.Literal("INSTANCE"),
                Type.Literal("VECTOR"),
            ], { description: "Node type filter" })),
        }),
        execute: async (toolCallId, params) => {
            onToolCall?.("find_nodes", params);
            try {
                const result = await client.callTool("find_nodes", params);
                return {
                    content: [{ type: "text", text: JSON.stringify(result) }],
                    details: result,
                };
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return {
                    content: [{ type: "text", text: `Error: ${message}` }],
                    details: { error: message },
                };
            }
        },
    };
    const getJsx = {
        name: "get_jsx",
        label: "Get JSX of node",
        description: "Read the JSX of a node — same shorthand the render tool accepts. Use this to inspect existing structure before mutating.",
        parameters: Type.Object({
            id: Type.String({ description: "Node id" }),
        }),
        execute: async (toolCallId, params) => {
            onToolCall?.("get_jsx", params);
            try {
                const result = await client.getJsx(params);
                return {
                    content: [{ type: "text", text: JSON.stringify(result) }],
                    details: result,
                };
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return {
                    content: [{ type: "text", text: `Error: ${message}` }],
                    details: { error: message },
                };
            }
        },
    };
    // ─── Mutation tools ────────────────────────────────────────────────────────
    const setFill = {
        name: "set_fill",
        label: "Set fill",
        description: 'Set fill on a node. Solid: pass `color` only. Linear gradient: pass `color`, `color_end`, and `gradient` direction.',
        parameters: Type.Object({
            id: Type.String({ description: "Node id" }),
            color: Type.String({ description: "Color (hex). For gradient: start color." }),
            color_end: Type.Optional(Type.String({ description: "End color for gradient" })),
            gradient: Type.Optional(Type.Union([
                Type.Literal("top-bottom"),
                Type.Literal("bottom-top"),
                Type.Literal("left-right"),
                Type.Literal("right-left"),
            ], { description: "Gradient direction" })),
        }),
        execute: passthrough(client, onToolCall, "set_fill"),
    };
    const setText = {
        name: "set_text",
        label: "Set text",
        description: "Set the text content of a TEXT node.",
        parameters: Type.Object({
            id: Type.String({ description: "Text node id" }),
            text: Type.String({ description: "New text content" }),
        }),
        execute: passthrough(client, onToolCall, "set_text"),
    };
    const setLayout = {
        name: "set_layout",
        label: "Set layout",
        description: "Set auto-layout (flexbox) on a frame: direction, spacing, padding, alignment.",
        parameters: Type.Object({
            id: Type.String({ description: "Frame node id" }),
            direction: Type.Optional(Type.Union([Type.Literal("HORIZONTAL"), Type.Literal("VERTICAL")])),
            spacing: Type.Optional(Type.Number({ description: "Gap between items" })),
            padding: Type.Optional(Type.Number({ description: "Equal padding on all sides" })),
            padding_horizontal: Type.Optional(Type.Number()),
            padding_vertical: Type.Optional(Type.Number()),
            align: Type.Optional(Type.Union([
                Type.Literal("MIN"),
                Type.Literal("CENTER"),
                Type.Literal("MAX"),
                Type.Literal("SPACE_BETWEEN"),
            ], { description: "Primary axis alignment" })),
            counter_align: Type.Optional(Type.Union([
                Type.Literal("MIN"),
                Type.Literal("CENTER"),
                Type.Literal("MAX"),
                Type.Literal("STRETCH"),
            ], { description: "Cross axis alignment" })),
        }),
        execute: passthrough(client, onToolCall, "set_layout"),
    };
    const setRadius = {
        name: "set_radius",
        label: "Set corner radius",
        description: "Set corner radius. `radius` for uniform; per-corner fields for asymmetric.",
        parameters: Type.Object({
            id: Type.String({ description: "Node id" }),
            radius: Type.Optional(Type.Number()),
            top_left: Type.Optional(Type.Number()),
            top_right: Type.Optional(Type.Number()),
            bottom_right: Type.Optional(Type.Number()),
            bottom_left: Type.Optional(Type.Number()),
        }),
        execute: passthrough(client, onToolCall, "set_radius"),
    };
    const updateNode = {
        name: "update_node",
        label: "Update node",
        description: "Generic node updater: position, size, opacity, visibility, text, font size/weight, name.",
        parameters: Type.Object({
            id: Type.String({ description: "Node id" }),
            x: Type.Optional(Type.Number()),
            y: Type.Optional(Type.Number()),
            width: Type.Optional(Type.Number()),
            height: Type.Optional(Type.Number()),
            opacity: Type.Optional(Type.Number({ minimum: 0, maximum: 1 })),
            corner_radius: Type.Optional(Type.Number({ minimum: 0 })),
            visible: Type.Optional(Type.Boolean()),
            text: Type.Optional(Type.String()),
            font_size: Type.Optional(Type.Number({ minimum: 1 })),
            font_weight: Type.Optional(Type.Number({ minimum: 100, maximum: 900 })),
            name: Type.Optional(Type.String()),
        }),
        execute: passthrough(client, onToolCall, "update_node"),
    };
    const nodeResize = {
        name: "node_resize",
        label: "Resize node",
        description: "Resize a node to specific width/height.",
        parameters: Type.Object({
            id: Type.String({ description: "Node id" }),
            width: Type.Number({ description: "New width" }),
            height: Type.Number({ description: "New height" }),
        }),
        execute: passthrough(client, onToolCall, "node_resize"),
    };
    const reparentNode = {
        name: "reparent_node",
        label: "Reparent node",
        description: "Move a node to a different parent.",
        parameters: Type.Object({
            id: Type.String({ description: "Node id to move" }),
            parent_id: Type.String({ description: "Destination parent node id" }),
            index: Type.Optional(Type.Number({ description: "Insertion index in parent" })),
        }),
        execute: passthrough(client, onToolCall, "reparent_node"),
    };
    const deleteNode = {
        name: "delete_node",
        label: "Delete node",
        description: "Permanently delete a node.",
        parameters: Type.Object({
            id: Type.String({ description: "Node id to delete" }),
        }),
        execute: passthrough(client, onToolCall, "delete_node"),
    };
    const render = {
        name: "render",
        label: "Render JSX",
        description: "Render OpenPencil JSX shorthand into the document. Use `replace_id` to swap a node, `parent_id` to insert into a frame. Example: `<Frame name=\"Card\" w={320} flex=\"col\" gap={16} p={24} bg=\"#FFF\" rounded={16}><Text size={18} weight=\"bold\">Title</Text></Frame>`. Prefer mutation tools for small edits — only render new structure when adding sections or replacing whole subtrees.",
        parameters: Type.Object({
            jsx: Type.String({ description: "OpenPencil JSX shorthand" }),
            replace_id: Type.Optional(Type.String({ description: "Node id to replace (preserves position)" })),
            parent_id: Type.Optional(Type.String({ description: "Parent node id to render into" })),
            insert_index: Type.Optional(Type.Number({ description: "Insertion index" })),
            x: Type.Optional(Type.Number()),
            y: Type.Optional(Type.Number()),
        }),
        execute: passthrough(client, onToolCall, "render"),
    };
    return [
        getSelection,
        getNode,
        findNodes,
        getJsx,
        setFill,
        setText,
        setLayout,
        setRadius,
        updateNode,
        nodeResize,
        reparentNode,
        deleteNode,
        render,
    ];
}
// ─── Helpers ────────────────────────────────────────────────────────────────
/**
 * Builds a generic `AgentTool.execute` that proxies to OpenPencil's RPC. Each
 * mutation tool follows the same shape — call the named tool, JSON-stringify
 * the result for the LLM to read, surface errors as tool errors (not throws)
 * so the agent can reason about them and try a different approach.
 */
function passthrough(client, onToolCall, toolName) {
    return async (_toolCallId, params) => {
        onToolCall?.(toolName, params);
        try {
            const result = await client.callTool(toolName, params);
            return {
                content: [{ type: "text", text: JSON.stringify(result) }],
                details: result,
            };
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            return {
                content: [{ type: "text", text: `Error: ${message}` }],
                details: { error: message },
            };
        }
    };
}
//# sourceMappingURL=tools.js.map