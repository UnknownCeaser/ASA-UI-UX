/**
 * Central model configuration for all ASA LLM calls.
 *
 * Per-role provider routing: each role (generation, brief, manifesto, critique,
 * visual-judge, archetype-select) can be on a different provider. Set `ASA_{ROLE}_PROVIDER`
 * to override the global `ASA_PROVIDER` for one role — useful when you want
 * Haiku for fast archetype scoring but MiniMax M2.7 (via NVIDIA) for the
 * creative-heavy vibe composition.
 *
 * Environment variables:
 *   Global:
 *     ASA_PROVIDER                   — default for all roles (default: "anthropic")
 *   Per-role provider overrides (all optional):
 *     ASA_GENERATION_PROVIDER        — "anthropic" | "openrouter" | "nvidia" | "zai" | "deepinfra" | "xai"
 *     ASA_BRIEF_PROVIDER
 *     ASA_MANIFESTO_PROVIDER
 *     ASA_CRITIQUE_PROVIDER
 *     ASA_VISUAL_JUDGE_PROVIDER
 *     ASA_ARCHETYPE_PROVIDER
 *   Per-role model overrides (optional):
 *     ASA_GENERATION_MODEL           — HTML generation model ID
 *     ASA_BRIEF_MODEL                — Design brief model ID (extended thinking)
 *     ASA_MANIFESTO_MODEL            — v3 diversity manifesto (deprecated in v4)
 *     ASA_CRITIQUE_MODEL             — Critique pass model ID
 *     ASA_VISUAL_JUDGE_MODEL         — Phase 3 rendered-distinctiveness vision model ID
 *     ASA_ARCHETYPE_MODEL            — v4 archetype selection (fast/cheap)
 *   API keys (one per provider actually used):
 *     ANTHROPIC_API_KEY              — provider=anthropic
 *     OPENROUTER_API_KEY             — provider=openrouter
 *     NVIDIA_API_KEY                 — provider=nvidia
 *     ZAI_API_KEY                    — provider=zai
 *     DEEPINFRA_API_KEY              — provider=deepinfra
 *     XAI_API_KEY                    — provider=xai
 *
 * NVIDIA + Z.ai route through their OpenAI-compatible endpoints; DeepInfra uses that route for its
 * ordinary catalog and its Anthropic-compatible endpoint for `anthropic/*` partner models. None is in
 * pi-ai's built-in env-api-key map, so
 * callers MUST pass the api key explicitly (see `getAsaApiKey` /
 * EXPLICIT_KEY_ENV). To run ASA on Z.ai (GLM): set ASA_PROVIDER=zai and
 * ZAI_API_KEY (default model glm-5.2). To run ASA on DeepInfra (Qwen): set
 * ASA_PROVIDER=deepinfra and DEEPINFRA_API_KEY (default model Qwen/Qwen3.5-122B-A10B). DeepInfra
 * multimodal partner models are capability-allowlisted below from their published model metadata.
 */

import { getModel } from "@earendil-works/pi-ai/compat";
import type { KnownProvider, Model } from "@earendil-works/pi-ai/compat";

type AsaRole = "generation" | "brief" | "manifesto" | "critique" | "visual-judge" | "archetype-select";

const PROVIDERS = ["anthropic", "openrouter", "nvidia", "zai", "deepinfra", "xai"] as const;
type AsaProvider = (typeof PROVIDERS)[number];

function isAsaProvider(s: string): s is AsaProvider {
  return (PROVIDERS as readonly string[]).includes(s);
}

/** Providers NOT in pi-ai's env-api-key map → the key must be passed to callers explicitly. */
const EXPLICIT_KEY_ENV: Partial<Record<AsaProvider, string>> = {
  nvidia: "NVIDIA_API_KEY",
  zai: "ZAI_API_KEY",
  deepinfra: "DEEPINFRA_API_KEY",
};

const ROLES: AsaRole[] = ["generation", "brief", "manifesto", "critique", "visual-judge", "archetype-select"];

