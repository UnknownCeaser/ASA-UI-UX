/**
 * The instrument's own boundary tests. The load-bearing one is `two conformant pages collide` —
 * that collision is the reading `createCompositionFingerprint` cannot produce, because it hashes a
 * resolved tree the register wrote.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PageDocument, PageKind, PageNode, StyleAxes } from "./contracts.js";
import { createDefaultArtistryIntent } from "./artistry.js";
import { getArchetypeRegister } from "./profiles.js";
import { resolveStyleCommitment } from "./registers.js";
import { measureRegisterDivergence, summarizeDivergence } from "./register-divergence.js";

const ARCHETYPE = "dimensional-chrome";
const REGISTER = "chrome-foundry";

function registerOrThrow(registerId = REGISTER) {
  const register = getArchetypeRegister(ARCHETYPE, registerId);
  if (!register) throw new Error(`Fixture register ${registerId} is missing.`);
  return register;
}

/** Builds the page the register itself describes, so conformance is derived rather than hardcoded. */
function conformantDocument(kind: PageKind = "marketing", id = "page_divergence_fixture"): PageDocument {
  const register = registerOrThrow();
  const spine = kind === "marketing" || kind === "editorial" ? register.layout.sectionBlueprint[kind] : ["Navbar", "Footer"];
  const nodes: PageNode[] = spine.map((component, index) => ({
    id: `${component.toLowerCase()}_${index}`,
    component,
    componentVersion: 1,
    props: {},
  }));
  return {
    schemaVersion: 3,
    id,
    kind,
    identity: { archetypeId: ARCHETYPE, designSystemId: `ds_${id}`, version: 1 },
    route: "/",
    style: resolveStyleCommitment(register),
    artistry: createDefaultArtistryIntent(ARCHETYPE, nodes, REGISTER),
    nodes,
  };
}

test("a page that takes the blueprint whole reports no departures", () => {
  const divergence = measureRegisterDivergence(conformantDocument());
  assert.ok(divergence);
  assert.equal(divergence.spine.identical, true);
  assert.equal(divergence.spine.distance, 0);
  assert.equal(divergence.axes.departed, 0);
  assert.equal(divergence.variants.departed, 0);
  assert.equal(divergence.departures.length, 0);
  assert.equal(divergence.departureRate, 0);
  assert.equal(divergence.fingerprint, "conformant");
});

test("two conformant pages collide — the reading the composition fingerprint hides", () => {
  const first = measureRegisterDivergence(conformantDocument("marketing", "page_one"));
  const second = measureRegisterDivergence(conformantDocument("marketing", "page_two"));
  assert.equal(first?.fingerprint, second?.fingerprint);
  assert.equal(summarizeDivergence([first!, second!]).distinctFingerprints, 1);
  assert.equal(summarizeDivergence([first!, second!]).fullyConformant, 2);
});

test("omitting a variant is inheritance, restating the default is not a departure", () => {
  const document = conformantDocument();
  const hero = document.nodes.find((node) => node.component === "Hero");
  assert.ok(hero, "the chrome-foundry marketing blueprint is expected to carry a Hero");
  const inherited = measureRegisterDivergence(document);
  assert.ok(inherited);
  assert.ok(inherited.variants.inherited > 0);
  assert.equal(inherited.variants.restated, 0);

  hero.variant = registerOrThrow().recipes["Hero"]!.defaultVariant;
  const restated = measureRegisterDivergence(document);
  assert.ok(restated);
  assert.equal(restated.variants.restated, 1);
  assert.equal(restated.variants.departed, 0);
  assert.equal(restated.fingerprint, "conformant");
});

test("choosing a different variant is a departure and names the node", () => {
  const document = conformantDocument();
  const register = registerOrThrow();
  const hero = document.nodes.find((node) => node.component === "Hero");
  assert.ok(hero);
  const other = register.recipes["Hero"]!.allowedVariants.find((v) => v !== register.recipes["Hero"]!.defaultVariant);
  assert.ok(other, "Hero is expected to allow more than one variant in this register");
  hero.variant = other;

  const divergence = measureRegisterDivergence(document);
  assert.ok(divergence);
  assert.equal(divergence.variants.departed, 1);
  const departure = divergence.departures.find((item) => item.kind === "variant");
  assert.equal(departure?.nodeId, hero.id);
  assert.equal(departure?.authored, other);
  assert.equal(departure?.supplied, register.recipes["Hero"]!.defaultVariant);
  assert.notEqual(divergence.fingerprint, "conformant");
});

test("an axis the author moved off the register's default is counted", () => {
  const document = conformantDocument();
  const register = registerOrThrow();
  const axis: keyof StyleAxes = "ornament";
  const other = register.allowedAxes[axis].find((value) => value !== register.defaults[axis]);
  assert.ok(other, "chrome-foundry is expected to allow more than one ornament value");
  document.style = { ...document.style, axes: { ...document.style.axes, [axis]: other } };

  const divergence = measureRegisterDivergence(document);
  assert.ok(divergence);
  assert.equal(divergence.axes.departed, 1);
  assert.equal(divergence.departures.some((item) => item.kind === "axis" && item.subject === axis), true);
});

test("a spine the author rebuilt reports distance and one spine departure", () => {
  const document = conformantDocument();
  document.nodes = document.nodes.filter((node) => node.component !== "Ticker");
  const divergence = measureRegisterDivergence(document);
  assert.ok(divergence);
  assert.equal(divergence.spine.identical, false);
  assert.ok(divergence.spine.distance >= 1);
  assert.equal(divergence.departures.filter((item) => item.kind === "spine").length, 1);
});

test("spine divergence is unmeasurable, not zero, on the kinds sectionBlueprint does not cover", () => {
  const divergence = measureRegisterDivergence(conformantDocument("dashboard"));
  assert.ok(divergence);
  assert.equal(divergence.spine.comparable, false);
  assert.equal(divergence.spine.supplied.length, 0);
});

test("marks are reported as authorship, never as a departure", () => {
  const document = conformantDocument();
  document.nodes[0]!.marks = { edge: "ruled", emphasis: "strong" };
  const divergence = measureRegisterDivergence(document);
  assert.ok(divergence);
  assert.equal(divergence.marks.markedNodes, 1);
  assert.equal(divergence.marks.distinctValues, 2);
  assert.equal(divergence.departures.length, 0, "a mark has no supplied baseline to depart from");
});

test("an unresolvable register is not this instrument's business", () => {
  const document = conformantDocument();
  document.style = { ...document.style, registerId: "no-such-register" };
  assert.equal(measureRegisterDivergence(document), undefined);
});

test("an empty corpus summarizes to zeroes rather than NaN", () => {
  assert.deepEqual(summarizeDivergence([]), {
    documents: 0,
    fullyConformant: 0,
    distinctFingerprints: 0,
    meanDepartureRate: 0,
    meanSpineDistance: 0,
  });
});
