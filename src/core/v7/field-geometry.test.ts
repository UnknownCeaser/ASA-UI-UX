/**
 * The Field node is the agent's only way to express asymmetric composition, and geometry is exactly
 * where clipping and overlap come from. Every refusal below is arithmetic over declared values, so an
 * unbuildable composition costs a compile rather than a render.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { auditGovernedCss } from "./governed-css-audit.js";
import { marketingFixture } from "./fixtures.js";
import { authorPageDocument } from "./authoring-session.js";
import { createFallbackIntentPlan } from "./intent.js";
import { V7_DISPLAY_FIT, V7_DISPLAY_FIT_VIEWPORTS } from "./display-fit.js";
import { V7_VISUAL_VIEWPORTS } from "./visual-evidence.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import type { PageDocument, PageNode } from "./contracts.js";

/** A register whose topology can host a proportional field, and one that cannot. Its own axis
 *  defaults travel with it — a register swap that keeps the previous register's axes is invalid. */
function registerWithTopology(topology: string): {
  archetypeId: string; registerId: string; axes: Record<string, string>;
} {
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      if (register.layout.paneTopology === topology) {
        return {
          archetypeId: profile.archetypeId,
          registerId: register.id,
          axes: { ...register.defaults } as Record<string, string>,
        };
      }
    }
  }
  throw new Error(`No register declares paneTopology ${topology}.`);
}

const SPLIT = registerWithTopology("split");
const SINGLE = registerWithTopology("single-column");

function field(spans: number[], children: PageNode[], variant = "flush"): PageNode {
  return {
    id: "field_main",
    component: "Field",
    componentVersion: 1,
    variant,
    props: { spans, gap: "md", align: "stretch" },
    slots: { children },
  };
}

function text(id: string, body = "A governed paragraph of product copy."): PageNode {
  return { id, component: "Text", componentVersion: 1, props: { text: body } };
}

/** Builds on the real marketing fixture so the document is schema-valid by construction; only the
 *  identity, register, and the node under test differ. */
function documentWith(node: PageNode, where = SPLIT): PageDocument {
  const base = marketingFixture(where.archetypeId);
  return {
    ...base,
    identity: { ...base.identity, archetypeId: where.archetypeId },
    style: { ...base.style, registerId: where.registerId, axes: { ...base.style.axes, ...where.axes } },
    nodes: [...base.nodes, node],
  };
}

function compile(node: PageNode, where = SPLIT, columns = 12) {
  return compilePageDocument(documentWith(node, where), { distinctivenessGate: "report", columns });
}

function codes(result: ReturnType<typeof compilePageDocument>): string[] {
  return result.diagnostics.map((item) => item.code);
}

test("Field is in the governed catalog with a closed span vocabulary", () => {
  const definition = V7_COMPONENT_CATALOG.get("Field");
  assert.ok(definition, "Field must be a catalog component, not an ad-hoc node");
  assert.deepEqual(definition.variants.map((variant) => variant.id), ["flush", "ruled", "stepped"]);
});

test("a valid proportional field compiles", () => {
  const result = compile(field([7, 5], [text("a"), text("b")]));
  assert.equal(codes(result).filter((code) => code.startsWith("V7_FIELD")).length, 0);
  assert.equal(result.ok, true, result.diagnostics.map((d) => d.message).join("; "));
});

test("spans must map one-to-one onto children", () => {
  const result = compile(field([7, 5], [text("a"), text("b"), text("c")]));
  assert.ok(codes(result).includes("V7_FIELD_SPANS_INVALID"));
  assert.equal(result.ok, false);
});

test("spans may not overflow the identity's column field", () => {
  const result = compile(field([9, 7], [text("a"), text("b")]));
  assert.ok(codes(result).includes("V7_FIELD_SPANS_INVALID"));
});

test("a narrower column field makes a previously valid composition invalid", () => {
  // The same intent is legal at 12 columns and illegal at 8 — the denominator is the identity's,
  // not the document's, which is the whole point of validating against resolved layout.
  assert.equal(compile(field([7, 5], [text("a"), text("b")]), SPLIT, 12).ok, true);
  assert.ok(codes(compile(field([7, 5], [text("a"), text("b")]), SPLIT, 8)).includes("V7_FIELD_SPANS_INVALID"));
});

test("a text-bearing area below the legible minimum is refused", () => {
  // 2 of 12 columns will fracture display copy mid-word — the defect the capture gate reports as
  // `h1 word "observability" fragments across lines`.
  const result = compile(field([10, 2], [text("a"), text("b")]));
  assert.ok(codes(result).includes("V7_FIELD_SPAN_ILLEGIBLE"));
});

test("a narrow area is allowed when it carries no text", () => {
  const rule: PageNode = { id: "rule", component: "Image", componentVersion: 1, variant: "inline", props: {} };
  const result = compile(field([10, 2], [text("a"), rule]));
  assert.equal(codes(result).filter((code) => code === "V7_FIELD_SPAN_ILLEGIBLE").length, 0);
});

