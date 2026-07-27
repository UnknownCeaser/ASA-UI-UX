#!/usr/bin/env node
/**
 * Provenance / corroboration tool for the Phase 1d font vocabulary.
 *
 * The divergence sibling pools in src/core/design-system/font-vocab.ts are CURATED to be
 * Google-Fonts-loadable (real systems mostly ship proprietary type that won't load in our output).
 * This script re-derives the corroboration: given local clones of the design-system corpora, it
 * reports which curated families actually appear in the wild — so the "✓ seen in corpus" comments
 * stay honest and auditable.
 *
 * Usage:
 *   git clone --depth 1 https://github.com/VoltAgent/awesome-design-md  /tmp/voltagent
 *   git clone --depth 1 https://github.com/UXPin/adele                  /tmp/adele
 *   node scripts/ingest-design-systems.mjs /tmp/voltagent [/tmp/adele]
 *
 * It NEVER writes to the repo — it only prints a report. font-vocab.ts is hand-maintained.
 */

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const CURATED = {
  sans: ["Inter", "DM Sans", "Rubik", "Manrope", "Work Sans", "Plus Jakarta Sans", "Figtree", "Geist"],
  grotesk: ["Space Grotesk", "Archivo", "Bricolage Grotesque", "Familjen Grotesk", "Hanken Grotesk"],
  serif: ["Playfair Display", "Fraunces", "Lora", "Spectral", "Newsreader", "Instrument Serif", "DM Serif Display"],
  mono: ["JetBrains Mono", "IBM Plex Mono", "Space Mono", "Fira Code", "Geist Mono"],
  geometric: ["Poppins", "Montserrat", "Jost", "Outfit", "Questrial"],
  rounded: ["Quicksand", "Nunito", "Varela Round", "Comfortaa", "Fredoka"],
  display: ["Orbitron", "Unbounded", "Syne", "Chakra Petch", "Rajdhani", "Bebas Neue"],
  slab: ["Roboto Slab", "Zilla Slab", "Aleo"],
  blackletter: ["UnifrakturCook", "Pirata One"],
  handwriting: ["Caveat", "Shadows Into Light", "Gloria Hallelujah"],
};

/** Recursively collect files matching a predicate. */
function walk(dir, pred, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, pred, out);
    else if (pred(name)) out.push(p);
  }
  return out;
}

function familiesFromVoltAgent(root) {
  const files = walk(root, (n) => n.toUpperCase() === "DESIGN.MD");
  const seen = new Map(); // family -> #brands
  for (const f of files) {
    const txt = readFileSync(f, "utf8");
    const fams = new Set();
    for (const m of txt.matchAll(/fontFamily:\s*"?([^"\n]+)"?/g)) {
      const first = m[1].split(",")[0].trim().replace(/^['"]|['"]$/g, "");
      if (first && !first.startsWith("$")) fams.add(first);
    }
    for (const fam of fams) seen.set(fam, (seen.get(fam) ?? 0) + 1);
  }
  return { count: files.length, seen };
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("usage: node scripts/ingest-design-systems.mjs <voltagent-clone> [adele-clone]");
  process.exit(1);
}

const volt = familiesFromVoltAgent(args[0]);
console.log(`VoltAgent corpus: ${volt.count} systems, ${volt.seen.size} distinct primary families.\n`);
console.log("Curated font-vocab corroboration (✓ = appears in the corpus):");
let corroborated = 0;
let total = 0;
for (const [cat, names] of Object.entries(CURATED)) {
  const cells = names.map((n) => {
    total++;
    const c = volt.seen.get(n) ?? 0;
    if (c > 0) corroborated++;
    return c > 0 ? `${n}✓(${c})` : n;
  });
  console.log(`  ${cat.padEnd(11)} ${cells.join(", ")}`);
}
console.log(`\n${corroborated}/${total} curated families corroborated by the corpus.`);
console.log("Note: uncorroborated families are still valid Google Fonts — curated for loadability.");
