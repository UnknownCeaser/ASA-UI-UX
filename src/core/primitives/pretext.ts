/**
 * pretext primitive — runtime text-layout library (@chenglou/pretext).
 *
 * What pretext does: segments text via Intl.Segmenter, measures via canvas,
 * then pure-arithmetic line layout. Enables text flowing around arbitrary
 * SVG obstacles at 60fps without DOM reflow — the signature Liquid Text move.
 *
 * We vendor the built ESM from node_modules on first use and serve it at
 * /primitives/pretext/ via the Express static route. Generated HTML imports
 * from that URL, never from npm.
 */

import { constants, access, cp, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Subdirectory within ASA's output/ root where vendored pretext lives. */
export const PRETEXT_OUTPUT_SUBPATH = "primitives/pretext";

/** URL path the generated HTML imports from. Matches the Express static mount. */
export const PRETEXT_URL_PATH = "/primitives/pretext";

/** Module entry point the LLM imports. */
export const PRETEXT_ENTRY = `${PRETEXT_URL_PATH}/layout.js`;

/** Source of the pretext dist — npm-installed in asa/package.json. */
const PRETEXT_DIST_SRC = resolve(
  __dirname,
  "../../../node_modules/@chenglou/pretext/dist",
);

let vendorPromise: Promise<void> | null = null;

/**
 * Copies `@chenglou/pretext`'s built ESM dist into `output/primitives/pretext/`.
 * Idempotent and memoized — safe to call from server startup AND per-vibe
 * composition without incurring redundant fs work.
 *
 * `outputRoot` is ASA's output/ directory (where `designs/` also lives).
 */
export async function ensurePretextBundle(outputRoot: string): Promise<void> {
  if (!vendorPromise) {
    vendorPromise = vendor(outputRoot);
  }
  return vendorPromise;
}

async function vendor(outputRoot: string): Promise<void> {
  const target = resolve(outputRoot, PRETEXT_OUTPUT_SUBPATH);
  const layoutJs = resolve(target, "layout.js");

  // Skip if already vendored — fs check is cheap and avoids spurious recopies.
  try {
    await access(layoutJs, constants.R_OK);
    return;
  } catch {
    // Fall through to copy.
  }

  try {
    await access(PRETEXT_DIST_SRC, constants.R_OK);
  } catch {
    throw new Error(
      `pretext: source dist not found at ${PRETEXT_DIST_SRC}. ` +
        `Run \`npm install @chenglou/pretext\` in asa/.`,
    );
  }

  await mkdir(target, { recursive: true });
  await cp(PRETEXT_DIST_SRC, target, { recursive: true });
  console.log(`[asa] vendored pretext → ${target}`);
}

/**
 * Prompt-ready snippet shown to the LLM so it has a concrete, copy-pasteable
 * skeleton. Kept in this module (not prompt-assembler) so the import path and
 * the snippet live next to each other.
 */
export const PRETEXT_SNIPPET = `<script type="module">
  import {
    prepare,
    layoutWithLines,
    materializeLineRange,
  } from '${PRETEXT_ENTRY}';

  // 1. Prepare once per (text, font) pair — expensive.
  const prepared = prepare(
    document.getElementById('flow-text').textContent,
    '400 18px/1.4 "Times New Roman", serif',
  );

  // 2. Layout on resize — cheap (~0.2ms for 500 words).
  function render() {
    const container = document.getElementById('flow-container');
    const maxWidth = container.clientWidth;
    const { lines } = layoutWithLines(prepared, maxWidth, 28);
    container.innerHTML = lines
      .map((line) => \`<div style="height:28px">\${materializeLineRange(prepared, line)}</div>\`)
      .join('');
  }

  document.fonts.ready.then(render);
  window.addEventListener('resize', render);
</script>`;
