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
import { createFindImageTool } from "./find-image.js";
import { createScratchTools, VIBE_SCRATCH_FILENAME } from "./scratch-tools.js";
/**
 * Build the toolkit for one composer run. Pass the per-vibe scratch
 * directory — the read/edit tools will operate on `<scratchDir>/index.html`.
 */
export function buildVibeToolkit(scratchDir, opts = {}) {
    const { read, edit } = createScratchTools(scratchDir);
    const findImageOpts = opts.brandLogoUrl ? { brandLogoUrl: opts.brandLogoUrl } : {};
    const findImage = createFindImageTool(findImageOpts);
    return { tools: [read, edit, findImage, ...(opts.extraTools ?? [])] };
}
export { VIBE_SCRATCH_FILENAME };
export { createFindImageTool } from "./find-image.js";
export { createScratchTools } from "./scratch-tools.js";
//# sourceMappingURL=index.js.map