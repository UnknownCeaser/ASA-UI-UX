/**
 * The intent extractor is on the path of every generation, including the standalone V7 one. Three
 * failure modes surfaced when the dimensional-chrome copy round fed it briefs it had not been tuned
 * against — all three were silent or fatal rather than diagnostic, and all three are pinned here.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createFallbackIntentPlan, prepositionalSubject } from "./intent.js";

const wordsOf = (value: string) => value.trim().split(/\s+/).filter(Boolean).length;

test("request nouns outside the known allowlist still resolve a real subject", () => {
  // REQUEST_PREFIX only enumerates site/website/page/magazine/publication/journal. Six of eight new
  // editorial briefs used a noun outside it; each silently degraded to "Explore <entire prompt>".
  for (const noun of ["review", "anthology", "dossier", "collection", "record", "storefront", "brochure"]) {
    const plan = createFallbackIntentPlan(
      `Publish an editorial ${noun} for Harbour Quarterly with shipping histories, an archival photo feature, and a lead essay on port towns.`,
    );
    assert.doesNotMatch(plan.primaryGoal, /^Explore Publish/i, `"${noun}" degraded to the whole-prompt fallback`);
    assert.match(plan.product, /Harbour Quarterly/i, `"${noun}" failed to extract the subject`);
  }
});

test("a headline can never exceed the display-copy budget the compiler enforces", () => {
  // An over-length proposition used to fail the entire page at compile time:
  // "Display copy has 19 words; this role permits at most 8."
  const hostile = [
    "Publish an editorial review for Harbour Quarterly covering shipping history and archival photography across many decades of port town life",
    "Create a marketing site for a company",
    "Build something for Foldspace that helps distributed hybrid teams coordinate desks across many offices and time zones",
    "make a page for Ridgeline Supply",
  ];
  for (const prompt of hostile) {
    const plan = createFallbackIntentPlan(prompt);
    assert.ok(wordsOf(plan.primaryGoal) <= 8, `"${plan.primaryGoal}" is ${wordsOf(plan.primaryGoal)} words`);
    assert.ok(plan.primaryGoal.trim().length > 0, "a clamped headline must still say something");
  }
});

test("action phrases are never spliced in after a preposition", () => {
  // Both copy-round reviewers flagged the ungrammatical form, and it is visible in shipped captures:
  // "A deterministic local composition for understand distributed systems".
  assert.equal(prepositionalSubject("Understand distributed systems", "Trace North"), "Trace North");
  assert.equal(prepositionalSubject("Compare incidents", "Trace North"), "Trace North");
  assert.equal(prepositionalSubject("Start a technical trial", "Trace North"), "Trace North");
  // A genuine noun phrase is kept — the fallback must not fire indiscriminately.
  assert.equal(prepositionalSubject("A regional rail operator", "Meridian"), "A regional rail operator");
  assert.equal(prepositionalSubject("Seasonal growers' notes", "Slow Harvest"), "Seasonal growers' notes");
  // With no fallback available the object is dropped rather than made ungrammatical.
  assert.equal(prepositionalSubject("Understand distributed systems", ""), "");
});

test("the tuned corpus prompts are unchanged by the repair", () => {
  // The two prompts every prior family board was scored against must extract exactly as before, or
  // the historical evidence is no longer comparable.
  const marketing = createFallbackIntentPlan(
    "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.",
  );
  assert.equal(marketing.pageKind, "marketing");
  assert.equal(marketing.primaryGoal, "Understand distributed systems.");
  const editorial = createFallbackIntentPlan(
    "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.",
  );
  assert.equal(editorial.pageKind, "editorial");
  assert.equal(editorial.primaryGoal, "Durable public-life reports.");
});

test("scene chapters never repeat the same title under different labels", async () => {
  // `primaryGoal` is derived from facts[0], so the naive triple repeated itself. Both blinded
  // reviewers of the subagent-authored round flagged "Origin: X" / "Field: X", and three of four
  // pages were failed for it — a seed defect in a component the agent could not edit.
  const { createRegisterSceneField } = await import("./seed.js");
  for (const prompt of [
    "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.",
    "Create a marketing site for Northwind, a tool for small teams",
    "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.",
  ]) {
    const plan = createFallbackIntentPlan(prompt);
    const node = createRegisterSceneField("mercury-atelier", plan.pageKind as "marketing" | "editorial", plan);
    const titles = ((node.props as { chapters?: { title: string }[] }).chapters ?? []).map((c) => c.title);
    const bodies = titles.map((t) => t.split(":").slice(1).join(":").trim().toLowerCase());
    assert.equal(new Set(bodies).size, bodies.length, `repeated chapter subject in ${JSON.stringify(titles)}`);
  }
});

test("a thousands separator is not read as a clause boundary", () => {
  // Six blinded rounds missed this because every brief in the corpus happened to contain no number
  // above 999. The first brief that did — "a public collection of 40,000 coastal survey photographs" —
  // split at the comma and shipped "A public collection of 40." as the page's headline, with the orphan
  // "000 coastal survey photographs" as a feature title. Found by an author reading its own seed.
  const plan = createFallbackIntentPlan(
    "Create a marketing site for the Meridian Line Archive, a public collection of 40,000 coastal survey photographs from 1890 to 1975, free to browse and licensed for research.",
  );
  assert.match(plan.primaryGoal, /40,000/, `the figure was split: ${plan.primaryGoal}`);
  for (const fact of plan.facts) assert.doesNotMatch(fact, /^0{3}\b/, `orphaned digit group: ${fact}`);
  // A comma that genuinely ends a clause must still split, including straight after a year.
  assert.ok(plan.facts.some((fact) => /^Free to browse/i.test(fact)), `clause after "1975," was swallowed: ${plan.facts.join(" / ")}`);
  // Larger groupings and mid-sentence figures behave too.
  const scaled = createFallbackIntentPlan("Create a marketing site for Ledger, a service handling 1,250,000 records for 3,400 teams, billed monthly.");
  assert.ok(scaled.facts.every((fact) => !/^\d{3}\b/.test(fact)), scaled.facts.join(" / "));
});
