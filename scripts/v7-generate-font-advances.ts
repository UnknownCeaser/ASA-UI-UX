/**
 * Generates `src/core/v7/font-advance-tables.ts` — the measured per-family character advances the
 * diagram label audit widens boxes with.
 *
 * WHY MEASURE. r13/r13b/r13c each lost a cell to a label overlap the audit had passed. The bound was
 * a per-character-CLASS guess (0.72 em, 0.9 for capitals and digits) but advance is a property of
 * the FACE: r13c's mercury route map renders its labels in Futura, whose caps run past the guess, so
 * "Coast Line" and "Saltmere" cleared by 2 units in the audit and overlapped by 1.8 on the page.
 * Two rounds of tightening the constant could not fix a model that has no notion of which font it
 * is bounding.
 *
 * WHAT IS MEASURED. Diagram labels render as SVG `<text>` at `font-family: var(--asa-font-body)`
 * (renderer-preact.ts), so the subject is the BODY stack of every typography stance — a closed set.
 * Each character is measured with `getComputedTextLength()` on a real `<text>` node, which is the
 * same text engine that lays out the page, not a canvas approximation of it.
 *
 * WHY IN THE CAPTURE BROWSER. These stacks name faces that may or may not be installed
 * ("Inter", "JetBrains Mono"), and the page loads no webfonts, so what a stack RESOLVES to is a
 * property of the rendering environment. The table must describe the browser that renders the page
 * at capture, which is this headless Chromium. If capture ever moves to a different OS or container
 * image, regenerate — do not trust a table measured elsewhere. The resolved face is recorded per
 * stack so a drift is visible in the diff rather than silent.
 *
 * Run: npm run v7:font-advances
 */
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { TYPE_BY_STANCE } from "../src/core/design-system/tables.js";

/** Printable ASCII. Anything outside it falls back to the family's widest measured advance. */
const FIRST_CODE = 32;
const LAST_CODE = 126;
/** Measured at a large size and stored as a ratio, so the audit scales it to any font-size. */
const REFERENCE_SIZE = 200;

const measureSource = (stacks: readonly string[]): string => `(() => {
  const stacks = ${JSON.stringify(stacks)};
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "10"); svg.setAttribute("height", "10");
  svg.style.position = "absolute"; svg.style.visibility = "hidden";
  const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
  svg.appendChild(text); document.body.appendChild(svg);
  const out = {};
  for (const stack of stacks) {
    text.style.fontFamily = stack;
    text.style.fontSize = ${REFERENCE_SIZE} + "px";
    const advances = {};
    for (let code = ${FIRST_CODE}; code <= ${LAST_CODE}; code += 1) {
      const character = String.fromCharCode(code);
      // A lone space collapses in SVG text; measure it as the difference of a padded pair.
      if (character === " ") {
        text.textContent = "nn";
        const pair = text.getComputedTextLength();
        text.textContent = "n n";
        advances[character] = text.getComputedTextLength() - pair;
        continue;
      }
      text.textContent = character;
      advances[character] = text.getComputedTextLength();
    }
    // Provenance: the face the stack actually resolved to in this browser.
    let resolved = "";
    for (const family of stack.split(",")) {
      const name = family.trim().replace(/^["']|["']$/g, "");
      if (document.fonts.check(\`${REFERENCE_SIZE}px "\${name}"\`)) { resolved = name; break; }
    }
    out[stack] = { advances, resolved: resolved || "(generic fallback)" };
  }
  svg.remove();
  return out;
})()`;

/** The CSS font-family value the renderer emits for a stack, normalized to one comparable key. */
const stackValue = (families: readonly string[]): string =>
  families.map((family) => (/^(serif|sans-serif|monospace|cursive|fantasy)$/.test(family) ? family : `"${family}"`)).join(",");

const stances = Object.entries(TYPE_BY_STANCE);
const stacks = [...new Set(stances.map(([, type]) => stackValue(type.body)))];

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<!doctype html><html><body></body></html>");
const measured = await page.evaluate(measureSource(stacks)) as Record<string, { advances: Record<string, number>; resolved: string }>;
await browser.close();

const ratio = (value: number): number => Math.round((value / REFERENCE_SIZE) * 10000) / 10000;
const characters = Array.from({ length: LAST_CODE - FIRST_CODE + 1 }, (_, index) => String.fromCharCode(FIRST_CODE + index));

const tables: string[] = [];
const widest: Record<string, number> = {};
for (const stack of stacks) {
  const entry = measured[stack]!;
  const row = characters.map((character) => {
    const value = ratio(entry.advances[character] ?? 0);
    widest[character] = Math.max(widest[character] ?? 0, value);
    return value;
  });
  const stances_here = stances.filter(([, type]) => stackValue(type.body) === stack).map(([id]) => id);
  tables.push(
    `  // ${entry.resolved} — used by ${stances_here.join(", ")}\n` +
    `  ${JSON.stringify(stack)}: [${row.join(",")}],`,
  );
}

const source = `/**
 * Measured character advances for every governed BODY font stack, as a ratio of font-size.
 *
 * GENERATED by scripts/v7-generate-font-advances.ts — do not hand-edit; regenerate.
 *
 * Diagram labels render as SVG text in \`var(--asa-font-body)\`, and the label-feasibility audit
 * needs an upper bound on their real width. Two rounds of guessing that bound per character CLASS
 * still leaked sliver overlaps, because advance belongs to the FACE (r13c: Futura's caps outran the
 * guess by enough to overlap by 1.8 units in a diagram the audit had passed). These numbers come
 * from \`getComputedTextLength()\` on real SVG text in the capture browser, so audit and capture
 * cannot disagree about width.
 *
 * Each row is printable ASCII ${FIRST_CODE}..${LAST_CODE} in code order. Characters outside that range fall back to
 * the row's widest entry. Summing per-character advances ignores kerning, which is almost always
 * negative, so the sum stays an upper bound on the rendered run — which is the direction the audit
 * needs to be wrong in.
 *
 * The comment above each row names the face the stack RESOLVED to when measured. A different face
 * there means the font environment moved and the table must be regenerated.
 */

/** First code point covered by every row. */
export const V7_ADVANCE_FIRST_CODE = ${FIRST_CODE};
/** Last code point covered by every row. */
export const V7_ADVANCE_LAST_CODE = ${LAST_CODE};

/** CSS font-family value (exactly as the renderer emits it) → advance ratios in code order. */
export const V7_FONT_ADVANCE_TABLES: Readonly<Record<string, readonly number[]>> = {
${tables.join("\n")}
};

/** The widest advance any governed body face gives each character — the bound when the face is
 *  unknown, so an audit without a design system is conservative rather than merely heuristic. */
export const V7_WIDEST_ADVANCES: readonly number[] = [${characters.map((character) => widest[character]).join(",")}];
`;

writeFileSync("src/core/v7/font-advance-tables.ts", source);
console.log(`wrote ${stacks.length} body stacks x ${characters.length} characters`);
for (const stack of stacks) console.log(`  ${measured[stack]!.resolved.padEnd(22)} ${stack}`);
