import type { AssistantMessage, Context, Model, SimpleStreamOptions } from "@earendil-works/pi-ai/compat";
type Fetch = typeof globalThis.fetch;
/**
 * DeepInfra's Anthropic-compatible non-streaming transport. The partner endpoint accepts Anthropic's
 * native image and named-tool shapes, while avoiding the long-lived SSE behavior seen in calibration.
 */
export declare function completeDeepInfraAnthropicVisualJudgement(model: Model<any>, context: Context, options?: SimpleStreamOptions & {
    toolChoice?: unknown;
}, deps?: {
    fetch?: Fetch;
    now?: () => number;
}): Promise<AssistantMessage>;
/**
 * DeepInfra's partner-model non-streaming path. Its Sonnet 5 streaming response currently omits the
 * terminal OpenAI finish_reason consumed by pi-ai, while the documented non-streaming endpoint returns
 * ordinary tool_calls. Keep this adapter narrow and preserve the same fail-closed structured contract.
 */
export declare function completeDeepInfraVisualJudgement(model: Model<any>, context: Context, options?: SimpleStreamOptions & {
    toolChoice?: unknown;
}, deps?: {
    fetch?: Fetch;
    now?: () => number;
}): Promise<AssistantMessage>;
export {};
//# sourceMappingURL=deepinfra-visual-completion.d.ts.map