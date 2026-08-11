/**
 * Measures how much of a corpus its authors actually decided, versus how much the register supplied.
 *
 * WHY. Thirteen calibration rounds graded pages on release-worthiness and genericity while the only
 * composition metric in the engine — `createCompositionFingerprint` — hashes the RESOLVED
 * `component.variant` tree. Six of the fifteen r13c documents have a spine byte-identical to their
 * register's `sectionBlueprint`, so for those pages that fingerprint is a property of the register
 * and two unrelated briefs collide. This reports the departure instead, which is the quantity the
 * ladder in docs/ASA_V8_LADDER.md changes and therefore the quantity it must be graded on.
 *
 * Not a gate and not a quality signal: high divergence with flat release-worthiness is exactly the
 * result that falsifies the ladder, and this exists so that result is legible.
 *
 * Run: npm run v7:divergence -- --root=output/v7-r13c-treatment [--json]
 *      npm run v7:divergence -- --root=output --glob   (walks every subdirectory)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { PageDocument } from "../src/core/v7/contracts.js";
import {
  measureRegisterDivergence,
  summarizeDivergence,
  type RegisterDivergence,
} from "../src/core/v7/register-divergence.js";

function arg(prefix: string): string | undefined {
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

const root = arg("--root=") ?? "output/v7-r13c-treatment";
const asJson = process.argv.includes("--json");
const recurse = process.argv.includes("--glob");

/** Both names appear in the corpus: replay writes `document.json`, document-mode writes both. */
const DOCUMENT_NAMES = ["authored-document.json", "document.json"];

function findDocuments(directory: string, depth = 0): string[] {
  const found: string[] = [];
  let entries: string[];
  try {
    entries = readdirSync(directory);
  } catch {
    return found;
  }
  for (const name of DOCUMENT_NAMES) {
    if (entries.includes(name)) {
      found.push(join(directory, name));
      return found;
    }
  }
  if (depth > (recurse ? 3 : 1)) return found;
  for (const entry of entries) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) found.push(...findDocuments(path, depth + 1));
  }
  return found;
}

const paths = findDocuments(root);
if (paths.length === 0) {
  console.error(`No authored documents under ${root}.`);
  process.exit(1);
}

const measured: { label: string; divergence: RegisterDivergence }[] = [];
const unresolved: string[] = [];
for (const path of paths) {
  const document = JSON.parse(readFileSync(path, "utf8")) as PageDocument;
  const divergence = measureRegisterDivergence(document);
  if (!divergence) {
    unresolved.push(path);
    continue;
  }
  measured.push({ label: path.replace(`${root}/`, "").replace(/\/[^/]+$/, ""), divergence });
}

const summary = summarizeDivergence(measured.map((item) => item.divergence));

if (asJson) {
  console.log(JSON.stringify({ root, summary, documents: measured, unresolved }, null, 2));
} else {
  console.log(`${root} — ${measured.length} documents\n`);
  console.log(
    "PAGE".padEnd(34) + "REGISTER".padEnd(20) + "SPINE".padEnd(8) + "VAR".padEnd(8) + "AXES".padEnd(7) + "MARKS".padEnd(7) + "RATE".padEnd(7) + "FINGERPRINT",
  );
  for (const { label, divergence } of measured) {
    const spine = divergence.spine.comparable ? String(divergence.spine.distance) : "n/a";
    console.log(
      label.slice(0, 33).padEnd(34) +
        divergence.registerId.slice(0, 19).padEnd(20) +
        spine.padEnd(8) +
        `${divergence.variants.departed}/${divergence.variants.considered}`.padEnd(8) +
        `${divergence.axes.departed}/${divergence.axes.considered}`.padEnd(7) +
        `${divergence.marks.markedNodes}/${divergence.marks.nodes}`.padEnd(7) +
        divergence.departureRate.toFixed(2).padEnd(7) +
        divergence.fingerprint,
    );
  }
  console.log(
    `\nfully conformant: ${summary.fullyConformant}/${summary.documents}` +
      `  ·  distinct departure fingerprints: ${summary.distinctFingerprints}` +
      `  ·  mean departure rate: ${summary.meanDepartureRate.toFixed(3)}` +
      `  ·  mean spine distance: ${summary.meanSpineDistance.toFixed(2)}`,
  );
  if (unresolved.length > 0) console.log(`\nunresolvable register (skipped): ${unresolved.length}`);
}
