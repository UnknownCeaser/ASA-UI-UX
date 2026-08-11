/**
 * V6 — ASA as an MCP server. Exposes ASA's deterministic design-system layer + a bench engine so ANY coding
 * agent (Claude Code / Cursor / …) can drive them by name — Open Design's "usable headless inside any agent
 * CLI" parity, pointed outward. Uses the low-level Server + request handlers so the existing TypeBox/JSON
 * schemas pass straight through as MCP inputSchemas. Transport = stdio (how the agent CLIs connect).
 *
 * The tool LOGIC lives in pure helpers (testable without a transport); the MCP handlers are thin adapters.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { type AsciiArtSelector } from "../core/bench/ascii-art.js";
import { AsaCommandService } from "../core/commands/asa-command-service.js";
export declare function listIdentities(): Array<{
    id: string;
    name: string;
    description: string;
}>;
/** Resolve an identity to its ownable file forms (deterministic; no LLM). Throws on an unknown id. */
export declare function resolveIdentityFile(archetypeId: string, prompt?: string): {
    dtcg: unknown;
    designMd: string;
};
/** Render bespoke IMAGE→ASCII art in a chosen identity's palette (the deterministic bench engine). */
export declare function renderAsciiInIdentity(args: {
    archetypeId?: string;
    cols?: number;
    style?: AsciiArtSelector;
    color?: "source" | "quantize" | "gradient";
}): Promise<string>;
export declare function expressiveClientAllowlist(value?: string): ReadonlySet<string>;
export declare function expressiveClientCertificationKey(client: {
    name: string;
    version?: string;
}): string | null;
/** Build the ASA MCP server (tools + identity resources). Connect it to a transport to serve. */
export declare function createAsaMcpServer(options?: {
    commands?: AsaCommandService;
}): Server;
/** Stdio server assembly used by the protocol-clean `src/mcp/stdio.ts` executable entrypoint. */
export declare function runStdio(): Promise<void>;
//# sourceMappingURL=asa-mcp.d.ts.map