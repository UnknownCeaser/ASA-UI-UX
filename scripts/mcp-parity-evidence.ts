import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { canonicalV7Json } from "../src/core/v7/artifacts.js";
import { assessAsaMcpParity, compileAsaMcpParityBoard, type AsaMcpBenchmarkArm,
  type AsaMcpBenchmarkClient, type AsaMcpBenchmarkComparison } from "../src/core/v7/mcp-parity.js";
import { verifyAsaMcpParityArtifacts } from "../src/core/v7/mcp-parity-artifacts.js";

const [clientInput, armsInput, comparisonsInput, outputInput] = process.argv.slice(2);
if (!clientInput || !armsInput || !comparisonsInput || !["claude-code", "codex-cli", "gemini-cli"].includes(clientInput)) {
  throw new Error("Usage: npm run mcp:assess-parity -- <claude-code|codex-cli|gemini-cli> <arms.json> <comparisons.json> [output.json]");
}
const client = clientInput as AsaMcpBenchmarkClient;
const arms = JSON.parse(await readFile(resolve(armsInput), "utf8")) as AsaMcpBenchmarkArm[];
const comparisons = JSON.parse(await readFile(resolve(comparisonsInput), "utf8")) as AsaMcpBenchmarkComparison[];
if (!Array.isArray(arms) || !Array.isArray(comparisons)) throw new Error("Parity inputs must be JSON arrays.");
const verifiedArtifacts = await verifyAsaMcpParityArtifacts(arms, process.cwd());
const compiled = compileAsaMcpParityBoard(client, arms, comparisons);
const result = { schemaVersion: 1, client, verifiedArtifacts, compiled,
  assessment: compiled.result ? assessAsaMcpParity(compiled.result) : null };
const encoded = canonicalV7Json(result);
if (outputInput) await writeFile(resolve(outputInput), encoded, "utf8");
else process.stdout.write(`${encoded}\n`);
if (!compiled.complete || !result.assessment?.passed) process.exitCode = 2;
