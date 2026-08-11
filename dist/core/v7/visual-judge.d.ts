import { type AssistantMessage, type Context, type Model, type SimpleStreamOptions } from "@earendil-works/pi-ai/compat";
import type { JobCostMeter } from "../generation/cost-meter.js";
import { type V7VisualJudge, type V7VisualViewportId } from "./visual-evidence.js";
type CompleteVisualJudgement = (model: Model<any>, context: Context, options?: VisualCompletionOptions) => Promise<AssistantMessage>;
type VisualToolChoice = "auto" | {
    type: "tool";
    name: string;
} | {
    type: "function";
    function: {
        name: string;
    };
};
type VisualCompletionOptions = SimpleStreamOptions & {
    toolChoice?: VisualToolChoice;
};
export declare const V7_VISUAL_JUDGE_RUBRIC_VERSION: 2;
export interface ProductionVisualJudgeDeps {
    resolveModel?: () => {
        model: Model<any>;
        apiKey?: string;
    };
    /** Test seam for the full provider path, which preserves provider-specific options such as toolChoice. */
    completeFull?: CompleteVisualJudgement;
    complete?: CompleteVisualJudgement;
    now?: () => number;
    meter?: JobCostMeter;
}
export declare class V7VisualJudgeUnavailableError extends Error {
    constructor(message: string);
}
/**
 * Production vision adapter. It uses a dedicated visual-judge role and checks the resolved
 * model's declared image capability before sending bytes. Text-only routes (including ASA's current
 * DeepInfra dynamic model) fail closed instead of receiving image placeholders.
 */
export declare function createProductionVisualJudge(deps?: ProductionVisualJudgeDeps): V7VisualJudge;
export declare const V7_VISUAL_JUDGEMENT_VIEWPORTS: readonly V7VisualViewportId[];
export {};
//# sourceMappingURL=visual-judge.d.ts.map