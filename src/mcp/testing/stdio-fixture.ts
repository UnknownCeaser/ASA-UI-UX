import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AsaCommandService, localAuthorizationContext } from "../../core/commands/asa-command-service.js";
import { MemoryWorkbenchRevisionStore } from "../../core/workbench/revisions.js";
import { createAsaMcpServer } from "../asa-mcp.js";

// Real stdio protocol fixture with deterministic in-memory persistence. It deliberately contains no
// provider adapter or database dependency so the conformance suite tests only the public MCP boundary.
const commands = new AsaCommandService(localAuthorizationContext({ name: "stdio-conformance" }), {
  async get() { return null; },
  async list() { return []; },
}, new MemoryWorkbenchRevisionStore());

const server = createAsaMcpServer({ commands });
server.onclose = () => commands.close();
await server.connect(new StdioServerTransport());