const DEFAULTS: Record<AsaProvider, Record<AsaRole, string>> = {
  anthropic: {
    generation: "claude-sonnet-4-6",
    brief: "claude-sonnet-4-6",
    manifesto: "claude-haiku-4-5-20251001",
    critique: "claude-sonnet-4-6",
    "visual-judge": "claude-sonnet-4-6",
    "archetype-select": "claude-haiku-4-5-20251001",
  },
  openrouter: {
    generation: "anthropic/claude-sonnet-4.6",
    brief: "anthropic/claude-sonnet-4.6",
    manifesto: "anthropic/claude-haiku-4.5",
    critique: "anthropic/claude-sonnet-4.6",
    "visual-judge": "anthropic/claude-sonnet-4.6",
    "archetype-select": "anthropic/claude-haiku-4.5",
  },
  nvidia: {
    generation: "minimaxai/minimax-m2.7",
    brief: "minimaxai/minimax-m2.7",
    manifesto: "minimaxai/minimax-m2.7",
    critique: "minimaxai/minimax-m2.7",
    "visual-judge": "minimaxai/minimax-m2.7",
    "archetype-select": "minimaxai/minimax-m2.7",
  },
  // Z.ai (GLM) — OpenAI-compatible. glm-5.2 everywhere; override e.g. ASA_ARCHETYPE_MODEL for a
  // cheaper model on the fast/cheap roles.
  zai: {
    generation: "glm-5.2",
    brief: "glm-5.2",
    manifesto: "glm-5.2",
    critique: "glm-5.2",
    "visual-judge": "glm-5.2",
    "archetype-select": "glm-5.2",
  },
  // DeepInfra — Qwen3.5 through its OpenAI-compatible catalog by default; partner-model overrides may
  // select a native-compatible transport (for example Anthropic Messages for the Phase 3 visual judge).
  deepinfra: {
    generation: "Qwen/Qwen3.5-122B-A10B",
    brief: "Qwen/Qwen3.5-122B-A10B",
    manifesto: "Qwen/Qwen3.5-122B-A10B",
    critique: "Qwen/Qwen3.5-122B-A10B",
    "visual-judge": "Qwen/Qwen3.5-122B-A10B",
    "archetype-select": "Qwen/Qwen3.5-122B-A10B",
  },
  xai: {
    generation: "grok-4.5",
    brief: "grok-4.5",
    manifesto: "grok-4.5",
    critique: "grok-4.5",
    "visual-judge": "grok-4.5",
    "archetype-select": "grok-4.5",
  },
};

const MODEL_ENV_KEYS: Record<AsaRole, string> = {
  generation: "ASA_GENERATION_MODEL",
  brief: "ASA_BRIEF_MODEL",
  manifesto: "ASA_MANIFESTO_MODEL",
  critique: "ASA_CRITIQUE_MODEL",
  "visual-judge": "ASA_VISUAL_JUDGE_MODEL",
  "archetype-select": "ASA_ARCHETYPE_MODEL",
};

const PROVIDER_ENV_KEYS: Record<AsaRole, string> = {
  generation: "ASA_GENERATION_PROVIDER",
  brief: "ASA_BRIEF_PROVIDER",
  manifesto: "ASA_MANIFESTO_PROVIDER",
  critique: "ASA_CRITIQUE_PROVIDER",
  "visual-judge": "ASA_VISUAL_JUDGE_PROVIDER",
  "archetype-select": "ASA_ARCHETYPE_PROVIDER",
};

const PROVIDER_BASE_URLS: Record<AsaProvider, string | undefined> = {
  anthropic: undefined,
  openrouter: "https://openrouter.ai/api/v1",
  nvidia: "https://integrate.api.nvidia.com/v1",
  zai: "https://api.z.ai/api/paas/v4",
  deepinfra: "https://api.deepinfra.com/v1/openai",
  xai: "https://api.x.ai/v1",
};

function getGlobalProvider(): AsaProvider {
  const raw = process.env["ASA_PROVIDER"] ?? "anthropic";
  if (!isAsaProvider(raw)) {
    throw new Error(`ASA_PROVIDER="${raw}" is not supported. Use one of: ${PROVIDERS.join(", ")}.`);
  }
  return raw;
}

function getRoleProvider(role: AsaRole): AsaProvider {
  const override = process.env[PROVIDER_ENV_KEYS[role]];
  if (!override) return getGlobalProvider();
  if (!isAsaProvider(override)) {
    throw new Error(
      `${PROVIDER_ENV_KEYS[role]}="${override}" is not supported. Use one of: ${PROVIDERS.join(", ")}.`,
    );
  }
  return override;
}

