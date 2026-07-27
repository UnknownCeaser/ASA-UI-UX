/**
 * The escape-hatch render path: the one route by which expression that ASA did not hand-author can
 * reach a governed page. Every test here is a boundary test — the value of the path is entirely in
 * what it refuses.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ArtistryCapabilityCatalog,
  artistryCapabilityFromApprovedHarvest,
  artistryFragmentDigest,
  resolveEscapeFragment,
  sanitizeArtistryFragment,
} from "./artistry.js";
import { compilePageDocument } from "./compiler.js";
import { allowedTargetComponentsFor, artistryCapabilityCatalogFrom, buildArtistryCapabilities } from "./capability-registry.js";
import { renderCompiledPage, scopeFragmentCss } from "./renderer-preact.js";
import { previewDesignSystem } from "./preview-design-system.js";
import { marketingFixture } from "./fixtures.js";
import type { ArtistryCapabilityDefinition, PageDocument } from "./contracts.js";
import type { HarvestedTemplate } from "../harvest/types.js";

const SAFE_HTML = `<section class="atrium"><h2>Staged volume</h2><p>Edition 01</p></section>`;
const SAFE_CSS = `.atrium{background:var(--asa-color-surface);color:var(--asa-color-fg)}`;

function capability(overrides: Partial<ArtistryCapabilityDefinition> = {}): ArtistryCapabilityDefinition {
  return {
    id: "harvest_test",
    version: 1,
    status: "approved",
    source: "harvest",
    compatibleArchetypeIds: ["swiss-modernist"],
    allowedTargetComponents: ["Hero"],
    owner: "asa-art-direction",
    description: "Test capability",
    fragment: { html: SAFE_HTML, css: SAFE_CSS, digest: artistryFragmentDigest(SAFE_HTML, SAFE_CSS) },
    ...overrides,
  };
}

// --- sanitization ------------------------------------------------------------------------------

test("sanitizer admits layout-only governed markup", () => {
  assert.equal(sanitizeArtistryFragment(SAFE_HTML, SAFE_CSS).ok, true);
});

test("sanitizer rejects known script-injection vectors", () => {
  const vectors: readonly [string, string][] = [
    [`<script>alert(1)</script>`, "inline script"],
    [`<div onclick="steal()">x</div>`, "event handler"],
    [`<img src=x onerror=alert(1)>`, "img with error handler"],
    [`<svg><animate onbegin=alert(1)/></svg>`, "svg animate"],
    [`<a href="javascript:alert(1)">x</a>`, "javascript scheme"],
    [`<iframe src="https://evil.test"></iframe>`, "iframe"],
    [`<object data="x"></object>`, "object"],
    [`<form action="https://evil.test"><input name="p"></form>`, "credential form"],
    [`<div>&#106;avascript</div>`, "numeric entity"],
    [`<!-- <script> --><div>x</div>`, "comment-smuggled markup"],
    [`<style>@import url(https://evil.test)</style>`, "style element"],
    [`<link rel="stylesheet" href="https://evil.test">`, "external stylesheet"],
  ];
  for (const [html, label] of vectors) {
    const result = sanitizeArtistryFragment(html, "");
    assert.equal(result.ok, false, `sanitizer admitted ${label}: ${html}`);
    assert.ok(result.findings.length > 0, `no finding recorded for ${label}`);
  }
});

test("sanitizer rejects css-side vectors including network egress", () => {
  for (const css of [
    `.a{background:url(https://evil.test/pixel.png)}`,
    `@import url("https://evil.test/x.css");`,
    `.a{width:expression(alert(1))}`,
    `.a{behavior:url(#default#time2)}`,
    `.a{background:url('javascript:alert(1)')}`,
  ]) {
    assert.equal(sanitizeArtistryFragment(SAFE_HTML, css).ok, false, `sanitizer admitted css: ${css}`);
  }
  // Inline data-image backgrounds remain available; they need no network and match the CSP profile.
  assert.equal(
    sanitizeArtistryFragment(SAFE_HTML, `.a{background:url(data:image/webp;base64,AAAA)}`).ok,
    true,
  );
});

test("sanitizer rejects empty markup", () => {
  assert.equal(sanitizeArtistryFragment("   ", SAFE_CSS).ok, false);
});

// --- promotion bridge --------------------------------------------------------------------------

function harvest(html: string, css: string): HarvestedTemplate {
  return {
    id: "tpl_1",
    sourceDesignId: "design_1",
    archetypeId: "swiss-modernist",
    fingerprint: "fp-1",
    css,
    sections: [{ index: 0, tag: "section", role: "hero", html, components: [] }],
    roleOrder: ["hero"],
    promotion: {
      version: 1,
      state: "approved",
      score: 92,
      evaluatedAt: "2026-07-24T00:00:00.000Z",
      findings: [],
      evidence: {
        license: "asa-generated",
        sourceAccepted: true,
        independentSourceDesignIds: ["a", "b"],
        accessibility: "pass",
        responsive: "pass",
        visualGatePassed: true,
        visualDistinctivenessScore: 88,
        reviewerApproval: { reviewer: "reviewer-a", approvedAt: "2026-07-24T00:00:00.000Z" },
      },
    },
  };
}

test("an approved harvest becomes a capability carrying a digest-pinned fragment", () => {
  const definition = artistryCapabilityFromApprovedHarvest(harvest(SAFE_HTML, SAFE_CSS), ["Hero"], "asa-art-direction");
  assert.ok(definition.fragment);
  assert.equal(definition.fragment?.digest, artistryFragmentDigest(SAFE_HTML, SAFE_CSS));
});

test("an approved harvest carrying unsafe markup yields a capability with NO fragment", () => {
  // Promotion evidence alone must never be sufficient to render markup: the capability still exists
  // (its provenance is real) but it is structurally unable to place anything on a page.
  const definition = artistryCapabilityFromApprovedHarvest(
    harvest(`<div onclick="x()">bad</div>`, SAFE_CSS),
    ["Hero"],
    "asa-art-direction",
  );
  assert.equal(definition.fragment, undefined);
});

// --- compile-time resolution -------------------------------------------------------------------

function documentWithHatch(overrides: Partial<PageDocument["artistry"]["escapeHatch"]> = {}): PageDocument {
  const document = structuredClone(marketingFixture()) as PageDocument;
  const target = document.nodes.find((node) => node.component === "Hero");
  const fallback = document.nodes.find((node) => node.component !== "Hero");
  assert.ok(target && fallback);
  document.artistry.escapeHatch = {
    capabilityId: "harvest_test",
    capabilityVersion: 1,
    targetNodeId: target.id,
    fallbackNodeId: fallback.id,
    justification: "A promoted harvested composition carries this family's staged-volume signature.",
    ...overrides,
  };
  return document;
}

function compileWith(document: PageDocument, definitions: readonly ArtistryCapabilityDefinition[]) {
  return compilePageDocument(document, {
    artistryCapabilities: new ArtistryCapabilityCatalog([...definitions]),
    distinctivenessGate: "report",
  });
}

test("an approved capability resolves onto the compiled page", () => {
  const result = compileWith(documentWithHatch(), [capability()]);
  assert.equal(result.ok, true, result.diagnostics.map((item) => item.message).join("; "));
  assert.equal(result.page?.escapeFragment?.capabilityId, "harvest_test");
  assert.equal(result.page?.escapeFragment?.html, SAFE_HTML);
});

// Governance refusal is a HARD compile error, deliberately not downgraded by distinctivenessGate:
// a document may not reference a capability the engine will not honour. This is stronger than
// silently degrading, and it is what stops an unapproved reference from ever shipping.
for (const [label, overrides] of [
  ["an unapproved status", { status: "experimental" as const }],
  ["a different archetype", { compatibleArchetypeIds: ["steampunk"] }],
  ["a target component it does not allow", { allowedTargetComponents: ["Footer"] }],
] as const) {
  test(`governance refusal: ${label} fails compilation outright`, () => {
    const result = compileWith(documentWithHatch(), [capability(overrides)]);
    assert.equal(result.ok, false);
    assert.ok(
      result.diagnostics.some((item) => item.code === "V7_ARTISTRY_ESCAPE_UNAPPROVED" && item.severity === "error"),
      "expected an escape-unapproved error",
    );
  });
}

// Integrity refusal is a CATALOG fault, not an authoring fault: the document is still valid, so it
// compiles, the governed node renders, and the refusal is reported rather than swallowed.
for (const [label, fragment] of [
  ["a tampered digest", { html: SAFE_HTML, css: SAFE_CSS, digest: "fnv1a64:0000000000000000" }],
  ["a fragment that turned unsafe after registration", {
    html: `<div onclick="x()">bad</div>`,
    css: SAFE_CSS,
    digest: artistryFragmentDigest(`<div onclick="x()">bad</div>`, SAFE_CSS),
  }],
] as const) {
  test(`integrity refusal: ${label} compiles without the fragment and warns`, () => {
    const result = compileWith(documentWithHatch(), [capability({ fragment })]);
    assert.equal(result.ok, true, result.diagnostics.map((item) => item.message).join("; "));
    assert.equal(result.page?.escapeFragment, undefined);
    assert.ok(
      result.diagnostics.some((item) =>
        item.code === "V7_ARTISTRY_ESCAPE_FRAGMENT_REFUSED" && item.severity === "warning"),
      "an integrity refusal must never be silent",
    );
  });
}

test("an empty catalog refuses the reference outright (production is fail-closed by default)", () => {
  const result = compilePageDocument(documentWithHatch(), { distinctivenessGate: "report" });
  assert.equal(result.ok, false);
});

// --- render ------------------------------------------------------------------------------------

test("an approved fragment renders at its target with provenance, and its css is scoped", () => {
  const result = compileWith(documentWithHatch(), [capability()]);
  assert.ok(result.page);
  const rendered = renderCompiledPage(result.page, previewDesignSystem("swiss-modernist"));
  assert.match(rendered.body, /asa-v7-escape-fragment/);
  assert.match(rendered.body, /Staged volume/);
  assert.match(rendered.body, /data-asa-capability="harvest_test@1"/);
  assert.match(rendered.css, /\[data-asa-capability-scope="harvest_test_1"\] \.atrium\{/);
  assert.doesNotMatch(rendered.html, /<script|javascript:/i);
});

test("a document with no escape hatch renders entirely from governed components", () => {
  const result = compilePageDocument(structuredClone(marketingFixture()), { distinctivenessGate: "report" });
  assert.ok(result.page);
  const rendered = renderCompiledPage(result.page, previewDesignSystem("swiss-modernist"));
  assert.doesNotMatch(rendered.body, /asa-v7-escape-fragment/);
  assert.match(rendered.body, /asa-v7-hero/);
});

test("an integrity-refused fragment still yields a complete governed page", () => {
  const result = compileWith(documentWithHatch(), [capability({
    fragment: { html: SAFE_HTML, css: SAFE_CSS, digest: "fnv1a64:0000000000000000" },
  })]);
  assert.ok(result.page);
  const rendered = renderCompiledPage(result.page, previewDesignSystem("swiss-modernist"));
  assert.doesNotMatch(rendered.body, /asa-v7-escape-fragment/);
  assert.match(rendered.body, /asa-v7-hero/, "the governed target must render in the fragment's place");
});

test("the required fallback node is always present regardless of fragment outcome", () => {
  const document = documentWithHatch();
  const fallbackId = document.artistry.escapeHatch!.fallbackNodeId;
  const resolved = compileWith(document, [capability()]);
  assert.ok(resolved.page);
  assert.ok(
    resolved.page.nodes.some((node) => node.id === fallbackId),
    "the governed fallback must survive alongside a resolved fragment",
  );
  assert.equal(resolved.page.escapeFragment?.fallbackNodeId, fallbackId);
});

// --- css scoping -------------------------------------------------------------------------------

test("css scoping confines every selector, including inside at-rules", () => {
  const scoped = scopeFragmentCss(
    `.a{color:red}.b,.c{color:blue}@media(max-width:700px){.a{color:green}}`,
    "scope1",
  );
  assert.match(scoped, /\[data-asa-capability-scope="scope1"\] \.a\{color:red\}/);
  assert.match(scoped, /\[data-asa-capability-scope="scope1"\] \.b,\[data-asa-capability-scope="scope1"\] \.c\{/);
  assert.match(scoped, /@media\(max-width:700px\)\{\[data-asa-capability-scope="scope1"\] \.a\{color:green\}\}/);
});

test("css scoping cannot be escaped by a bare element or universal selector", () => {
  const scoped = scopeFragmentCss(`*{margin:0}body{background:red}`, "scope1");
  assert.match(scoped, /\[data-asa-capability-scope="scope1"\] \*\{/);
  assert.match(scoped, /\[data-asa-capability-scope="scope1"\] body\{/);
});

// --- capability registry (harvest → catalog) ----------------------------------------------------

test("registry converts approved harvests and skips unapproved ones", () => {
  const approved = harvest(SAFE_HTML, SAFE_CSS);
  const candidate = { ...harvest(SAFE_HTML, SAFE_CSS), id: "tpl_2", fingerprint: "fp-2" };
  candidate.promotion = { ...candidate.promotion!, state: "candidate" };
  const result = buildArtistryCapabilities([approved, candidate], "asa-art-direction");
  assert.equal(result.definitions.length, 1);
  assert.equal(result.definitions[0]?.sourceCandidateId, "tpl_1");
});

test("registry confines a capability to components matching the harvested role", () => {
  const hero = harvest(SAFE_HTML, SAFE_CSS);
  assert.deepEqual(allowedTargetComponentsFor(hero), ["Hero", "EditorialMasthead"]);
  const footer = { ...harvest(SAFE_HTML, SAFE_CSS), roleOrder: ["footer" as const] };
  assert.deepEqual(allowedTargetComponentsFor(footer), ["Footer"]);
  // A hero composition can never be substituted for a footer.
  assert.equal(allowedTargetComponentsFor(hero).includes("Footer"), false);
});

test("registry reports rather than swallows an approved harvest it cannot use", () => {
  const unusable = { ...harvest(SAFE_HTML, SAFE_CSS), roleOrder: ["form" as const] };
  const result = buildArtistryCapabilities([unusable], "asa-art-direction");
  assert.equal(result.definitions.length, 0);
  assert.equal(result.skipped.length, 1);
  assert.match(result.skipped[0]?.reason ?? "", /no governed component/);
});

test("registry skips an approved harvest whose markup fails sanitization, with a reason", () => {
  const unsafe = harvest(`<div onclick="x()">bad</div>`, SAFE_CSS);
  const result = buildArtistryCapabilities([unsafe], "asa-art-direction");
  assert.equal(result.definitions.length, 0);
  assert.match(result.skipped[0]?.reason ?? "", /sanitization/);
});

test("registry collapses harvests that dedupe to one capability id", () => {
  // Two templates sharing a layout fingerprint map to one capability; the catalog rejects duplicates,
  // so the builder must collapse them rather than throwing.
  const a = harvest(SAFE_HTML, SAFE_CSS);
  const b = { ...harvest(SAFE_HTML, SAFE_CSS), id: "tpl_dup" };
  assert.doesNotThrow(() => artistryCapabilityCatalogFrom([a, b]));
  assert.equal(artistryCapabilityCatalogFrom([a, b]).list().length, 1);
});

test("a catalog built from an approved harvest renders end to end", () => {
  const catalog = artistryCapabilityCatalogFrom([harvest(SAFE_HTML, SAFE_CSS)]);
  const definition = catalog.list()[0];
  assert.ok(definition);
  const document = documentWithHatch({ capabilityId: definition.id, capabilityVersion: definition.version });
  const result = compilePageDocument(document, { artistryCapabilities: catalog, distinctivenessGate: "report" });
  assert.equal(result.ok, true, result.diagnostics.map((item) => item.message).join("; "));
  const rendered = renderCompiledPage(result.page!, previewDesignSystem("swiss-modernist"));
  assert.match(rendered.body, /Staged volume/);
  assert.doesNotMatch(rendered.html, /<script|javascript:/i);
});
