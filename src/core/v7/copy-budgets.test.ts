/**
 * copy budgets + word fit — the affordance and the physics agree.
 *
 * The 23/96 multi-prompt sweep failures reduced to one root: a long unbroken word ("photolithography",
 * 16 characters) in headline type, which wrapping cannot help. The fix is split across three surfaces
 * fed by ONE constant set: the stylesheet's word cap shrinks the type so the word fits (render never
 * breaks), the compiler warns when the shrink would cross the role's floor (the author hears it), and
 * copyBudgetsFor advertises the limits before any copy is written (the round-trip never happens).
 * These tests pin all three to the same arithmetic.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { assessDisplayWordFit, longestDisplayToken, V7_DISPLAY_FIT } from "./display-fit.js";
import { copyBudgetsFor, documentCopyBudgets, V7_DISPLAY_COPY_ROLES } from "./copy-budgets.js";
import { compilePageDocument, resolveColumnShares } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import type { PageNode } from "./contracts.js";

test("word fit: the sweep word shrinks within the headline floor; longer words warn", () => {
  // "photolithography" = 16 chars. At narrow (390px × 90vw = 351px measure) the word cap lands at
  // 351/(16 × .62) ≈ 35.4px — beneath the 48px display floor but above the 32px headline floor.
  const display = assessDisplayWordFit(16, 1, V7_DISPLAY_FIT.floorPx);
  const headline = assessDisplayWordFit(16, 1, V7_DISPLAY_FIT.headlineFloorPx);
  assert.equal(display.feasible, false);
  assert.equal(headline.feasible, true);
  assert.equal(headline.bindingViewport, "narrow");
  // An 18-char word crosses even the headline floor: 351/(18 × .62) ≈ 31.5px.
  assert.equal(assessDisplayWordFit(18, 1, V7_DISPLAY_FIT.headlineFloorPx).feasible, false);
});

test("a hero headline with an unfittable word warns, naming the word; a fittable one stays silent", () => {
  const noisy = marketingFixture("dimensional-chrome");
  noisy.nodes.find((node) => node.component === "Hero")!.props.headline = "Superb microlithographical tooling";
  const compiled = compilePageDocument(noisy, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, "word fit is a warning, not a refusal — the stylesheet's cap keeps the render clean");
  const warning = compiled.diagnostics.find((item) => item.code === "V7_DISPLAY_TEXT_INFEASIBLE" && /microlithographical/.test(item.message));
  assert.ok(warning, compiled.diagnostics.map((item) => item.message).join("; "));
  assert.match(warning!.message, /cannot wrap/);

  const quiet = marketingFixture("dimensional-chrome");
  quiet.nodes.find((node) => node.component === "Hero")!.props.headline = "Precision photolithography benches";
  const quietCompiled = compilePageDocument(quiet, { distinctivenessGate: "report" });
  assert.ok(
    !quietCompiled.diagnostics.some((item) => item.code === "V7_DISPLAY_TEXT_INFEASIBLE" && /photolithography/.test(item.message)),
    "a 16-char word holds the headline floor — the cap absorbs it silently",
  );
});

test("budgets advertise the same numbers the compiler enforces", () => {
  const hero = copyBudgetsFor("Hero");
  assert.equal(hero.length, 1);
  assert.equal(hero[0]!.property, "headline");
  assert.equal(hero[0]!.maxWords, 14);
  assert.equal(hero[0]!.maxWordChars, 16); // floor(351 / (32 × .66))

  const heading = copyBudgetsFor("Heading");
  assert.equal(heading[0]!.maxChars, 29); // floor(351 × 3 / (48 × .75))
  assert.equal(heading[0]!.maxWordChars, 11); // floor(351 / (48 × .66))

  assert.equal(copyBudgetsFor("Stack").length, 0);
  // Every registry role yields a budget — the affordance covers exactly what the compiler word-caps.
  for (const role of V7_DISPLAY_COPY_ROLES) {
    assert.ok(copyBudgetsFor(role.component).some((budget) => budget.property === role.property));
  }
});

test("longest token counts whitespace-delimited runs, and shares resolve per node", () => {
  assert.equal(longestDisplayToken("ships 40,000 units"), 6); // "40,000" is one visual token
  const nodes: PageNode[] = [
    { id: "field_1", component: "Field", componentVersion: 1, props: { spans: [9, 3] }, slots: { children: [
      { id: "wide_child", component: "Heading", componentVersion: 1, props: { text: "A" } },
      { id: "narrow_child", component: "Heading", componentVersion: 1, props: { text: "B" } },
    ] } },
    { id: "hero_main", component: "Hero", componentVersion: 1, props: { headline: "C" } },
  ];
  const shares = resolveColumnShares(nodes);
  assert.equal(shares.get("hero_main"), 1);
  assert.equal(shares.get("wide_child"), 0.75);
  assert.equal(shares.get("narrow_child"), 0.25);
  const budgets = documentCopyBudgets(nodes, shares);
  assert.ok(budgets["hero_main"]);
  assert.ok(budgets["narrow_child"]);
});