/** True when a specific role uses pi-agent-core's native Anthropic path. */
export function isAnthropicProvider(role: AsaRole = "generation"): boolean {
  return getRoleProvider(role) === "anthropic";
}

function validateApiKey(provider: AsaProvider): void {
  if (provider === "anthropic" && !process.env["ANTHROPIC_API_KEY"]) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }
  if (provider === "openrouter" && !process.env["OPENROUTER_API_KEY"]) {
    throw new Error("OPENROUTER_API_KEY is not set — required when provider=openrouter");
  }
  const explicit = EXPLICIT_KEY_ENV[provider];
  if (explicit && !process.env[explicit]) {
    throw new Error(`${explicit} is not set — required when provider=${provider}`);
  }
}

/**
 * Z.ai (GLM) list prices, USD per 1M tokens (pi-ai's calculateCost divides by 1e6).
 * Phase-0 calibration: every number below is a calibrate-me placeholder EXCEPT the
 * glm-5.2 cacheRead ($0.26/M — live-verified). Override any field without a deploy via
 * ASA_ZAI_INPUT_USD_PER_M / ASA_ZAI_OUTPUT_USD_PER_M / ASA_ZAI_CACHE_READ_USD_PER_M /
 * ASA_ZAI_CACHE_WRITE_USD_PER_M. OpenRouter/NVIDIA stay at zero on purpose (unpriced
 * until they get their own calibration pass).
 */
interface ModelCost {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}
const ZAI_COST_USD_PER_M: Record<string, ModelCost> = {
  "glm-5.2": { input: 1.4, output: 5.2, cacheRead: 0.26, cacheWrite: 0 }, // cacheRead verified; rest calibrate-me
  "glm-4.6": { input: 0.6, output: 2.2, cacheRead: 0.11, cacheWrite: 0 }, // calibrate-me (z.ai list price)
  "glm-5-turbo": { input: 0.3, output: 1.2, cacheRead: 0.06, cacheWrite: 0 }, // calibrate-me
};

const DEEPINFRA_COST_USD_PER_M: Record<string, ModelCost> = {
  // DeepInfra public partner-model price on 2026-07-13. Cache-specific pricing is not published on
  // the model card, so cache tokens are conservatively charged at the ordinary input rate.
  "anthropic/claude-sonnet-5": { input: 2, output: 10, cacheRead: 2, cacheWrite: 2 },
};

/** Keep this fail-closed: add a model only after its DeepInfra card/API declares multimodal input. */
const DEEPINFRA_IMAGE_MODELS = new Set([
  "anthropic/claude-sonnet-5",
]);

