import { Agent, type AgentTool } from "@earendil-works/pi-agent-core";
import { streamSimple } from "@earendil-works/pi-ai/compat";
import { getAsaApiKey, getAsaModel } from "../generation/model-config.js";
import type { JobCostMeter } from "../generation/cost-meter.js";

export interface AuthoringToolEvent {
  toolCallId: string;
  toolName: string;
  args: unknown;
}

export interface AuthoringRunContext {
  systemPrompt: string;
  userTurn: string;
  tools: AgentTool<any>[];
  maxToolCalls: number;
  meter?: JobCostMeter;
  onToolStart?: (event: AuthoringToolEvent) => void;
}

export interface AuthoringRunResult {
  summary: string;
  toolCalls: Array<{ name: string; args: unknown }>;
}

export type RunAuthoringAgent = (context: AuthoringRunContext) => Promise<AuthoringRunResult>;

const GOVERNED_OPENING_REJECTION_LIMIT = 3;

export class GovernedOpeningToolState {
  #styleCommitted = false;
  #substantiveMutationAccepted = false;
  #consecutiveRejections = 0;

  stalled(): boolean {
    return this.#consecutiveRejections >= GOVERNED_OPENING_REJECTION_LIMIT;
  }

  nextRequiredTool(): "commitStyleChoice" | "setProps" | undefined {
    if (this.stalled()) return undefined;
    return !this.#styleCommitted
      ? "commitStyleChoice"
      : !this.#substantiveMutationAccepted
        ? "setProps"
        : undefined;
  }

  observe(toolName: string, result: unknown, isError: boolean): void {
    const accepted = !isError && (result as { details?: { accepted?: boolean } } | undefined)?.details?.accepted === true;
    const wasRequired = toolName === this.nextRequiredTool();
    if (accepted && toolName === "commitStyleChoice") this.#styleCommitted = true;
    if (accepted && ["setProps", "setPropsBatch", "addNode", "replaceNode", "moveNode", "bindAsset", "setArtistryIntent"].includes(toolName)) {
      this.#substantiveMutationAccepted = true;
    }
    if (accepted) this.#consecutiveRejections = 0;
    else if (wasRequired) this.#consecutiveRejections += 1;
  }
}

export function selectAuthoringPhaseTools<T extends { name: string }>(
  allTools: readonly T[],
  requiredTool: "commitStyleChoice" | "setProps" | undefined,
): T[] {
  if (!requiredTool) return [...allTools];
  const selected = allTools.filter((tool) => tool.name === requiredTool);
  if (selected.length !== 1) {
    throw new Error(`Governed authoring tool ${requiredTool} is not uniquely present in the tool catalog.`);
  }
  return selected;
}

export function shouldForceGovernedOpeningTools(
  provider: string,
  api: string,
  tools: readonly { name: string }[],
): boolean {
  return provider === "xai" && api === "openai-completions" &&
    tools.some((tool) => tool.name === "commitStyleChoice") &&
    tools.some((tool) => tool.name === "setProps");
}

export function isRetryableAuthoringTransportFailure(
  provider: string,
  promptError: unknown,
  lastAssistant?: { stopReason?: string; errorMessage?: string },
): boolean {
  if (provider !== "xai") return false;
  const detail = promptError instanceof Error
    ? promptError.message
    : lastAssistant?.errorMessage ?? "";
  return (promptError !== undefined || lastAssistant?.stopReason === "error") &&
    (/connection error/i.test(detail) ||
      /required function .+ is not present in the provided tools/i.test(detail));
}

export function isMissingForcedAuthoringToolFailure(error: unknown): boolean {
  const detail = error instanceof Error ? error.message : String(error ?? "");
  return /required function .+ is not present in the provided tools/i.test(detail);
}

