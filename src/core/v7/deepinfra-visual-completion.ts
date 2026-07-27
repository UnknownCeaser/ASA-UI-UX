import type {
  AssistantMessage,
  Context,
  ImageContent,
  Model,
  SimpleStreamOptions,
  TextContent,
  ToolCall,
} from "@earendil-works/pi-ai/compat";

interface DeepInfraChatResponse {
  id?: string;
  model?: string;
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        id?: string;
        function?: { name?: string; arguments?: unknown; input?: unknown };
        arguments?: unknown;
        input?: unknown;
      }>;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    estimated_cost?: number;
    prompt_tokens_details?: { cached_tokens?: number } | null;
  };
  error?: { message?: string };
  detail?: unknown;
}

interface DeepInfraAnthropicResponse {
  id?: string;
  model?: string;
  stop_reason?: string | null;
  content?: Array<
    | { type: "text"; text?: string }
    | { type: "tool_use"; id?: string; name?: string; input?: unknown }
  >;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_read_input_tokens?: number;
    cache_creation_input_tokens?: number;
    estimated_cost?: number;
  };
  error?: { message?: string };
  detail?: unknown;
}

type Fetch = typeof globalThis.fetch;

function errorText(value: unknown): string {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return (text || "unknown provider error").replace(/\s+/g, " ").slice(0, 1_000);
}

function userContent(content: string | readonly (TextContent | ImageContent)[], systemPrompt?: string): unknown {
  const parts = typeof content === "string" ? [{ type: "text" as const, text: content }] : content;
  return parts.map((part, index) => part.type === "image"
    ? { type: "image_url", image_url: { url: `data:${part.mimeType};base64,${part.data}` } }
    : {
        type: "text",
        text: index === 0 && systemPrompt ? `${systemPrompt}\n\n${part.text}` : part.text,
      });
}

function anthropicUserContent(content: string | readonly (TextContent | ImageContent)[]): unknown {
  const parts = typeof content === "string" ? [{ type: "text" as const, text: content }] : content;
  return parts.map((part) => part.type === "image"
    ? {
        type: "image",
        source: { type: "base64", media_type: part.mimeType, data: part.data },
      }
    : { type: "text", text: part.text });
}

function usageFor(
  model: Model<any>,
  input: number,
  output: number,
  cacheRead: number,
  cacheWrite: number,
  estimated?: number,
): AssistantMessage["usage"] {
  const billableInput = Math.max(0, input - cacheRead);
  const inputCost = billableInput * model.cost.input / 1_000_000;
  const outputCost = output * model.cost.output / 1_000_000;
  const cacheReadCost = cacheRead * model.cost.cacheRead / 1_000_000;
  const cacheWriteCost = cacheWrite * model.cost.cacheWrite / 1_000_000;
  const total = typeof estimated === "number" && Number.isFinite(estimated)
    ? estimated
    : inputCost + outputCost + cacheReadCost + cacheWriteCost;
  return {
    input: billableInput,
    output,
    cacheRead,
    cacheWrite,
    totalTokens: billableInput + output + cacheRead + cacheWrite,
    cost: { input: inputCost, output: outputCost, cacheRead: cacheReadCost, cacheWrite: cacheWriteCost, total },
  };
}

/**
 * DeepInfra's Anthropic-compatible non-streaming transport. The partner endpoint accepts Anthropic's
 * native image and named-tool shapes, while avoiding the long-lived SSE behavior seen in calibration.
 */
export async function completeDeepInfraAnthropicVisualJudgement(
  model: Model<any>,
  context: Context,
  options: SimpleStreamOptions & { toolChoice?: unknown } = {},
  deps: { fetch?: Fetch; now?: () => number } = {},
): Promise<AssistantMessage> {
  const apiKey = options.apiKey?.trim();
  if (!apiKey) throw new Error("DeepInfra Anthropic visual completion requires an explicit API key.");
  const userMessages = context.messages.filter((message) => message.role === "user");
  if (userMessages.length !== 1 || !context.tools || context.tools.length !== 1) {
    throw new Error("DeepInfra Anthropic visual completion requires one user message and one governed tool.");
  }
  const tool = context.tools[0]!;
  const endpoint = `${model.baseUrl.replace(/\/$/, "")}/v1/messages`;
  const response = await (deps.fetch ?? globalThis.fetch)(endpoint, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    signal: options.signal ?? AbortSignal.timeout(120_000),
    body: JSON.stringify({
      model: model.id,
      stream: false,
      max_tokens: options.maxTokens ?? 2_048,
      temperature: options.temperature ?? 0,
      ...(context.systemPrompt ? { system: context.systemPrompt } : {}),
      messages: [{ role: "user", content: anthropicUserContent(userMessages[0]!.content) }],
      tools: [{ name: tool.name, description: tool.description, input_schema: tool.parameters }],
      tool_choice: { type: "tool", name: tool.name },
    }),
  });
  const body = await response.json() as DeepInfraAnthropicResponse;
  if (!response.ok) {
    throw new Error(`DeepInfra Anthropic visual completion failed (${response.status}): ${errorText(body.error ?? body.detail)}`);
  }
  if (body.error) throw new Error(`DeepInfra Anthropic visual completion failed: ${errorText(body.error)}`);
  const content: AssistantMessage["content"] = [];
  for (const [index, part] of (body.content ?? []).entries()) {
    if (part.type === "text" && part.text) content.push({ type: "text", text: part.text });
    if (part.type === "tool_use") {
      if (!part.input || typeof part.input !== "object" || Array.isArray(part.input)) {
        throw new Error(`DeepInfra Anthropic visual completion returned malformed tool input (index: ${index}).`);
      }
      content.push({
        type: "toolCall",
        id: part.id ?? `deepinfra_anthropic_visual_${index}`,
        name: part.name ?? "",
        arguments: part.input as Record<string, unknown>,
      });
    }
  }
  const input = Math.max(0, body.usage?.input_tokens ?? 0);
  const output = Math.max(0, body.usage?.output_tokens ?? 0);
  const cacheRead = Math.min(input, Math.max(0, body.usage?.cache_read_input_tokens ?? 0));
  const cacheWrite = Math.max(0, body.usage?.cache_creation_input_tokens ?? 0);
  return {
    role: "assistant",
    content,
    api: model.api,
    provider: model.provider,
    model: model.id,
    ...(body.model ? { responseModel: body.model } : {}),
    ...(body.id ? { responseId: body.id } : {}),
    usage: usageFor(model, input, output, cacheRead, cacheWrite, body.usage?.estimated_cost),
    stopReason: body.stop_reason === "tool_use" ? "toolUse" : body.stop_reason === "max_tokens" ? "length" : "stop",
    timestamp: (deps.now ?? Date.now)(),
  };
}

