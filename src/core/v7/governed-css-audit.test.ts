import assert from "node:assert/strict";
import { test } from "node:test";

import { auditGovernedCss, findInkGapContainers, findUnpaintedPalettes } from "./governed-css-audit.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { V7_EXPANSION_FAMILY_CSS } from "./register-expression-expansion.js";
import { renderV7Css } from "./renderer-preact.js";
import { previewDesignSystem } from "./preview-design-system.js";

const KNOWN_BAD = `.demo{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:1px;background:currentColor}.demo>li{background:var(--asa-color-bg)}`;
const DURABLE_FIX = `.demo{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:1px}.demo>li{background:var(--asa-color-bg);box-shadow:0 0 0 1px currentColor}`;

test("ink-gap lint has teeth: flags a painted grid that reveals its fill through a gap", () => {
  const findings = findInkGapContainers(KNOWN_BAD);
  assert.equal(findings.length, 1);
  assert.equal(findings[0]?.kind, "ink-gap-container");
  assert.equal(findings[0]?.selector, ".demo");
});

test("ink-gap lint clears the durable construction (transparent container + per-child hairline)", () => {
  assert.deepEqual(findInkGapContainers(DURABLE_FIX), []);
});

test("ink-gap lint ignores benign gapped grids and non-grid currentColor fills", () => {
  assert.deepEqual(findInkGapContainers(`.a{display:grid;gap:var(--s);background:var(--asa-color-bg)}`), []);
  assert.deepEqual(findInkGapContainers(`.b{display:grid;gap:0;background:currentColor}`), []);
  assert.deepEqual(findInkGapContainers(`.c{background:currentColor}`), []);
  assert.deepEqual(findInkGapContainers(`.d{display:block;gap:1px;background:currentColor}`), []);
});

// The governing invariant: the CSS ASA actually emits must carry no ink-gap container, for every
// archetype. Regression here fails `npm test` instead of surfacing as a ghost cell on a review board.
for (const archetype of ["steampunk", "diorama-aquarium", "swiss-modernist", "terminal-interactive"] as const) {
  test(`emitted governed CSS is free of ink-gap containers (${archetype})`, () => {
    const report = auditGovernedCss(renderV7Css(previewDesignSystem(archetype)));
    assert.ok(report.ruleCount > 0, "expected the audit to see governed rules");
    assert.deepEqual(
      report.findings,
      [],
      `ink-gap containers found: ${report.findings.map((finding) => finding.selector).join(", ")}`,
    );
  });
}

// --- unpainted-palette invariant -------------------------------------------------------------

/** The Dimensional Chrome v1 defect: family palette declared, never painted. */
const UNPAINTED_FAMILY = `.asa-v7-page[data-asa-archetype=dimensional-chrome]` +
  `{--asa-color-bg:#070910;--asa-color-fg:#eef1f8;--asa-color-accent:#c8d3e8}` +
  `.asa-v7-page[data-asa-archetype=dimensional-chrome] .asa-v7-scenefield{border-block:1px solid red}`;

const PAINTED_FAMILY = `.asa-v7-page[data-asa-archetype=dimensional-chrome]` +
  `{--asa-color-bg:#070910;--asa-color-fg:#eef1f8;background:var(--asa-color-bg);color:var(--asa-color-fg)}`;

test("unpainted-palette lint has teeth: flags a family that declares a palette it never applies", () => {
  const findings = findUnpaintedPalettes(UNPAINTED_FAMILY, {});
  assert.equal(findings.length, 1);
  assert.equal(findings[0]?.kind, "unpainted-palette");
  assert.match(findings[0]?.reason ?? "", /background or color/);
});

test("unpainted-palette lint clears a family that paints what it declares", () => {
  assert.deepEqual(findUnpaintedPalettes(PAINTED_FAMILY, {}), []);
});

test("unpainted-palette lint attributes register-scoped rules to their owning family", () => {
  // A register may redefine only the cascading vars; the archetype rule is what paints.
  const css = `.asa-v7-page[data-asa-archetype=fam]{background:var(--asa-color-bg);color:var(--asa-color-fg)}` +
    `.asa-v7-page[data-asa-register=reg]{--asa-color-bg:#000;--asa-color-fg:#fff}`;
  assert.deepEqual(findUnpaintedPalettes(css, { reg: "fam" }), []);
  // With no owning family in scope, the register's own redefinition is unpainted.
  assert.equal(findUnpaintedPalettes(`.asa-v7-page[data-asa-register=reg]{--asa-color-bg:#000}`, { reg: "orphan" }).length, 1);
});

test("unpainted-palette lint ignores scopes that never redefine the palette", () => {
  assert.deepEqual(findUnpaintedPalettes(`.asa-v7-page[data-asa-archetype=fam] .x{border:1px solid red}`, {}), []);
});

// The governing invariant over the real corpus: every archetype that redefines the governed palette
// must paint it. Verified sound at adoption — 21 of 24 archetypes redefine, and all 21 paint.
test("every governed family paints the palette it redefines (whole corpus)", () => {
  const registerOwners: Record<string, string> = {};
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) registerOwners[register.id] = profile.archetypeId;
  }
  const findings = findUnpaintedPalettes(V7_EXPANSION_FAMILY_CSS, registerOwners);
  assert.deepEqual(
    findings,
    [],
    `families declaring an unpainted palette: ${findings.map((finding) => finding.selector).join(", ")}`,
  );
});

// The r13 invariant: a rule that re-inks a media-grounded section must re-ground it in the same
// block. Rule "907" moved only the ink over [data-asa-surface=inverted]'s fg-colored ground and
// both r13 mercury editorials failed capture fg-on-fg at exactly 1.00. Pinned as an invariant over
// the emitted sheet, not byte offsets, so any future rule of the same shape is held to it too.
test("a rule that re-inks a media-grounded section also re-grounds it", () => {
  const blocks = [...V7_EXPANSION_FAMILY_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((match) => ({ selector: match[1]!.trim(), body: match[2]! }))
    .filter((block) => block.selector.includes(":has(>.asa-v7-background-media)"));
  assert.ok(blocks.length >= 1, "the media-grounded correction rule has disappeared from the sheet");
  for (const block of blocks) {
    if (!block.body.includes("color:var(--asa-color-fg)")) continue;
    assert.ok(
      block.body.includes("background-color:var(--asa-color-bg)"),
      `re-inks without re-grounding: ${block.selector} { ${block.body} }`,
    );
  }
});
