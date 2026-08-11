/**
 * Path-constrained read/edit tools for the vibe-composer scratch directory.
 *
 * The agent operates against a single real file (index.html inside the
 * per-vibe scratch dir). The schemas omit the `path` parameter entirely —
 * the model literally cannot ask for any other file. This is enforced at
 * the schema layer, validated by the provider, before any server-side
 * code runs.
 *
 * Implementations are intentionally minimal — line-numbered read, exact-
 * string replacement edit. We don't need pi-coding-agent's image handling,
 * byte truncation, or multi-root path resolution for a single HTML file.
 */
import type { AgentTool } from "@earendil-works/pi-agent-core";
declare const readSchema: import("@sinclair/typebox").TObject<{
    offset: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
    limit: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
}>;
declare const editSchema: import("@sinclair/typebox").TObject<{
    oldText: import("@sinclair/typebox").TString;
    newText: import("@sinclair/typebox").TString;
}>;
export interface ScratchToolBundle {
    read: AgentTool<typeof readSchema>;
    edit: AgentTool<typeof editSchema>;
}
export declare function createScratchTools(scratchDir: string): ScratchToolBundle;
export declare const VIBE_SCRATCH_FILENAME = "index.html";
export {};
//# sourceMappingURL=scratch-tools.d.ts.map