import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { canonicalV7Json } from "../src/core/v7/artifacts.js";
import { freezeAsaControlStudy } from "../src/core/v7/control-freeze.js";

const root = resolve(process.argv[2] ?? "output/calibration/asa-v7-calibration-v5-canary");
const output = resolve(process.argv[3] ?? "docs/evidence/asa-mcp-control-freeze.json");
const frozen = await freezeAsaControlStudy(root);
await mkdir(dirname(output), { recursive: true });
await writeFile(output, canonicalV7Json(frozen), "utf8");
process.stdout.write(`${JSON.stringify({ output, batchId: frozen.batchId, sourceTreeDigest: frozen.sourceTreeDigest,
  files: frozen.files.length, items: frozen.items.length, complete: frozen.complete, blockers: frozen.blockers }, null, 2)}\n`);
if (!frozen.complete) process.exitCode = 2;