function envNum(name: string): number | undefined {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function zaiCost(modelId: string): ModelCost {
  const base = ZAI_COST_USD_PER_M[modelId];
  return {
    input: envNum("ASA_ZAI_INPUT_USD_PER_M") ?? base?.input ?? 0,
    output: envNum("ASA_ZAI_OUTPUT_USD_PER_M") ?? base?.output ?? 0,
    cacheRead: envNum("ASA_ZAI_CACHE_READ_USD_PER_M") ?? base?.cacheRead ?? 0,
    cacheWrite: envNum("ASA_ZAI_CACHE_WRITE_USD_PER_M") ?? base?.cacheWrite ?? 0,
  };
}

function deepinfraCost(modelId: string): ModelCost {
  return DEEPINFRA_COST_USD_PER_M[modelId] ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
}

/**
 * Constructs a Model object for an arbitrary model ID on a compatible provider endpoint. pi-ai's static registry only
 * covers a subset of each catalog, so any model ID not in the registry gets
 * a manually constructed object.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildDynamicModel(modelId: string, provider: AsaProvider): Model<any> {
  const deepinfraAnthropicPartner = provider === "deepinfra" && modelId.startsWith("anthropic/");
  const baseUrl = deepinfraAnthropicPartner
    ? "https://api.deepinfra.com/anthropic"
    : PROVIDER_BASE_URLS[provider];
  if (!baseUrl) {
    throw new Error(`buildDynamicModel: provider "${provider}" has no baseUrl`);
  }

  const isReasoning =
    modelId.includes(":thinking") ||
    modelId.includes("deepseek-r1") ||
    modelId.includes(":reasoning") ||
    /^glm-(5|4\.6)/.test(modelId) || // GLM 4.6 / 5.x are reasoning-capable
    /^Qwen\/Qwen3/i.test(modelId); // Qwen3.x reason by default (live-verified: DeepInfra returns reasoning_content)

  return {
    id: modelId,
    name: modelId,
    api: deepinfraAnthropicPartner ? "anthropic-messages" as const : "openai-completions" as const,
    provider,
    baseUrl,
    reasoning: isReasoning,
    // Dynamic routes remain text-only unless the exact provider/model pair is allowlisted from published
    // capability metadata. This prevents a generic OpenAI-compatible route from falsely opening a vision gate.
    input: provider === "deepinfra" && DEEPINFRA_IMAGE_MODELS.has(modelId)
      ? ["text", "image"] as ("text" | "image")[]
      : ["text"] as ("text" | "image")[],
    cost: provider === "zai"
      ? zaiCost(modelId)
      : provider === "deepinfra"
        ? deepinfraCost(modelId)
        : { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: provider === "deepinfra" && modelId === "anthropic/claude-sonnet-5" ? 1_000_000 : 262_144,
    maxTokens:
      provider === "deepinfra" && modelId.startsWith("anthropic/")
        ? 64_000
        : 131_072,
    // GLM honors `max_tokens`, NOT OpenAI's newer `max_completion_tokens` (verified: it silently
    // ignores the latter). pi-ai's zai compat sends `max_completion_tokens` by default, so without
    // this override the maxTokens cap never reaches GLM and every call runs uncapped.
    compat: {
      maxTokensField: "max_tokens" as const,
      // ASA's custom OpenAI-compatible endpoints accept the classic system role. Earendil defaults
      // unknown modern endpoints to `developer`, which DeepInfra rejects with a misleading TOOL-role 422.
      supportsDeveloperRole: false,
    },
  };
}

/**
 * Returns the configured model for a given ASA role. Honors per-role provider
 * override (ASA_{ROLE}_PROVIDER) before falling back to global ASA_PROVIDER.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getAsaModel(role: AsaRole): Model<any> {
  const provider = getRoleProvider(role);
  validateApiKey(provider);

  const modelId = process.env[MODEL_ENV_KEYS[role]] ?? DEFAULTS[provider][role];
  if (!modelId) {
    throw new Error(`No model configured for role "${role}" with provider "${provider}"`);
  }

  // Anthropic and xAI go through pi-ai's static registry.
  if (provider === "anthropic" || provider === "xai") {
    const model = getModel(provider as KnownProvider, modelId as never);
    if (model) {
      // pi-ai's static xAI catalog predates Grok 4.5's configurable reasoning contract.
      // xAI documents low/medium/high for this model; expose that capability so simple
      // forced-tool workloads can avoid the high-reasoning default exhausting their output
      // budget before the required function call.
      if (provider === "xai" && (modelId.startsWith("grok-4.5") || modelId.startsWith("grok-4.3"))) {
        const openAiModel = model as Model<"openai-completions">;
        return {
          ...openAiModel,
          compat: { ...(openAiModel.compat ?? {}), supportsReasoningEffort: true },
        };
      }
      return model;
    }
    throw new Error(
      `${provider} model "${modelId}" not found in pi-ai registry. Check ${MODEL_ENV_KEYS[role]}.`,
    );
  }

  // OpenRouter/NVIDIA: try registry first, then fall back to dynamic construction
  if (provider === "openrouter") {
    const model = getModel(provider as KnownProvider, modelId as never);
    if (model) return model;
  }

  console.log(`[asa] role="${role}" model="${modelId}" via ${provider} (dynamic)`);
  return buildDynamicModel(modelId, provider);
}

// ─── V6: the model-agnostic capability adapter ─────────────────────────────────
//
// ASA's moat is the deterministic bench engines + locked identity, not the LLM — so the composer should be
// model-agnostic. This descriptor is the seam: a caller CONSULTS a role's capabilities instead of hard-coding
// per-provider workarounds (the GLM "no image blocks", the weak-tool-caller degrade, the reasoner <think>
// strip). Single source of truth = the resolved Model object, so it stays correct as providers/models change.

export interface ModelCapabilities {
  /** The model can emit tool calls at all (every ASA-supported provider can). Reliability still varies —
   *  glm-4.5-air often won't call — so tool-dependent call sites (audit, archetype-select) keep their
   *  graceful "no tool call emitted" fallback until a forced toolChoice lands (pi-mono passthrough). */
  toolCall: boolean;
  /** The model accepts image content blocks. Derived from the resolved Model.input — false for the
   *  OpenAI-compatible endpoints ASA builds dynamically (GLM/zai, nvidia), true for capability-allowlisted
   *  native/partner models. Gate a vision
   *  critique / image tool-result on this so it never 400s a text-only endpoint. */
  imageBlocks: boolean;
  /** The model is a reasoner (emits <think> / thinking that ASA strips before using the output). */
  reasoning: boolean;
  /** The provider supports forcing a tool call (openai-completions + anthropic do) — lets tool-dependent
   *  stages FORCE the tool instead of hoping a weak model elects to call it. */
  forceToolChoice: boolean;
}