export const runDefaultAuthoringAgent: RunAuthoringAgent = async (context) => {
  const model = getAsaModel("generation");
  const apiKey = getAsaApiKey("generation");
  const calls: Array<{ name: string; args: unknown }> = [];
  const openingTools = new GovernedOpeningToolState();
  const forceGovernedOpeningTools = shouldForceGovernedOpeningTools(model.provider, model.api, context.tools);
  let enableGovernedOpeningToolChoice = forceGovernedOpeningTools;
  const providerTools = (): AgentTool<any>[] => selectAuthoringPhaseTools(
    context.tools,
    forceGovernedOpeningTools ? openingTools.nextRequiredTool() : undefined,
  );
  const agent = new Agent({
    initialState: {
      systemPrompt: context.systemPrompt,
      model,
      tools: providerTools() as never,
      thinkingLevel: model.reasoning ? "low" : "off",
    },
    ...(apiKey ? { getApiKey: () => apiKey } : {}),
    ...(forceGovernedOpeningTools ? {
      streamFn: (activeModel, activeContext, options) => {
        context.meter?.assertCanStartCall();
        const requiredTool = enableGovernedOpeningToolChoice ? openingTools.nextRequiredTool() : undefined;
        return streamSimple(activeModel, activeContext, {
          ...options,
          ...(requiredTool ? { toolChoice: { type: "function", function: { name: requiredTool } } } : {}),
        } as never);
      },
      afterToolCall: async ({ toolCall, result, isError }) => {
        openingTools.observe(toolCall.name, result, isError);
        agent.state.tools = providerTools() as never;
        return undefined;
      },
      prepareNextTurnWithContext: ({ context: activeContext }) => ({
        context: { ...activeContext, tools: providerTools() as never },
      }),
    } : {}),
    toolExecution: "sequential",
  });
  let budgetHit = false;
  agent.subscribe((event) => {
    if (event.type !== "tool_execution_start") return;
    calls.push({ name: event.toolName, args: event.args });
    context.onToolStart?.({ toolCallId: event.toolCallId, toolName: event.toolName, args: event.args });
    if (calls.length > context.maxToolCalls) {
      budgetHit = true;
      agent.abort();
    }
  });
  type AuthoringAssistantMessage = {
    role: string;
    content: Array<{ type: string; text?: string }>;
    stopReason?: string;
    errorMessage?: string;
  };
  const messages = (): AuthoringAssistantMessage[] =>
    agent.state.messages as unknown as AuthoringAssistantMessage[];
  const lastAssistant = (): AuthoringAssistantMessage | undefined =>
    [...messages()].reverse().find((message) => message.role === "assistant");
  let promptError: unknown;
  try {
    await agent.prompt(context.userTurn);
  } catch (error) {
    promptError = error;
  }
  const firstFailure = promptError ?? lastAssistant()?.errorMessage;
  if (isRetryableAuthoringTransportFailure(model.provider, promptError, lastAssistant())) {
    if (isMissingForcedAuthoringToolFailure(firstFailure)) enableGovernedOpeningToolChoice = false;
    promptError = undefined;
    try {
      await agent.prompt(
        "The provider connection dropped after the accepted operations already present in this session. " +
        "Continue from the durable in-memory document, satisfy any remaining requirements, and finish with a short summary. " +
        "Do not repeat accepted edits.",
      );
    } catch (error) {
      promptError = error;
    }
  }
  context.meter?.recordMessages("generation", model.id, agent.state.messages);
  const callBreakdown = [...calls.reduce((counts, call) => counts.set(call.name, (counts.get(call.name) ?? 0) + 1), new Map<string, number>())]
    .map(([name, count]) => `${name}=${count}`).join(", ");
  if (budgetHit) {
    return {
      summary: `Authoring stopped at the ${context.maxToolCalls}-call budget (${callBreakdown || "no recorded tools"}); the committed document stands.`,
      toolCalls: calls,
    };
  }
  if (promptError) throw promptError;
  const last = lastAssistant();
  if (last?.stopReason === "error" || last?.stopReason === "aborted") {
    throw new Error(
      `Schema authoring provider ${last.stopReason} after ${calls.length} accepted tool call(s)` +
      `${callBreakdown ? ` (${callBreakdown})` : ""}: ` +
      `${last.errorMessage || "No provider error detail was returned."}`,
    );
  }
  const summary = (last?.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? "").join("").trim();
  return { summary, toolCalls: calls };
};
