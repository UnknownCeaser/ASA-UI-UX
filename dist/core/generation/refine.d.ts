/**
 * LEGACY — no longer wired to POST /refine (replaced by refine-html.ts, which edits the design's
 * actual HTML). Retained for the OpenPencil canvas integration surface (workbench Canvas tab).
 *
 * Refinement Agent — Phase I core.
 *
 * Translates a natural-language edit intent ("make the hero red", "add a footer
 * with three links") into a sequence of OpenPencil MCP tool calls that mutate
 * the live .pen document. This is the bridge between ASA's generation side and
 * OpenPencil's canvas — the file that makes "AI-driven editing" a real feature
 * instead of a marketing line.
 *
 * Loop shape:
 *   1. Pre-fetch current canvas JSX via get_jsx(docRef) — gives the LLM a
 *      ground-truth view of what exists *now* (prior turns may have mutated
 *      the doc; cached state in priorTurns is a memory of intent, not truth).
 *   2. Build a system prompt that grounds the agent in (a) the archetype's
 *      permissions, (b) the original prompt, (c) the current canvas JSX.
 *   3. Hand it the buildOpenPencilTools() tool set (13 tools; see tools.ts).
 *   4. Stream `tool_execution_start` / `tool_execution_end` events back out as
 *      SSE `refinement_tool` / `refinement_tool_result` events so the panel can
 *      render live "Setting fill on hero → done" status rows.
 *   5. When the agent finishes (no more tool calls, no "length" stop), return
 *      the final summary text + recorded tool calls for persistence.
 *
 * Error modes:
 *   - OpenPencil app not connected → agent's first tool call throws with a
 *     human-readable message; the agent is designed to surface that as a
 *     tool-error rather than crash, so the final assistant text will reflect
 *     the problem naturally.
 *   - LLM emits no tool calls (pure text reply) → treated as a successful turn
 *     with 0 tool calls; the assistant's text becomes the summary.
 */
import type { Archetype } from "../archetypes/types.js";
import type { ProductContext, RefinementTurn } from "../../types.js";
import type { OpenPencilClient } from "../../integrations/openpencil/client.js";
export interface RefinementToolEvent {
    toolCallId: string;
    toolName: string;
    args: unknown;
    /** Short, human-readable label for UI status rows. */
    label: string;
}
export interface RefinementToolResultEvent {
    toolCallId: string;
    toolName: string;
    isError: boolean;
    /** One-line description of the result (or the error message on failure). */
    summary: string;
}
export interface RefinementResult {
    /** Assistant's final natural-language summary of the turn. */
    summary: string;
    /** Minimal record of tool calls made, for session memory. */
    toolCalls: {
        name: string;
        args: unknown;
    }[];
}
export interface RefineVibeOptions {
    client: OpenPencilClient;
    archetype: Archetype;
    originalPrompt: string;
    productCtx: ProductContext;
    docRef: string | null;
    priorTurns: RefinementTurn[];
    newTurn: string;
    /** Fired immediately before each MCP tool is invoked. */
    onToolStart?: (event: RefinementToolEvent) => void;
    /** Fired after each tool settles (success or error). */
    onToolEnd?: (event: RefinementToolResultEvent) => void;
}
export declare function refineVibe(options: RefineVibeOptions): Promise<RefinementResult>;
//# sourceMappingURL=refine.d.ts.map