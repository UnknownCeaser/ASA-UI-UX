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
import type { Model } from "@earendil-works/pi-ai/compat";
type AsaRole = "generation" | "brief" | "manifesto" | "critique" | "visual-judge" | "archetype-select";
/** True when a specific role uses pi-agent-core's native Anthropic path. */
export declare function isAnthropicProvider(role?: AsaRole): boolean;
/**
 * Returns the configured model for a given ASA role. Honors per-role provider
 * override (ASA_{ROLE}_PROVIDER) before falling back to global ASA_PROVIDER.
 */
export declare function getAsaModel(role: AsaRole): Model<any>;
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
export declare function getModelCapabilities(role: AsaRole): ModelCapabilities;
/** Convenience vision gate: does the role's model accept image content blocks? */
export declare function supportsImageBlocks(role: AsaRole): boolean;
/**
 * Force a SPECIFIC tool call for a role's model — provider-shaped (openai-completions vs anthropic) — or
 * undefined when the provider has no tool-choice. This is the V6 fix for weak tool-callers (glm-4.5-air
 * often won't elect to call): the audit + archetype-select stages pass this so the tool is REQUIRED, not
 * hoped for. The pi-ai simple stream paths forward `toolChoice` to the provider (types.ts patched to expose
 * it on SimpleStreamOptions).
 */
export type AsaToolChoice = {
    type: "tool";
    name: string;
} | {
    type: "function";
    function: {
        name: string;
    };
};
export declare function forcedToolChoice(role: AsaRole, toolName: string): AsaToolChoice | undefined;
/**
 * Resolves the explicit API key for a role's provider, or `undefined` if pi-ai
 * can look it up via its own env-api-key map.
 *
 * NVIDIA is NOT in pi-ai's map — callers MUST pass this key into `completeSimple`
 * (as SimpleStreamOptions.apiKey) or Agent (via the `getApiKey` callback).
 * Other providers return `undefined` so pi-ai's normal resolution runs.
 */
export declare function getAsaApiKey(role: AsaRole): string | undefined;
/**
 * Env vars to forward to a bench CLI (svg-agent) so the WHOLE stack runs on the same provider as ASA's
 * generation role — one model end to end. svg-agent's dual backend: native Anthropic (ANTHROPIC_API_KEY)
 * or its "pi" OpenAI-compatible backend (LLM_BACKEND=pi + PI_*; piKey() reads PI_API_KEY). For an
 * OpenAI-compatible ASA provider (zai/nvidia/openrouter) we hand svg-agent the matching PI_* config so a
 * single key (e.g. ZAI_API_KEY) drives both. Returns {} when no key is set — the deterministic bench
 * paths (render/recolor) need none.
 */
export declare function getBenchLlmEnv(): Record<string, string>;
/** Token fields of pi-ai's Usage. NOTE: pi-ai's `input` EXCLUDES cache reads/writes (it normalizes
 *  prompt_tokens), so total prompt tokens = input + cacheRead + cacheWrite. */
interface UsageTokens {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    cost?: {
        total: number;
    };
}
/**
 * Phase-0 usage telemetry (the calibration gate for the cost work): one compact line per LLM
 * call from an agent transcript (each assistant message = one call) plus one per-generation
 * summary line with accumulated totals + cost. Cache-hit % = cacheRead / total prompt tokens.
 */
export declare function logAgentUsage(role: AsaRole, modelId: string, messages: ReadonlyArray<{
    role: string;
    usage?: UsageTokens;
}>): void;
/**
 * Returns a human-readable summary of the current model config.
 * Useful for startup logging.
 */
export declare function getModelConfigSummary(): string;
export {};
//# sourceMappingURL=model-config.d.ts.map