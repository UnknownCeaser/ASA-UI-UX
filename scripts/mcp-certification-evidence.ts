import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  archiveAsaMcpClientCertification,
  type AsaMcpClientConformanceRun,
} from "../src/mcp/conformance.js";
import { verifyAsaMcpCertificationArtifacts } from "../src/mcp/conformance-artifacts.js";

const paths = process.argv.slice(2);
if (paths.length === 0) {
  throw new Error("Usage: npm run mcp:certify-evidence -- <evidence.json> [...]");
}

const reports = [];
for (const inputPath of paths) {
  const absolutePath = resolve(inputPath);
  const run = JSON.parse(await readFile(absolutePath, "utf8")) as AsaMcpClientConformanceRun;
  const archived = archiveAsaMcpClientCertification(run);
  const verifiedArtifacts = await verifyAsaMcpCertificationArtifacts(run, process.cwd());
  reports.push({ path: absolutePath, ...archived, verifiedArtifacts });
}

process.stdout.write(`${JSON.stringify({ schemaVersion: 1, reports }, null, 2)}\n`);
if (reports.some((report) => !report.certification.governedCertified)) process.exitCode = 2;
