import { runStdio } from "./asa-mcp.js";

try {
  await runStdio();
} catch (error) {
  // stdout belongs exclusively to JSON-RPC framing. Startup failures must go to stderr.
  console.error("[asa-mcp] stdio startup failed:", error);
  process.exitCode = 1;
}