/** The capability descriptor for a role's resolved model — the model-agnostic adapter surface. */
export function getModelCapabilities(role: AsaRole): ModelCapabilities {
  const model = getAsaModel(role);
  const input = (model.input ?? []) as string[];
  const api = String(model.api);
  return {
    toolCall: true,
    imageBlocks: input.includes("image"),
    reasoning: !!model.reasoning,
    forceToolChoice: api === "openai-completions" || api.includes("anthropic"),
  };
}

/** Convenience vision gate: does the role's model accept image content blocks? */
export function supportsImageBlocks(role: AsaRole): boolean {
  return getModelCapabilities(role).imageBlocks;
}

/**
 * Force a SPECIFIC tool call for a role's model — provider-shaped (openai-completions vs anthropic) — or
 * undefined when the provider has no tool-choice. This is the V6 fix for weak tool-callers (glm-4.5-air
 * often won't elect to call): the audit + archetype-select stages pass this so the tool is REQUIRED, not
 * hoped for. The pi-ai simple stream paths forward `toolChoice` to the provider (types.ts patched to expose
 * it on SimpleStreamOptions).
 */
export type AsaToolChoice =
  | { type: "tool"; name: string }
  | { type: "function"; function: { name: string } };

export function forcedToolChoice(role: AsaRole, toolName: string): AsaToolChoice | undefined {
  const api = String(getAsaModel(role).api);
  if (api.includes("anthropic")) return { type: "tool", name: toolName };
  if (api === "openai-completions") return { type: "function", function: { name: toolName } };
  return undefined;
}

/**
 * Resolves the explicit API key for a role's provider, or `undefined` if pi-ai
 * can look it up via its own env-api-key map.
 *
 * NVIDIA is NOT in pi-ai's map — callers MUST pass this key into `completeSimple`
 * (as SimpleStreamOptions.apiKey) or Agent (via the `getApiKey` callback).
 * Other providers return `undefined` so pi-ai's normal resolution runs.
 */
export function getAsaApiKey(role: AsaRole): string | undefined {
  const provider = getRoleProvider(role);
  const explicit = EXPLICIT_KEY_ENV[provider];
  if (explicit) {
    const key = process.env[explicit];
    if (!key) throw new Error(`${explicit} is not set — required when provider=${provider}`);
    return key;
  }
  return undefined;
}

/** Per-provider cheap-tier bench default (used when ASA_BENCH_MODEL is unset). The bench wants a
 *  fast tool-caller, not the heavy generation model — see the PI_MODEL comment below. */
const BENCH_CHEAP_DEFAULTS: Record<Exclude<AsaProvider, "anthropic">, string> = {
  openrouter: "anthropic/claude-haiku-4.5",
  nvidia: "minimaxai/minimax-m2.7", // single-model catalog — no cheaper tier to fall to
  zai: "glm-5-turbo",
  deepinfra: "Qwen/Qwen3.5-122B-A10B", // A10B MoE (~10B active) is already the fast tier
  xai: "grok-4.5",
};

/**
 * Env vars to forward to a bench CLI (svg-agent) so the WHOLE stack runs on the same provider as ASA's
 * generation role — one model end to end. svg-agent's dual backend: native Anthropic (ANTHROPIC_API_KEY)
 * or its "pi" OpenAI-compatible backend (LLM_BACKEND=pi + PI_*; piKey() reads PI_API_KEY). For an
 * OpenAI-compatible ASA provider (zai/nvidia/openrouter) we hand svg-agent the matching PI_* config so a
 * single key (e.g. ZAI_API_KEY) drives both. Returns {} when no key is set — the deterministic bench
 * paths (render/recolor) need none.
 */
