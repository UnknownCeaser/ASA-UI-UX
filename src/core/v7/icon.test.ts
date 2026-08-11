/**
 * Icon — the design language's first governed glyph vocabulary. The human pass over the r13 board
 * failed pages on the visual-asset layer, and the user's review confirmed iconography simply did
 * not exist: three V6-era layout notes promise "icon spines" no V7 component could draw. These
 * tests pin the properties that make the primitive governed rather than decorative slop: reachable
 * from every register, a closed vocabulary (invalid name = schema rejection), deterministic
 * output, decorative-by-contract accessibility, and nestable through the ordinary authoring path.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { compilePageDocument } from "./compiler.js";
import { createPageVNode } from "./renderer-preact.js";
import { createPageSeedDocument } from "./seed.js";
import { resolveStyleCommitment } from "./registers.js";
import { createFallbackIntentPlan } from "./intent.js";
import { applyAuthoringOperation } from "./authoring-operations.js";
import { V7_ICON_GLYPH_NAMES } from "./icon-glyphs.js";
import type { PageNode } from "./contracts.js";

const PROMPT = "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.";

function seededDocument() {
  const profile = ARCHETYPE_PROFILES.find((entry) => entry.archetypeId === "swiss-modernist")!;
  const register = profile.registers.find((entry) => entry.id === "basel-severe")!;
  return createPageSeedDocument(
    createFallbackIntentPlan(PROMPT),
    { archetypeId: "swiss-modernist", designSystemId: "ds_icon_test", version: 1 },
    resolveStyleCommitment(register, undefined, "bias"),
  );
}

test("Icon is in the catalog with a recipe in every one of the 96 registers", () => {
  const definition = V7_COMPONENT_CATALOG.get("Icon");
  assert.ok(definition, "Icon is not in the catalog");
  assert.ok(definition.story.examples.length > 0);
  let registers = 0;
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      registers += 1;
      const recipe = register.recipes["Icon"];
      assert.ok(recipe, `${register.id} has no Icon recipe`);
      assert.ok(recipe.allowedVariants.includes(recipe.defaultVariant));
    }
  }
  assert.equal(registers, 96);
});

test("an icon nests into a Stack through the ordinary authoring path and renders deterministically", () => {
  const stack: PageNode = {
    id: "wayfinding_row",
    component: "Stack",
    componentVersion: 1,
    props: { gap: "sm", align: "start" },
    slots: {
      children: [
        { id: "wayfinding_mark", component: "Icon", componentVersion: 1, variant: "inline", props: { glyph: "map-pin" } },
        { id: "wayfinding_text", component: "Text", componentVersion: 1, props: { text: "Every incident is mapped to the service that raised it." } },
      ],
    },
  };
  const added = applyAuthoringOperation(seededDocument(), { type: "addNode", node: stack });
  assert.ok(added.ok, added.diagnostics.map((d) => d.message).join("; "));
  const render = () => renderToString(createPageVNode(
    compilePageDocument(structuredClone(added.document!), { distinctivenessGate: "report" }).page!, []));
  const html = render();
  assert.match(html, /asa-v7-icon-canvas/, "no icon canvas rendered");
  assert.match(html, /viewBox="0 0 24 24"/);
  assert.match(html, /aria-hidden="true"/, "the icon is not decorative-by-contract");
  assert.ok(html.includes('<path d="M20 10c0 4.993-5.539'), "the map-pin geometry did not reach the page");
  assert.equal(html, render(), "icon rendering is not deterministic");
});

test("a glyph outside the closed vocabulary is a schema rejection, not a blank box", () => {
  const document = seededDocument();
  document.nodes.push({
    id: "bad_icon",
    component: "Icon",
    componentVersion: 1,
    variant: "inline",
    props: { glyph: "sparkles" },
  });
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, false, "an unvendored glyph name compiled");
});

test("every vocabulary name renders non-empty geometry", () => {
  // The union and the map are generated together, but a future hand edit could orphan a name —
  // and an orphan renders an empty svg, the blank box the closed vocabulary exists to prevent.
  const document = seededDocument();
  document.nodes.push({
    id: "icon_probe",
    component: "Icon",
    componentVersion: 1,
    variant: "marker",
    props: { glyph: V7_ICON_GLYPH_NAMES[0] },
  });
  for (const glyph of V7_ICON_GLYPH_NAMES) {
    const probe = structuredClone(document);
    (probe.nodes.at(-1)!.props as { glyph: string }).glyph = glyph;
    const compiled = compilePageDocument(probe, { distinctivenessGate: "report" });
    assert.ok(compiled.ok, `${glyph} failed compile`);
    const html = renderToString(createPageVNode(compiled.page!, []));
    const svg = html.match(/<svg class="asa-v7-icon-canvas"[^>]*>([\s\S]*?)<\/svg>/);
    assert.ok(svg && svg[1]!.trim().length > 0, `${glyph} rendered an empty canvas`);
  }
});

test("Icon is never seeded by any register blueprint", () => {
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      for (const pageKind of ["marketing", "editorial"] as const) {
        assert.equal(
          (register.layout.sectionBlueprint[pageKind] ?? []).includes("Icon"),
          false,
          `${register.id}/${pageKind} seeds an Icon`,
        );
      }
    }
  }
});

test("glyphs ride Navbar links and FeatureGrid titles inline — never icon-top", () => {
  const document = seededDocument();
  const navbar = document.nodes.find((node) => node.component === "Navbar")!;
  const links = navbar.props.links as Array<{ label: string; href: string; glyph?: string }>;
  links[0]!.glyph = "activity";
  const grid = document.nodes.find((node) => node.component === "FeatureGrid");
  if (grid) {
    (grid.props.items as Array<{ glyph?: string }>)[0]!.glyph = "gauge";
  }
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.ok(compiled.ok, compiled.diagnostics.filter((d) => d.severity === "error").map((d) => d.message).join("; "));
  const html = renderToString(createPageVNode(compiled.page!, []));
  // The glyph sits INSIDE the anchor, before the label — reading order stays label-led.
  assert.match(html, /<a class="asa-v7-link asa-v7-link-nav"[^>]*><span class="asa-v7-icon is-inline" aria-hidden="true">/);
  if (grid) {
    // And inside the h3, never as a block above it.
    assert.match(html, /<h3><span class="asa-v7-icon is-inline" aria-hidden="true">/);
  }
});

test("an unvendored glyph on a Navbar link is a compile rejection", () => {
  const document = seededDocument();
  const navbar = document.nodes.find((node) => node.component === "Navbar")!;
  (navbar.props.links as Array<{ glyph?: string }>)[0]!.glyph = "rocket";
  assert.equal(compilePageDocument(document, { distinctivenessGate: "report" }).ok, false);
});
