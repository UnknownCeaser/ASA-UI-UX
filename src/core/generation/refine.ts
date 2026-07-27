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

import { Agent } from "@earendil-works/pi-agent-core";
import type { Archetype } from "../archetypes/types.js";
import type { ProductContext, RefinementTurn } from "../../types.js";
import type { OpenPencilClient } from "../../integrations/openpencil/client.js";
import { buildOpenPencilTools } from "../../integrations/openpencil/tools.js";
import { getAsaApiKey, getAsaModel } from "./model-config.js";

// ─── Public surface ───────────────────────────────────────────────────────────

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
  toolCalls: { name: string; args: unknown }[];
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

// ─── Prompt assembly ──────────────────────────────────────────────────────────

function renderPriorTurns(turns: RefinementTurn[]): string {
  if (turns.length === 0) return "(this is the first refinement turn)";
  return turns
    .map((t, i) => {
      const tools =
        t.toolCalls.length > 0
          ? `  tools: ${t.toolCalls.map((c) => c.name).join(", ")}`
          : "  (no tool calls — text-only response)";
      return [
        `Turn ${i + 1}:`,
        `  user: ${t.user}`,
        `  assistant: ${t.assistantSummary}`,
        tools,
      ].join("\n");
    })
    .join("\n\n");
}

function buildSystemPrompt(
  archetype: Archetype,
  originalPrompt: string,
  productCtx: ProductContext,
  priorTurns: RefinementTurn[],
  canvasJsx: string | null,
): string {
  const permissions =
    archetype.permissions.length > 0
      ? archetype.permissions.map((p) => `  - ${p}`).join("\n")
      : "  (no explicit rule-breaking permissions)";
  const techniques =
    archetype.techniques.length > 0
      ? archetype.techniques.map((t) => `  - ${t}`).join("\n")
      : "  (none declared)";

  const canvasBlock =
    canvasJsx && canvasJsx.trim().length > 0
      ? `<current_canvas_jsx>\n${canvasJsx}\n</current_canvas_jsx>`
      : `<current_canvas_jsx>\n(canvas state unavailable — call get_selection or find_nodes to discover node ids before mutating)\n</current_canvas_jsx>`;

  return `You are ASA's refinement agent. You edit a live design inside OpenPencil by calling the tools provided. Every edit you make must flow through these tools — do not invent node ids, and prefer reading state over guessing.

<archetype>
  id: ${archetype.id}
  name: ${archetype.name}
  description: ${archetype.description}
  color mood: ${archetype.colorMood}
  typography stance: ${archetype.typographyStance}
  layout stance: ${archetype.layoutStance}
</archetype>

<archetype_permissions>
${permissions}
</archetype_permissions>

<archetype_signature_techniques>
${techniques}
</archetype_signature_techniques>

<original_prompt>
${originalPrompt}
</original_prompt>

<product_context>
  product type: ${productCtx.productRow["Product Type"] || "(unspecified)"}
  keywords: ${productCtx.productRow.Keywords || "(unspecified)"}
  landing pattern: ${productCtx.productRow["Landing Page Pattern"] || "(unspecified)"}
</product_context>

<prior_turns>
${renderPriorTurns(priorTurns)}
</prior_turns>

${canvasBlock}

<tooling_guidance>
  - For small edits (color, text, spacing), prefer the targeted mutation tools: set_fill, set_text, set_layout, set_radius, update_node, node_resize.
  - For adding or replacing whole sections, use render with OpenPencil JSX shorthand. Use replace_id to swap a subtree in place; use parent_id to insert a child.
  - If the user says "this" or "the selected one", call get_selection first.
  - If you don't see a node id you need, call find_nodes by name or type before acting.
  - Keep changes minimal and faithful to the archetype — do not rewrite the whole canvas when one tool call would suffice.
  - After you make your edits, reply with a short summary of what changed (one sentence per meaningful change).
</tooling_guidance>`;
}

// ─── Canvas state fetch ───────────────────────────────────────────────────────

