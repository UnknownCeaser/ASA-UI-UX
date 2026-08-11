import test from "node:test";
import assert from "node:assert/strict";
import { anchorSlug, declaredAnchors, generatedAnchors, normalizeAnchors, resolveAnchor } from "./anchors.js";
import { documentAnchorIndex, compilePageDocument } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";

test("a slug is what a person would type for the words on screen", () => {
  assert.equal(anchorSlug("Routes, live status and season tickets"), "routes-live-status-and-season-tickets");
  // Bounded, and never left ending on the hyphen the cut created.
  assert.equal(anchorSlug("Every request, service and dependency renders as one traceable structure"),
    "every-request-service-and-dependency");
  assert.equal(anchorSlug("Service tiers"), "service-tiers");
  assert.equal(anchorSlug("  Café  Séance  "), "cafe-seance");
  assert.equal(anchorSlug("The Commons — Built to Outlast"), "the-commons-built-to-outlast");
  // Not names: an empty result and a bare index would collide with story-NN or mean nothing.
  assert.equal(anchorSlug("—  —"), undefined);
  assert.equal(anchorSlug("07"), undefined);
});

test("a generated slug never shadows an id the page already renders", () => {
  const nodes = [
    { id: "features_main", component: "FeatureGrid", props: { heading: "System" } },
    { id: "cta_main", component: "CTA", props: { heading: "Start" } },
  ] as never;
  // "system" and "start" are real aliases FeatureGrid and CTA emit; the generator must not claim them.
  const generated = generatedAnchors(nodes, new Set(["system", "start"]), (node) => node.id);
  assert.equal(generated.has("system"), false);
  assert.equal(generated.has("start"), false);
});

test("the first section to claim a name keeps it, and the second goes unnamed", () => {
  const nodes = [
    { id: "a_main", component: "FeatureGrid", props: { heading: "Routes" } },
    { id: "b_main", component: "MediaSection", props: { heading: "Routes" } },
  ] as never;
  const generated = generatedAnchors(nodes, new Set(), (node) => node.id);
  assert.equal(generated.get("routes"), "a_main");
  assert.equal([...generated.values()].filter((id) => id === "b_main").length, 0,
    "a suffixed #routes-2 is not a name anyone would guess, so it is not offered");
});

test("normalizeAnchors rewrites only internal hrefs, and leaves untouched props identical", () => {
  const props = {
    links: [{ label: "Routes", href: "#routes" }, { label: "Docs", href: "https://example.com" }],
    heading: "Untouched",
  };
  const next = normalizeAnchors(props, (target) => (target === "routes" ? "features_main" : undefined));
  assert.equal(next.links[0]!.href, "#features_main");
  assert.equal(next.links[1]!.href, "https://example.com", "external links are not anchors");
  assert.equal(next.heading, "Untouched");
  // An unresolvable target is left exactly as written so validation still reports it.
  assert.equal(normalizeAnchors({ href: "#nope" }, () => undefined).href, "#nope");
});

/**
 * The whole point, end to end: the link every blind author actually wrote now compiles, and lands on
 * the element the page really renders.
 */
test("an author may link to a section by what it says, and the compiler resolves it", () => {
  const document = marketingFixture("dimensional-chrome");
  const features = document.nodes.find((node) => node.component === "FeatureGrid")!;
  features.props.heading = "Compare incidents";
  const navbar = document.nodes.find((node) => node.component === "Navbar")!;
  navbar.props.links = [{ label: "Incidents", href: "#compare-incidents" }];

  const index = documentAnchorIndex(document);
  assert.equal(index.get("compare-incidents"), features.id);

  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  assert.equal(compiled.diagnostics.filter((d) => d.code === "V7_CONTENT_ANCHOR_UNRESOLVED").length, 0);
  const compiledNav = compiled.page!.nodes.find((node) => node.component === "Navbar")!;
  assert.equal((compiledNav.props as { links: { href: string }[] }).links[0]!.href, `#${features.id}`,
    "the DOM keeps its own ids; only the href is normalized");
});

/**
 * The measured reason resolution is exact. Matching an author's topic word against section slugs
 * scored 5/20 on the boards' real invented anchors and two were wrong — #status and #routes landing
 * on gallery captions. This pins the safe behaviour so nobody re-introduces the loose rule.
 */
test("a topic word that merely appears inside a section's name does not resolve", () => {
  const generated = new Map([["routes-in-one-plate", "gallery_field_01"], ["service-tiers-and-turnaround", "ledger_register"]]);
  assert.equal(resolveAnchor("routes", generated), undefined, "a caption containing the word is not the section the author meant");
  assert.equal(resolveAnchor("tiers", generated), undefined);
  assert.equal(resolveAnchor("routes-in-one-plate", generated), "gallery_field_01", "the full generated name still resolves");
});

test("a link to nothing is still refused, and the refusal now names both vocabularies", () => {
  const document = marketingFixture("dimensional-chrome");
  const navbar = document.nodes.find((node) => node.component === "Navbar")!;
  navbar.props.links = [{ label: "Nowhere", href: "#pricing-tiers" }];
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  const unresolved = compiled.diagnostics.find((d) => d.code === "V7_CONTENT_ANCHOR_UNRESOLVED");
  assert.ok(unresolved, "an invented target with no matching section must still fail");
  assert.match(unresolved!.message, /Link by section id/);
  assert.match(unresolved!.message, /or by what the section says/);
});

/**
 * The reliable half of the vocabulary. Nothing is inferred here — the author supplies the name and
 * the engine only canonicalizes it — which is why this cannot resolve to a section nobody meant.
 */
