/**
 * Rung 4 — the author writes the fragment and owns it.
 *
 * Before this, `escapeHatch` could only cite a capability the catalog already held, so nothing new
 * could ever be authored — only re-used. The escape hatch was a ladder with one rung, reachable only
 * from above. What changes here is not the safety (the same fail-closed sanitizer runs, the fallback
 * is still mandatory) but WHO the refusal is addressed to: the author, about their markup.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PageDocument } from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import { artistryCapabilityFromAuthoredEscape, escapeTelemetryRef } from "./artistry.js";

const HTML = '<figure class="proof"><p><strong>Bench proof</strong></p><p>Measured at rated load.</p></figure>';
const CSS = ".proof{display:grid;gap:1rem}";
const WHY = "The catalog has no two-column proof sheet that keeps the measurement beside its claim.";

function swizzled(overrides: Partial<PageDocument["artistry"]["escapeHatch"] & object> = {}): PageDocument {
  const document = marketingFixture("brutalist-maximalist");
  document.artistry.escapeHatch = {
    authored: { html: HTML, css: CSS },
    targetNodeId: "features_main",
    fallbackNodeId: "features_main",
    justification: WHY,
    ...overrides,
  };
  return document;
}

test("an authored fragment compiles, renders, and is recorded as authored", () => {
  const result = compilePageDocument(swizzled());
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const escape = result.page?.distinctiveness.escapeHatch;
  assert.equal(escape?.status, "authored");
  assert.ok(escape?.status === "authored" && escape.digest.length > 0);
  assert.equal(result.page?.escapeFragment?.origin, "authored");
  assert.equal(result.page?.escapeFragment?.html, HTML);
  assert.equal(result.page?.escapeFragment?.capabilityId, undefined);
});

test("unsafe markup is refused TO THE AUTHOR, naming the construct", () => {
  const result = compilePageDocument(swizzled({ authored: { html: `${HTML}<script>x()</script>`, css: CSS } }));
  assert.equal(result.ok, false);
  const finding = result.diagnostics.find((item) => item.code === "V7_ARTISTRY_ESCAPE_UNSAFE");
  assert.ok(finding, "an authored fragment fails as authored, not as unapproved");
  assert.match(finding.message, /script/);
  assert.ok(
    !result.diagnostics.some((item) => item.code === "V7_ARTISTRY_ESCAPE_UNAPPROVED"),
    "approval is not the question being asked any more",
  );
});

test("the fallback is the price of the rung, not a formality", () => {
  const result = compilePageDocument(swizzled({ fallbackNodeId: "no_such_node" }));
  assert.equal(result.ok, false);
  const finding = result.diagnostics.find((item) => item.code === "V7_ARTISTRY_ESCAPE_UNSAFE");
  assert.match(finding!.message, /fallback node "no_such_node" is not in this document/);
});

test("owning a fragment requires saying what the catalog could not do", () => {
  // Too short is caught by the schema's own minLength, which gets there first.
  const terse = compilePageDocument(swizzled({ justification: "looks better" }));
  assert.equal(terse.ok, false);
  assert.ok(terse.diagnostics.some((item) => item.code === "V7_ARTISTRY_INTENT_INVALID"));

  // Long enough for the schema and empty of content is what the assessment's own check is for: it
  // trims, and minLength does not.
  const blank = compilePageDocument(swizzled({ justification: " ".repeat(40) }));
  assert.equal(blank.ok, false);
  assert.match(
    blank.diagnostics.find((item) => item.code === "V7_ARTISTRY_ESCAPE_UNSAFE")!.message,
    /justification must say what the governed catalog could not do/,
  );
});

test("a fragment is either cited or authored, never both", () => {
  const result = compilePageDocument(swizzled({ capabilityId: "harvest_proof_sheet", capabilityVersion: 1 }));
  assert.equal(result.ok, false);
  assert.match(
    result.diagnostics.find((item) => item.code === "V7_ARTISTRY_ESCAPE_UNSAFE")!.message,
    /cannot also cite a capability/,
  );
});

test("escapes are countable across both rungs — the number thirteen rounds never took", () => {
  const authored = compilePageDocument(swizzled()).page?.distinctiveness.escapeHatch;
  assert.match(escapeTelemetryRef(authored).id ?? "", /^authored:/);
  assert.equal(escapeTelemetryRef(authored).version, null);
  assert.deepEqual(escapeTelemetryRef(undefined), { id: null, version: null });
  assert.deepEqual(
    escapeTelemetryRef({ status: "approved", capabilityId: "harvest_proof_sheet", capabilityVersion: 2 }),
    { id: "harvest_proof_sheet", version: 2 },
  );
});

test("RATCHET: the raw-implementation exemption is one absolute path, not a suffix", () => {
  // The exemption for `/artistry/escapeHatch/authored` must never be reachable by shape. A node whose
  // props happen to nest artistry.escapeHatch.authored produces a path ENDING in the exempt suffix,
  // and a suffix test would have let `html` through the one guard that exists to stop exactly that.
  const document = marketingFixture("brutalist-maximalist");
  (document.nodes[1]!.props as Record<string, unknown>).artistry = {
    escapeHatch: { authored: { html: "<script>stolen()</script>", css: "" } },
  };
  const result = compilePageDocument(document);
  assert.equal(result.ok, false);
  const smuggled = result.diagnostics.find(
    (item) => item.code === "V7_DOCUMENT_UNSAFE_VALUE" && (item.path ?? "").endsWith("/html"),
  );
  assert.ok(smuggled, "a nested authored.html must still be refused as a raw implementation field");
  assert.match(smuggled.path ?? "", /^\/nodes\/1\/props\/artistry\/escapeHatch\/authored\/html$/);

  // And the real path is still exempt, so the fix did not close the rung it opened.
  assert.equal(compilePageDocument(swizzled()).ok, true);
});

test("a shipped fragment becomes a CANDIDATE, never an approval", () => {
  const page = compilePageDocument(swizzled()).page;
  assert.ok(page?.escapeFragment);
  const candidate = artistryCapabilityFromAuthoredEscape(page.escapeFragment, {
    archetypeId: "brutalist-maximalist",
    targetComponent: "FeatureGrid",
    owner: "asa-ui",
    description: "Proof sheet that keeps a measurement beside its claim.",
  });
  // Promotion stays a decision a person makes; this only makes the case from evidence.
  assert.equal(candidate.status, "experimental");
  assert.equal(candidate.source, "authored");
  assert.deepEqual(candidate.allowedTargetComponents, ["FeatureGrid"]);
  assert.deepEqual(candidate.compatibleArchetypeIds, ["brutalist-maximalist"]);
  assert.equal(candidate.fragment?.digest, page.escapeFragment.digest);
});
