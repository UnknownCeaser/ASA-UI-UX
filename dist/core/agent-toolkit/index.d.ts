/**
 * Vibe-composer agent toolkit — entry point.
 *
 * Bundles the three tools the composing agent has access to:
 *
 *   • read         — line-numbered read of the scratch index.html
 *   • edit         — exact-string replacement in the same file
 *   • find_image   — deterministic Picsum URL from a curated seed pool
 *
 * The agent is constrained to the single scratch file by schema design
 * (no `path` parameter on read/edit), and to picsum-only image URLs by
 * the find_image tool's return shape. There is no bash/exec/write tool —
 * these three are the entire surface the agent can act through.
 */
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { VIBE_SCRATCH_FILENAME } from "./scratch-tools.js";
export interface VibeToolkit {
    /** Tools array ready to drop into Agent({ initialState: { tools } }). */
    tools: AgentTool<any>[];
}
export interface VibeToolkitOptions {
    /** Locked-system pages (Phase 3): the system's bespoke logo URL, so find_image's "logo" slot
     *  returns the real brand mark instead of a stock image. */
    brandLogoUrl?: string;
    /** Bench subagent tools (Picasso / Scopper / ascii) appended after the core three. */
    extraTools?: AgentTool<any>[];
}
/**
 * Build the toolkit for one composer run. Pass the per-vibe scratch
 * directory — the read/edit tools will operate on `<scratchDir>/index.html`.
 */
export declare function buildVibeToolkit(scratchDir: string, opts?: VibeToolkitOptions): VibeToolkit;
export { VIBE_SCRATCH_FILENAME };
export { createFindImageTool } from "./find-image.js";
export { createScratchTools } from "./scratch-tools.js";
export type { FindImageDetails, FindImageOptions } from "./find-image.js";
export type { ScratchToolBundle } from "./scratch-tools.js";
//# sourceMappingURL=index.d.ts.map