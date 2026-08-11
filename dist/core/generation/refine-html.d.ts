/**
 * HTML refinement — the refine loop that edits the ACTUAL design.
 *
 * Replaces the OpenPencil-tools refine path (see refine.ts, now legacy): the agent gets the design's
 * real HTML in a scratch file and the composer's own read/edit/find_image toolkit (the composeVibe
 * pattern), makes surgical edits, and the result is finalized (safari fallbacks, naked-runtime
 * repair, section ids, slop lint) and handed back to the endpoint for TRUE persistence
 * (overwriteDesignHtml → object storage + a disk file mirror) — so the artboards the user is looking at
 * actually change.
 */
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { DesignSystem } from "../design-system/types.js";
import type { JobCostMeter } from "./cost-meter.js";
import type { RefinementTurn } from "../../types.js";
import type { RefinementToolEvent, RefinementToolResultEvent } from "./refine.js";
/** The element the user clicked on an artboard — scopes the edit. */
export interface RefineHtmlTarget {
    device: string;
    section: number | null;
    tag: string;
    selector: string;
    text: string | null;
}
export interface RefineHtmlOptions {
    designId: string;
    currentHtml: string;
    originalPrompt: string;
    /** The design's resolved system (DB ds → sidecar fallback). Null → the agent infers from CSS vars. */
    ds: DesignSystem | null;
    priorTurns: RefinementTurn[];
    newTurn: string;
    target?: RefineHtmlTarget | null;
    scratchRoot?: string;
    costMeter?: JobCostMeter;
    /** Hard cap on tool calls — a runaway loop aborts and nothing persists. */
    maxToolCalls?: number;
    onToolStart?: (event: RefinementToolEvent) => void;
    onToolEnd?: (event: RefinementToolResultEvent) => void;
    /** Injectable agent runner (tests). Default: a real pi-agent-core Agent on the generation model. */
    runAgent?: RunAgent;
}
export interface RefineHtmlResult {
    /** Finalized HTML — compare to currentHtml to derive htmlUpdated. */
    html: string;
    summary: string;
    toolCalls: {
        name: string;
        args: unknown;
    }[];
}
export type RunAgent = (args: {
    systemPrompt: string;
    userTurn: string;
    tools: AgentTool[];
    maxToolCalls: number;
    onToolStart?: (event: RefinementToolEvent) => void;
    onToolEnd?: (event: RefinementToolResultEvent) => void;
    costMeter?: JobCostMeter;
}) => Promise<{
    summary: string;
    toolCalls: {
        name: string;
        args: unknown;
    }[];
}>;
/** Exported for tests. */
export declare function buildRefineSystemPrompt(o: {
    originalPrompt: string;
    ds: DesignSystem | null;
    priorTurns: RefinementTurn[];
    target?: RefineHtmlTarget | null;
}): string;
export declare function refineDesignHtml(o: RefineHtmlOptions): Promise<RefineHtmlResult>;
//# sourceMappingURL=refine-html.d.ts.map