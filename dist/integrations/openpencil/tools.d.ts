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
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { OpenPencilClient } from "./client.js";
/**
 * Build the OpenPencil tool set for an agent. Each tool's `execute` calls
 * `client.callTool(name, args)`; failures become tool errors the agent can read
 * and recover from instead of throwing out of the loop.
 *
 * The `onToolCall` callback receives every tool invocation just before it fires
 * — used by refine.ts to broadcast `refinement_tool` SSE events to the panel.
 */
export declare function buildOpenPencilTools(client: OpenPencilClient, onToolCall?: (toolName: string, args: unknown) => void): AgentTool[];
//# sourceMappingURL=tools.d.ts.map