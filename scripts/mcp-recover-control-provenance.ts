import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { canonicalV7Json } from "../src/core/v7/artifacts.js";
import { recoverAsaControlProvenance } from "../src/core/v7/control-provenance.js";

const studyRoot = resolve(process.argv[2] ?? "output/calibration/asa-v7-calibration-v5-canary");
const runsRoot = resolve(process.argv[3] ?? "output/tenants/calibration_v5/v7/runs");
const output = resolve(process.argv[4] ?? `${studyRoot}/mcp-control-provenance.json`);
const recovered = await recoverAsaControlProvenance(studyRoot, runsRoot, "calibration_v5");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, canonicalV7Json(recovered), "utf8");
process.stdout.write(`${JSON.stringify({ output, items: recovered.items.length, aggregate: recovered.aggregate }, null, 2)}\n`);
