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
/** Subdirectory within ASA's output/ root where vendored pretext lives. */
export declare const PRETEXT_OUTPUT_SUBPATH = "primitives/pretext";
/** URL path the generated HTML imports from. Matches the Express static mount. */
export declare const PRETEXT_URL_PATH = "/primitives/pretext";
/** Module entry point the LLM imports. */
export declare const PRETEXT_ENTRY = "/primitives/pretext/layout.js";
/**
 * Copies `@chenglou/pretext`'s built ESM dist into `output/primitives/pretext/`.
 * Idempotent and memoized — safe to call from server startup AND per-vibe
 * composition without incurring redundant fs work.
 *
 * `outputRoot` is ASA's output/ directory (where `designs/` also lives).
 */
export declare function ensurePretextBundle(outputRoot: string): Promise<void>;
/**
 * Prompt-ready snippet shown to the LLM so it has a concrete, copy-pasteable
 * skeleton. Kept in this module (not prompt-assembler) so the import path and
 * the snippet live next to each other.
 */
export declare const PRETEXT_SNIPPET = "<script type=\"module\">\n  import {\n    prepare,\n    layoutWithLines,\n    materializeLineRange,\n  } from '/primitives/pretext/layout.js';\n\n  // 1. Prepare once per (text, font) pair \u2014 expensive.\n  const prepared = prepare(\n    document.getElementById('flow-text').textContent,\n    '400 18px/1.4 \"Times New Roman\", serif',\n  );\n\n  // 2. Layout on resize \u2014 cheap (~0.2ms for 500 words).\n  function render() {\n    const container = document.getElementById('flow-container');\n    const maxWidth = container.clientWidth;\n    const { lines } = layoutWithLines(prepared, maxWidth, 28);\n    container.innerHTML = lines\n      .map((line) => `<div style=\"height:28px\">${materializeLineRange(prepared, line)}</div>`)\n      .join('');\n  }\n\n  document.fonts.ready.then(render);\n  window.addEventListener('resize', render);\n</script>";
//# sourceMappingURL=pretext.d.ts.map