test("a single-column register cannot host a proportional field", () => {
  const result = compile(field([7, 5], [text("a"), text("b")]), SINGLE);
  assert.ok(codes(result).includes("V7_FIELD_TOPOLOGY_INCOMPATIBLE"));
  assert.equal(result.ok, false);
});

test("the field renders as explicit tracks and its css survives the governed audit", () => {
  const compiled = compile(field([7, 5], [text("a"), text("b")], "ruled"));
  assert.ok(compiled.page);
  const archetype = getArchetype(SPLIT.archetypeId)!;
  const ds = resolveDesignSystem(archetype, { id: "ds_field_test", prompt: "a proportional field" });
  const rendered = renderCompiledPage(compiled.page!, ds, []);
  assert.match(rendered.body, /--asa-v7-field-tracks:7fr 5fr/);
  // The container must never paint its own fill: a filled track container with a positive gap is the
  // ink-gap anti-pattern, and a seam is exactly where it would be easy to reintroduce.
  assert.equal(auditGovernedCss(rendered.html).findings.length, 0);
  assert.match(rendered.html, /\.asa-v7-field\{[^}]*background:transparent/);
});

test("the engine owns the responsive collapse, not the agent", () => {
  const compiled = compile(field([7, 5], [text("a"), text("b")]));
  const archetype = getArchetype(SPLIT.archetypeId)!;
  const ds = resolveDesignSystem(archetype, { id: "ds_field_test", prompt: "a proportional field" });
  const rendered = renderCompiledPage(compiled.page!, ds, []);
  // Fields collapse below 980px, not 760px: the governed medium viewport is 768px, and a field that
  // survives into it puts a clamped display heading in a track too narrow to hold a word.
  // Asserts the rule lives inside the 980px block without pinning its position within it — other
  // spine rules (placement offsets) share that block and may precede it.
  const collapseBlock = /@media\(max-width:980px\)\{([^@]*)\}/.exec(rendered.html)?.[1] ?? "";
  assert.match(collapseBlock, /\.asa-v7-field\{grid-template-columns:1fr\}/);
  // Nothing the agent authored may express a breakpoint.
  assert.doesNotMatch(JSON.stringify(compiled.page), /@media|max-width/);
});

test("a display-bearing area needs far more of the field than body copy", () => {
  // Measured, not assumed: a 4-of-12 Hero fractured "Understand" at the WIDE viewport, which the
  // body-copy threshold (3 of 12) happily admitted. Display type clamps against the viewport, so it
  // needs its own floor.
  const hero: PageNode = {
    id: "hero_in_field", component: "Hero", componentVersion: 1, variant: "poster",
    props: { headline: "Understand distributed systems", subhead: "For engineering teams" },
  };
  const narrowHero = compile(field([6, 6], [text("scene"), hero]));
  assert.ok(codes(narrowHero).includes("V7_FIELD_SPAN_ILLEGIBLE"), "a minority share must be refused for display type");
  const legibleHero = compile(field([5, 7], [text("scene"), hero]));
  assert.equal(codes(legibleHero).filter((code) => code === "V7_FIELD_SPAN_ILLEGIBLE").length, 0);
  // Body copy is still fine at a span display type could not use.
  assert.equal(compile(field([8, 4], [text("a"), text("b")])).ok, true);
});

/**
 * Container-fit display feasibility — the compile-time half of the round-7 fix.
 *
 * The renderer caps display type against the container it lands in, which keeps ink on the page but
 * degrades silently: the motivating page's 49-character statement renders at ~36px on a phone, below
 * the 48px its own clamp defines as display scale, and its author never hears that the composition
 * was the problem. These tests pin the warning that closes that loop: same arithmetic as the CSS,
 * severity warning so the safety net still renders, and advice precise enough to act on.
 */

function displayHeading(id: string, body: string): PageNode {
  return { id, component: "Heading", componentVersion: 1, variant: "display", props: { text: body, level: 2, align: "start" } };
}

/** The statement that motivated the fix — 49 characters, infeasible on a phone at any column width. */
const ATRIUM_STATEMENT = "Two nights in a yard that stopped building ships.";

test("display text too long for a phone warns instead of silently shrinking", () => {
  const result = compile(field([7, 5], [displayHeading("head", ATRIUM_STATEMENT), text("aside")]));
  // A warning, not an error: the container-fit cap does render the page, so refusing to compile would
  // punish a survivable composition. The point is that the author is told.
  assert.equal(result.ok, true, result.diagnostics.map((d) => d.message).join("; "));
  const finding = result.diagnostics.find((d) => d.code === "V7_DISPLAY_TEXT_INFEASIBLE");
  assert.ok(finding, "no display-fit warning was emitted");
  assert.equal(finding.severity, "warning");
  assert.equal(finding.nodeId, "head");
  // Long text dies at the narrow viewport, where the field stacks — so widening the column is not
  // offered; it could not help.
  assert.match(finding.message, /narrow/);
  assert.match(finding.message, /≤29 characters/);
  assert.doesNotMatch(finding.message, /spans/);
});

