import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { canonicalV7Json } from "../src/core/v7/artifacts.js";
import { verifyAsaMcpPerformanceArtifacts } from "../src/core/v7/mcp-performance-artifacts.js";
import { assessAsaMcpPerformance, type AsaMcpPerformanceEvidence } from "../src/core/v7/mcp-performance.js";

const [input, output] = process.argv.slice(2);
if (!input) throw new Error("Usage: npm run mcp:assess-performance -- <evidence.json> [result.json]");
const evidence = JSON.parse(await readFile(resolve(input), "utf8")) as AsaMcpPerformanceEvidence;
const verifiedArtifacts = await verifyAsaMcpPerformanceArtifacts(evidence, process.cwd());
const result = { schemaVersion: 1, evidence, verifiedArtifacts, assessment: assessAsaMcpPerformance(evidence) };
const encoded = canonicalV7Json(result);
if (output) await writeFile(resolve(output), encoded, "utf8");
else process.stdout.write(`${encoded}\n`);
if (!result.assessment.passed) process.exitCode = 2;