test("a declared anchor is normalized, and the section becomes linkable by it", () => {
  const document = marketingFixture("dimensional-chrome");
  const features = document.nodes.find((node) => node.component === "FeatureGrid")!;
  features.props.heading = "How teams read the system";
  features.anchor = "Routes";
  const navbar = document.nodes.find((node) => node.component === "Navbar")!;
  navbar.props.links = [{ label: "Routes", href: "#routes" }];

  // The heading says nothing about routes: only the declaration makes this link resolve.
  assert.equal(documentAnchorIndex(document).get("routes"), features.id);
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.diagnostics.filter((d) => d.code === "V7_CONTENT_ANCHOR_UNRESOLVED").length, 0);
  const nav = compiled.page!.nodes.find((node) => node.component === "Navbar")!;
  assert.equal((nav.props as { links: { href: string }[] }).links[0]!.href, `#${features.id}`);
});

test("a declared anchor never shadows a real id, and a second claim is refused not suffixed", () => {
  const nodes = [
    { id: "a_main", component: "FeatureGrid", props: {}, anchor: "Routes" },
    { id: "b_main", component: "MediaSection", props: {}, anchor: "routes" },
    { id: "c_main", component: "CTA", props: {}, anchor: "Start" },
  ] as never;
  const { anchors, conflicts } = declaredAnchors(nodes, new Set(["start"]), (node) => node.id);
  assert.equal(anchors.get("routes"), "a_main");
  assert.equal(conflicts.length, 2);
  assert.match(conflicts[0]!.reason, /already claimed by a_main/);
  assert.match(conflicts[1]!.reason, /already the id of a section/);
  assert.equal(anchors.has("start"), false, "a declaration may never take over an id the page renders");
});

test("a declared anchor outranks the name derived from a heading", () => {
  const nodes = [
    { id: "a_main", component: "FeatureGrid", props: { heading: "Service tiers" }, anchor: "Pricing" },
  ] as never;
  const declared = declaredAnchors(nodes, new Set(), (node) => node.id).anchors;
  assert.equal(declared.get("pricing"), "a_main");
  const generated = generatedAnchors(nodes, new Set([...declared.keys()]), (node) => node.id);
  assert.equal(generated.get("service-tiers"), "a_main", "the heading name still works as a fallback");
});

/**
 * The call that ended both live runs, now survivable.
 *
 * An agent wrote a navbar before deciding where its links went. The compiler refused "#" as a dead
 * end — right about the page, fatal for the session, because refusing also discarded the copy in the
 * same transactional call. It re-sent the identical navbar 29 times rather than abandon the
 * placeholders. An absence is not a claim, so it warns and degrades instead.
 */
test("an undecided link warns and renders as text; a named missing target still fails", () => {
  const document = marketingFixture("dimensional-chrome");
  const navbar = document.nodes.find((node) => node.component === "Navbar")!;
  navbar.props.links = [{ label: "Issue", href: "#" }, { label: "Reports", href: "#" }];

  const undecided = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(undecided.ok, true, "an undecided link must not wedge the document");
  const warning = undecided.diagnostics.find((item) => item.code === "V7_CONTENT_ANCHOR_UNRESOLVED");
  assert.equal(warning?.severity, "warning");
  assert.match(warning!.message, /renders as plain text rather than a dead link/);

  // A named target the page does not render is a claim, not an absence, and stays an error.
  navbar.props.links = [{ label: "Pricing", href: "#pricing-tiers" }];
  const claimed = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(claimed.diagnostics.find((item) => item.code === "V7_CONTENT_ANCHOR_UNRESOLVED")?.severity, "error");
});

/**
 * Caught by reading an author's own explanation before it ever failed. A subagent declared
 * anchor "Issue" on the EditorialMasthead — the component whose emitted alias IS `issue` — which is
 * the affordance working perfectly, and the conflict rule called it a collision. Naming a section by
 * a name it already answers to is redundant, not contested, and failing it would punish exactly the
 * behaviour the prompt asks for.
 */
test("naming a section by a name it already answers to is redundant, not a conflict", () => {
  const nodes = [
    { id: "masthead_main", component: "EditorialMasthead", props: {}, anchor: "Issue" },
    { id: "features_main", component: "FeatureGrid", props: {}, anchor: "System" },
    { id: "cta_main", component: "CTA", props: {}, anchor: "Start" },
  ] as never;
  const renderedIdFor = (node: { id: string; component: string }): string =>
    node.component === "EditorialMasthead" ? "issue" : node.id;
  const ownIdsOf = (node: { id: string; component: string }): string[] =>
    node.component === "EditorialMasthead" ? ["issue"]
      : node.component === "FeatureGrid" ? [node.id, "system"]
        : node.component === "CTA" ? [node.id, "start"] : [node.id];

  const { conflicts } = declaredAnchors(nodes, new Set(["issue", "system", "start"]), renderedIdFor as never, ownIdsOf as never);
  assert.deepEqual(conflicts, [], "every one of these names the node's own alias");

  // A DIFFERENT node reaching for that name is still a genuine collision.
  const contested = [{ id: "media_register", component: "MediaSection", props: {}, anchor: "Issue" }] as never;
  const clash = declaredAnchors(contested, new Set(["issue"]), (node) => node.id, (node) => [node.id]);
  assert.equal(clash.conflicts.length, 1);
  assert.match(clash.conflicts[0]!.reason, /already the id of a section/);
});