async function fetchCanvasJsx(
  client: OpenPencilClient,
  docRef: string | null,
): Promise<string | null> {
  if (!docRef) return null;
  try {
    const res = await client.getJsx({ id: docRef });
    return res?.jsx ?? null;
  } catch (err) {
    console.warn(
      `[asa] refine: could not pre-fetch canvas JSX for docRef=${docRef}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return null;
  }
}

// ─── Result summarization ─────────────────────────────────────────────────────

type AssistantContentBlock = { type: string; text?: string };
type AssistantMsg = { role: "assistant"; content: AssistantContentBlock[] };

/**
 * Pull the agent's final assistant text. Each turn may emit multiple assistant
 * messages (one per LLM round before tool-use cycles); we concatenate text from
 * the LAST assistant message, which by convention contains the summary after
 * tools are done.
 */
function extractFinalText(agent: Agent): string {
  const messages = agent.state.messages as unknown as AssistantMsg[];
  const assistantMessages = messages.filter((m) => m.role === "assistant");
  if (assistantMessages.length === 0) return "";
  const last = assistantMessages[assistantMessages.length - 1]!;
  return last.content
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("")
    .trim();
}

function toolLabel(toolName: string, args: unknown): string {
  const id =
    args && typeof args === "object" && "id" in (args as Record<string, unknown>)
      ? String((args as Record<string, unknown>)["id"] ?? "")
      : "";
  const suffix = id ? ` on ${id}` : "";
  switch (toolName) {
    case "get_selection":
      return "Reading selection";
    case "get_node":
      return `Inspecting node${suffix}`;
    case "find_nodes":
      return "Searching nodes";
    case "get_jsx":
      return `Reading JSX${suffix}`;
    case "set_fill":
      return `Updating fill${suffix}`;
    case "set_text":
      return `Updating text${suffix}`;
    case "set_layout":
      return `Updating layout${suffix}`;
    case "set_radius":
      return `Updating radius${suffix}`;
    case "update_node":
      return `Updating node${suffix}`;
    case "node_resize":
      return `Resizing node${suffix}`;
    case "reparent_node":
      return `Reparenting node${suffix}`;
    case "delete_node":
      return `Deleting node${suffix}`;
    case "render":
      return "Rendering new JSX";
    default:
      return toolName;
  }
}

function summarizeToolResult(
  toolName: string,
  result: unknown,
  isError: boolean,
): string {
  if (isError) {
    const errMsg = extractErrorMessage(result);
    return errMsg ? `Error: ${errMsg}` : "Error";
  }
  if (toolName === "render" && result && typeof result === "object") {
    const r = result as { details?: { id?: string; name?: string } };
    if (r.details?.id) {
      return `Rendered ${r.details.name ?? "node"} (${r.details.id})`;
    }
  }
  return "Done";
}

function extractErrorMessage(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const r = result as {
    details?: { error?: string };
    content?: Array<{ type: string; text?: string }>;
  };
  if (r.details?.error) return r.details.error;
  const textBlock = r.content?.find((c) => c.type === "text");
  return textBlock?.text ?? null;
}

// ─── The refinement call ──────────────────────────────────────────────────────

export async function refineVibe(
  options: RefineVibeOptions,
): Promise<RefinementResult> {
  const {
    client,
    archetype,
    originalPrompt,
    productCtx,
    docRef,
    priorTurns,
    newTurn,
    onToolStart,
    onToolEnd,
  } = options;

  const canvasJsx = await fetchCanvasJsx(client, docRef);
  const systemPrompt = buildSystemPrompt(
    archetype,
    originalPrompt,
    productCtx,
    priorTurns,
    canvasJsx,
  );
  const model = getAsaModel("generation");
  const explicitApiKey = getAsaApiKey("generation");

  const recordedCalls: { name: string; args: unknown }[] = [];

  const tools = buildOpenPencilTools(client, (toolName, args) => {
    recordedCalls.push({ name: toolName, args });
  });

  const agent = new Agent({
    initialState: { systemPrompt, model, tools },
    ...(explicitApiKey ? { getApiKey: () => explicitApiKey } : {}),
  });

  // Surface tool lifecycle to the caller as SSE-friendly events.
  agent.subscribe((event) => {
    if (event.type === "tool_execution_start") {
      onToolStart?.({
        toolCallId: event.toolCallId,
        toolName: event.toolName,
        args: event.args,
        label: toolLabel(event.toolName, event.args),
      });
    } else if (event.type === "tool_execution_end") {
      onToolEnd?.({
        toolCallId: event.toolCallId,
        toolName: event.toolName,
        isError: event.isError,
        summary: summarizeToolResult(event.toolName, event.result, event.isError),
      });
    }
  });

  await agent.prompt(newTurn);

  const finalText = extractFinalText(agent);
  const summary = finalText.length > 0
    ? finalText
    : recordedCalls.length > 0
      ? `Ran ${recordedCalls.length} tool call${recordedCalls.length === 1 ? "" : "s"}.`
      : "No changes.";

  return {
    summary,
    toolCalls: recordedCalls,
  };
}
