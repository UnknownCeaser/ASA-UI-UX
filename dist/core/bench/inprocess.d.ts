/**
 * In-process BenchClient — spawns the svg-agent CLI (a sibling repo) as a child process.
 *
 * svg-agent exposes no package entry (only a `bin` → cli.ts) and lives in its own repo with its own
 * node_modules, so a child process is the lowest-coupling local call: process-isolated, no shared-dep
 * double-load, works with zero changes to svg-agent. The CLI contract:
 *   • generate "<brief>" --out <dir>  → writes <dir>/logo.svg + <dir>/ir.json   (needs ANTHROPIC_API_KEY)
 *   • render <ir.json>                → writes optimized SVG to stdout            (deterministic, no key)
 */
import type { BenchClient } from "./client.js";
export interface CliBenchOptions {
    /** Path to the svg-agent repo. Defaults to env SVG_AGENT_DIR, else the sibling-repo layout. */
    svgAgentDir?: string;
    /** Explicit Anthropic key — pins the child to native Anthropic. Omit to inherit ASA's provider (e.g. GLM). */
    apiKey?: string;
}
export declare function createInProcessBenchClient(opts?: CliBenchOptions): BenchClient;
//# sourceMappingURL=inprocess.d.ts.map