test("following the warning's own number resolves it", () => {
  // The advice must be sufficient, not merely directionally right: the stated maximum recompiles
  // clean in the identical column.
  const atLimit = compile(field([7, 5], [displayHeading("head", "A yard that stopped building."), text("aside")]));
  assert.equal(atLimit.diagnostics.filter((d) => d.code === "V7_DISPLAY_TEXT_INFEASIBLE").length, 0);
});

test("short display text in a too-skinny column names the spans that would fix it", () => {
  // 28 characters clears the phone but not a quarter-width column at the wide viewport — the only
  // shape where widening is honest advice, so it must be offered.
  const result = compile(field([3, 9], [displayHeading("head", "A season of coastal readings"), text("aside")]));
  const finding = result.diagnostics.find((d) => d.code === "V7_DISPLAY_TEXT_INFEASIBLE");
  assert.ok(finding, "a quarter-width display column at the wide viewport must warn");
  assert.match(finding.message, /wide/);
  assert.match(finding.message, /≥4 of 12 spans/);
  const widened = compile(field([4, 8], [displayHeading("head", "A season of coastal readings"), text("aside")]));
  assert.equal(widened.diagnostics.filter((d) => d.code === "V7_DISPLAY_TEXT_INFEASIBLE").length, 0);
});

test("display text that fits draws no warning", () => {
  const result = compile(field([7, 5], [displayHeading("head", "Built in the yard"), text("aside")]));
  assert.equal(result.diagnostics.filter((d) => d.code === "V7_DISPLAY_TEXT_INFEASIBLE").length, 0);
});

test("the stylesheet and the diagnostic share one set of constants", () => {
  // The first attempt at the rendering fix was a correct rule that silently lost the cascade; the
  // equivalent failure here is the CSS and the compiler drifting apart until the warning describes a
  // cap the stylesheet no longer applies. The constants interpolate from one module, and this pins it.
  const compiled = compile(field([7, 5], [text("a"), text("b")]));
  const archetype = getArchetype(SPLIT.archetypeId)!;
  const ds = resolveDesignSystem(archetype, { id: "ds_display_fit", prompt: "constants drift check" });
  const rendered = renderCompiledPage(compiled.page!, ds, []).html;
  assert.ok(rendered.includes(`--asa-v7-lower-advance:${V7_DISPLAY_FIT.lowerAdvance}`));
  assert.ok(rendered.includes(`--asa-v7-digit-advance:${V7_DISPLAY_FIT.digitAdvance}`));
  assert.ok(rendered.includes(`--asa-v7-line-budget:${V7_DISPLAY_FIT.lineBudget}`));
  assert.ok(rendered.includes(`--asa-v7-measure:${V7_DISPLAY_FIT.measureVw}vw`));
  assert.ok(rendered.includes(`min(clamp(${V7_DISPLAY_FIT.floorPx / 16}rem`), "the cap's floor is not the interpolated constant");
  assert.ok(rendered.includes(`@media(max-width:${V7_DISPLAY_FIT.stackBelowPx}px)`), "the stacking threshold drifted from the constant");
  // And the viewports the fit is judged at are the capture viewports, not a private copy that rots.
  assert.deepEqual(
    V7_DISPLAY_FIT_VIEWPORTS.map((viewport) => ({ id: viewport.id, width: viewport.width })),
    V7_VISUAL_VIEWPORTS.map((viewport) => ({ id: viewport.id, width: viewport.width })),
  );
});

test("the authoring session tells the agent, not just the transcript", async () => {
  // The warning exists for exactly one reader. applyAuthoringOperation has always carried warnings in
  // its diagnostics; toolResult dropped them from the text, which is the only part the model sees.
  await authorPageDocument({
    prompt: "Create a marketing site for Trace North, an observability platform for distributed systems.",
    intent: createFallbackIntentPlan("Create a marketing site for Trace North, an observability platform for distributed systems."),
    identity: { archetypeId: SPLIT.archetypeId, designSystemId: "ds_display_fit_session", version: 1 },
    styleIntent: { archetypeId: SPLIT.archetypeId, registerId: SPLIT.registerId },
    styleSelectionMode: "lock",
    styleSelectionSource: "bias",
  }, {
    runAgent: async (context) => {
      const tool = (name: string) => context.tools.find((item) => item.name === name) as unknown as {
        execute: (id: string, args: unknown) => Promise<{ content: { text: string }[] }>;
      };
      await tool("commitStyleChoice").execute("c", { registerId: SPLIT.registerId, axes: {}, rationale: "display-fit warning check" });
      const added = await tool("addNode").execute("a", {
        node: field([7, 5], [displayHeading("head", ATRIUM_STATEMENT), text("aside")]),
      });
      assert.match(added.content[0]!.text, /accepted, with warnings/, added.content[0]!.text);
      assert.match(added.content[0]!.text, /V7_DISPLAY_TEXT_INFEASIBLE/);
      assert.match(added.content[0]!.text, /≤29 characters/);
      return { summary: "display-fit warning check", toolCalls: [] };
    },
  });
});
