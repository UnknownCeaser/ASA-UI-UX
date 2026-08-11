/**
 * Plate end to end — Rung 3 reaching an author.
 *
 * The two that matter most: `reachable in every archetype` (a capability the catalog grants is not
 * gated on 96 registers opting in, which would hand the register the decision this returns), and
 * `recolours per register with no rule written for it` (a new component inherits no per-register
 * CSS, which is exactly how a literal-painted primitive would have rendered identically across all
 * 96 registers and reintroduced the sameness it exists to cure).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PageDocument, PageNode } from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { marketingFixture } from "./fixtures.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";

const PLATE: PageNode = {
  id: "plate_main",
  component: "Plate",
  componentVersion: 1,
  props: {
    alt: "Three poured bars cooling on an iron field.",
    seed: 7,
    shapes: [
      { kind: "rect", x: -0.6, y: -0.2, width: 1.2, height: 0.4, paint: { fill: "accent", stroke: "fg", strokeWidth: 0.02 } },
      { kind: "circle", cx: 0.4, cy: -0.4, r: 0.18, jitter: 0.05, paint: { fill: "muted" } },
    ],
  },
};

function withPlate(archetypeId = "brutalist-maximalist", plate: PageNode = PLATE): PageDocument {
  const document = marketingFixture(archetypeId);
  document.nodes.splice(2, 0, structuredClone(plate));
  return document;
}

function renderedBody(archetypeId: string): string {
  const compiled = compilePageDocument(withPlate(archetypeId), { distinctivenessGate: "report" });
  assert.ok(compiled.ok, compiled.diagnostics.map((item) => item.message).join("; "));
  const archetype = getArchetype(archetypeId);
  assert.ok(archetype);
  const ds = resolveDesignSystem(archetype, { id: `ds_plate_${archetypeId}`, prompt: "plate fixture" });
  return renderCompiledPage(compiled.page!, ds, []).body;
}

test("an authored drawing compiles and renders inside the governed wrapper", () => {
  const body = renderedBody("brutalist-maximalist");
  assert.match(body, /class="asa-v7-component asa-v7-plate is-inset"/);
  assert.match(body, /<svg class="asa-v7-plate-canvas"[^>]*viewBox="-1 -1 2 2"/);
  assert.match(body, /aria-label="Three poured bars cooling on an iron field\."/);
  assert.match(body, /<rect x="-0\.6"/);
});

test("reachable in every archetype — the catalog grants the recipe, not the register", () => {
  for (const archetypeId of ["brutalist-maximalist", "art-deco-luxe", "swiss-modernist", "terminal-interactive"]) {
    const compiled = compilePageDocument(withPlate(archetypeId), { distinctivenessGate: "report" });
    assert.ok(compiled.ok, `${archetypeId}: ${compiled.diagnostics.map((item) => item.message).join("; ")}`);
    assert.equal(compiled.page?.nodes[2]?.component, "Plate");
    assert.equal(compiled.page?.nodes[2]?.variant, "inset");
    assert.equal(compiled.page?.nodes[2]?.origin.variant, "inherited");
  }
});

test("it recolours per register with no per-register rule written for it", () => {
  const body = renderedBody("art-deco-luxe");
  assert.match(body, /fill="var\(--asa-color-accent\)"/);
  assert.match(body, /stroke="var\(--asa-color-fg\)"/);
  // The drawing itself never names a colour, so the register's own tokens are what paint it.
  const svg = body.match(/<svg class="asa-v7-plate-canvas"[\s\S]*?<\/svg>/)?.[0] ?? "";
  assert.ok(svg.length > 0);
  assert.doesNotMatch(svg, /#[0-9a-fA-F]{3,8}/);
  assert.doesNotMatch(svg, /rgb\(|hsl\(|oklch\(/);
});

test("a drawing that cannot be drawn is refused at compile with an actionable message", () => {
  const broken = structuredClone(PLATE);
  (broken.props.shapes as { x: number }[])[0]!.x = -40;
  const compiled = compilePageDocument(withPlate("brutalist-maximalist", broken), { distinctivenessGate: "report" });
  assert.equal(compiled.ok, false);
  const finding = compiled.diagnostics.find((item) => item.code === "V7_DRAWING_INVALID");
  assert.ok(finding, "the drawing audit is expected to run at compile");
  assert.match(finding.message, /leaves the drawable field/);
  assert.match(finding.message, /plate_main/);
});

test("a plate without alt is refused — a drawing is content and owes an account of itself", () => {
  const mute = structuredClone(PLATE);
  mute.props.alt = "   ";
  const compiled = compilePageDocument(withPlate("brutalist-maximalist", mute), { distinctivenessGate: "report" });
  assert.equal(compiled.ok, false);
  assert.ok(compiled.diagnostics.some((item) => item.code === "V7_DRAWING_INVALID" && /alt/.test(item.message)));
});

test("the same document renders the same bytes — the capture comparison holds", () => {
  assert.equal(renderedBody("brutalist-maximalist"), renderedBody("brutalist-maximalist"));
});
