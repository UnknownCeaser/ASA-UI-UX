import { resolve } from "node:path";
import { archiveAsaControlStudy } from "../src/core/v7/control-archive.js";
import { freezeAsaControlStudy } from "../src/core/v7/control-freeze.js";
import { getObjectStore } from "../src/storage/index.js";

const root = resolve(process.argv[2] ?? "output/calibration/asa-v7-calibration-v5-canary");
const frozen = await freezeAsaControlStudy(root);
const receipt = await archiveAsaControlStudy(getObjectStore(), root, frozen);
process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
if (!receipt.complete) process.exitCode = 2;