export function getBenchLlmEnv(): Record<string, string> {
  const provider = getRoleProvider("generation");
  if (provider === "anthropic") {
    const key = process.env["ANTHROPIC_API_KEY"];
    return key ? { LLM_BACKEND: "anthropic", ANTHROPIC_API_KEY: key } : {};
  }
  const keyEnv = provider === "openrouter"
    ? "OPENROUTER_API_KEY"
    : provider === "xai"
      ? "XAI_API_KEY"
      : EXPLICIT_KEY_ENV[provider];
  const key = keyEnv ? process.env[keyEnv] : undefined;
  const baseUrl = PROVIDER_BASE_URLS[provider];
  if (!key || !baseUrl) return {};
  return {
    LLM_BACKEND: "pi",
    PI_API_KEY: key,
    // The bench (svg-agent) composes a deep, recursive IR via tool-calls. A heavy reasoning model
    // (glm-5.2) runs that away for minutes; a fast tool-caller (glm-5-turbo) finishes in ~2min. So
    // the bench gets its OWN model — ASA_BENCH_MODEL — defaulting to the provider's cheap tier.
    PI_MODEL: process.env["ASA_BENCH_MODEL"] ?? BENCH_CHEAP_DEFAULTS[provider],
    PI_PROVIDER: provider,
    PI_BASE_URL: baseUrl,
    PI_API: "openai-completions",
    // GLM (and other OpenAI-compatible endpoints here) reject image content blocks — a vision
    // critique round 400s with "messages.content.type … allowed values: ['text']". svg-agent
    // honors PI_VISION=0 by stripping images and critiquing from its deterministic composition
    // metrics instead, so the logo/illustration loops complete on a GLM/pi backend.
    PI_VISION: "0",
  };
}

/** Token fields of pi-ai's Usage. NOTE: pi-ai's `input` EXCLUDES cache reads/writes (it normalizes
 *  prompt_tokens), so total prompt tokens = input + cacheRead + cacheWrite. */
interface UsageTokens {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost?: { total: number };
}

function cacheHitPct(u: UsageTokens): string {
  const prompt = u.input + u.cacheRead + u.cacheWrite;
  return prompt > 0 ? ((u.cacheRead / prompt) * 100).toFixed(1) : "0.0";
}

/**
 * Phase-0 usage telemetry (the calibration gate for the cost work): one compact line per LLM
 * call from an agent transcript (each assistant message = one call) plus one per-generation
 * summary line with accumulated totals + cost. Cache-hit % = cacheRead / total prompt tokens.
 */
export function logAgentUsage(
  role: AsaRole,
  modelId: string,
  messages: ReadonlyArray<{ role: string; usage?: UsageTokens }>,
): void {
  const total: UsageTokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let calls = 0;
  let costUsd = 0;
  for (const msg of messages) {
    if (msg.role !== "assistant" || !msg.usage) continue;
    const u = msg.usage;
    calls++;
    total.input += u.input;
    total.output += u.output;
    total.cacheRead += u.cacheRead;
    total.cacheWrite += u.cacheWrite;
    costUsd += u.cost?.total ?? 0;
    console.log(
      `[asa-usage] role=${role} model=${modelId} in=${u.input} out=${u.output} cacheRead=${u.cacheRead} hit=${cacheHitPct(u)}%`,
    );
  }
  console.log(
    `[asa-usage] TOTAL role=${role} model=${modelId} calls=${calls} in=${total.input} out=${total.output} cacheRead=${total.cacheRead} hit=${cacheHitPct(total)}% cost=$${costUsd.toFixed(4)}`,
  );
}

/**
 * Returns a human-readable summary of the current model config.
 * Useful for startup logging.
 */
export function getModelConfigSummary(): string {
  const lines = ROLES.map((role) => {
    const provider = getRoleProvider(role);
    const modelId = process.env[MODEL_ENV_KEYS[role]] ?? DEFAULTS[provider][role];
    return `  ${role.padEnd(18)} ${provider.padEnd(10)} ${modelId}`;
  });
  return `ASA model config (global provider: ${getGlobalProvider()})\n${lines.join("\n")}`;
}