/**
 * DeepInfra's partner-model non-streaming path. Its Sonnet 5 streaming response currently omits the
 * terminal OpenAI finish_reason consumed by pi-ai, while the documented non-streaming endpoint returns
 * ordinary tool_calls. Keep this adapter narrow and preserve the same fail-closed structured contract.
 */
export async function completeDeepInfraVisualJudgement(
  model: Model<any>,
  context: Context,
  options: SimpleStreamOptions & { toolChoice?: unknown } = {},
  deps: { fetch?: Fetch; now?: () => number } = {},
): Promise<AssistantMessage> {
  const apiKey = options.apiKey?.trim();
  if (!apiKey) throw new Error("DeepInfra visual completion requires an explicit API key.");
  const userMessages = context.messages.filter((message) => message.role === "user");
  if (userMessages.length !== 1 || !context.tools || context.tools.length !== 1) {
    throw new Error("DeepInfra visual completion requires one user message and one governed tool.");
  }
  const tool = context.tools[0]!;
  const endpoint = `${model.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const response = await (deps.fetch ?? globalThis.fetch)(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    signal: options.signal ?? AbortSignal.timeout(120_000),
    body: JSON.stringify({
      model: model.id,
      stream: false,
      max_tokens: options.maxTokens ?? 2_048,
      temperature: options.temperature ?? 0.2,
      messages: [{
        role: "user",
        content: userContent(userMessages[0]!.content, context.systemPrompt),
      }],
      tools: [{
        type: "function",
        function: { name: tool.name, description: tool.description, parameters: tool.parameters },
      }],
      // DeepInfra documents auto/none—not named forcing. The caller still rejects any response that
      // does not contain the one exact governed call, so provider permissiveness cannot become acceptance.
      tool_choice: "auto",
    }),
  });
  const body = await response.json() as DeepInfraChatResponse;
  if (!response.ok) throw new Error(`DeepInfra visual completion failed (${response.status}): ${errorText(body.error ?? body.detail)}`);
  if (body.error) throw new Error(`DeepInfra visual completion failed: ${errorText(body.error)}`);
  const choice = body.choices?.[0];
  if (!choice?.message) throw new Error("DeepInfra visual completion returned no assistant message.");
  const content: AssistantMessage["content"] = [];
  if (choice.message.content) content.push({ type: "text", text: choice.message.content });
  for (const [index, call] of (choice.message.tool_calls ?? []).entries()) {
    let args: Record<string, unknown>;
    const rawArguments = call.function?.arguments ?? call.function?.input ?? call.arguments ?? call.input;
    try {
      const parsed = typeof rawArguments === "string" ? JSON.parse(rawArguments) : rawArguments;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      args = parsed as Record<string, unknown>;
    } catch {
      const toolKeys = Object.keys(call).slice(0, 8).join(",") || "none";
      const functionKeys = call.function ? Object.keys(call.function).slice(0, 8).join(",") : "none";
      throw new Error(
        `DeepInfra visual completion returned missing or malformed tool arguments ` +
        `(tool keys: ${toolKeys}; function keys: ${functionKeys}; finish: ${choice.finish_reason ?? "none"}; output tokens: ${body.usage?.completion_tokens ?? 0}).`,
      );
    }
    content.push({
      type: "toolCall",
      id: call.id ?? `deepinfra_visual_${index}`,
      name: call.function?.name ?? "",
      arguments: args,
    } satisfies ToolCall);
  }
  const input = Math.max(0, body.usage?.prompt_tokens ?? 0);
  const output = Math.max(0, body.usage?.completion_tokens ?? 0);
  const cacheRead = Math.min(input, Math.max(0, body.usage?.prompt_tokens_details?.cached_tokens ?? 0));
  return {
    role: "assistant",
    content,
    api: model.api,
    provider: model.provider,
    model: model.id,
    ...(body.model ? { responseModel: body.model } : {}),
    ...(body.id ? { responseId: body.id } : {}),
    usage: {
      ...usageFor(model, input, output, cacheRead, 0, body.usage?.estimated_cost),
      totalTokens: body.usage?.total_tokens ?? input + output,
    },
    stopReason: content.some((part) => part.type === "toolCall")
      ? "toolUse"
      : choice.finish_reason === "length" ? "length" : "stop",
    timestamp: (deps.now ?? Date.now)(),
  };
}
