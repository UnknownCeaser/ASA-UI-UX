/**
 * Placement is the third and last piece of the spine vocabulary: `moveNode` gives order, `Field`
 * gives proportion, this gives position in the page's own rhythm. It exists because both round-2
 * reviewers pinned the remaining genericity on the shared section skeleton, and what they named as
 * distinctive was spine-level — a scene placed before the hero, "staggered, offset panels", a centred
 * composition. It is also the typed form of the two largest clusters in the register-CSS audit,
 * `grid-column` (441 declarations) and `grid-row` (192).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compilePageDocument, DISPLAY_BEARING_PLACEMENT_COMPONENTS } from "./compiler.js";
import { authorPageDocument } from "./authoring-session.js";
import { createFallbackIntentPlan } from "./intent.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { marketingFixture } from "./fixtures.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { V7_INSET_MEASURE_CH, V7_PLACEMENTS, type PageDocument, type PageNode, type V7Placement } from "./contracts.js";

function registerWithTopology(topology: string) {
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      if (register.layout.paneTopology === topology) {
        return { archetypeId: profile.archetypeId, registerId: register.id, axes: { ...register.defaults } as Record<string, string> };
      }
    }
  }
  throw new Error(`No register declares paneTopology ${topology}.`);
}
const SPLIT = registerWithTopology("split");
const SINGLE = registerWithTopology("single-column");

/** Applies a placement to one existing top-level node, so nothing else about the page changes. */
function documentWithPlacement(placement: unknown, where = SPLIT, onSlotChild = false, target = "FeatureGrid"): PageDocument {
  const base = marketingFixture(where.archetypeId);
  const nodes = base.nodes.map((node) => {
    if (onSlotChild) {
      const slots = node.slots;
      if (!slots) return node;
      const entries = Object.entries(slots).map(([name, children]) => [
        name, children.map((child, index) => index === 0 ? { ...child, placement } : child),
      ]);
      return { ...node, slots: Object.fromEntries(entries) } as PageNode;
    }
    return node.component === target ? { ...node, placement } as PageNode : node;
  });
  return {
    ...base,
    identity: { ...base.identity, archetypeId: where.archetypeId },
    style: { ...base.style, registerId: where.registerId, axes: { ...base.style.axes, ...where.axes } },
    nodes,
  };
}

const compile = (placement: unknown, where = SPLIT, onSlotChild = false, target = "FeatureGrid") =>
  compilePageDocument(documentWithPlacement(placement, where, onSlotChild, target), { distinctivenessGate: "report", columns: 12 });
const codes = (r: ReturnType<typeof compilePageDocument>) => r.diagnostics.map((d) => d.code);

test("every governed placement compiles on a top-level section", () => {
  for (const placement of V7_PLACEMENTS) {
    const result = compile(placement);
    assert.equal(codes(result).filter((c) => c.startsWith("V7_PLACEMENT")).length, 0, `${placement} was refused`);
    assert.equal(result.ok, true, `${placement}: ${result.diagnostics.map((d) => d.message).join("; ")}`);
  }
});

test("a display-bearing section may not be inset to a reading measure", () => {
  // Both round-4 blinded reviewers failed the one page that inset its CTA, and neither failed it for
  // anything else: "a 672px island in a 1440px viewport where the headline breaks to four lines and the
  // primary button label wraps to three". Field already refuses a display-bearing child below
  // MIN_LEGIBLE_DISPLAY_SPAN_RATIO of the field; placement reaches the same geometry by another route
  // and now answers to the same rule.
  for (const component of ["Hero", "CTA"]) {
    const result = compile("inset", SPLIT, false, component);
    assert.ok(codes(result).includes("V7_PLACEMENT_DISPLAY_TOO_NARROW"), `${component} was admitted at a reading measure`);
    assert.equal(result.ok, false);
  }
  // The measure is legitimate for a section that carries prose rather than display type.
  assert.equal(codes(compile("inset", SPLIT, false, "FeatureGrid")).filter((c) => c.startsWith("V7_PLACEMENT")).length, 0);
  // And the refusal is specific to `inset` — a display section may still bleed or flow.
  for (const placement of ["flow", "full-bleed"] as V7Placement[]) {
    assert.equal(codes(compile(placement, SPLIT, false, "CTA")).filter((c) => c.startsWith("V7_PLACEMENT")).length, 0, `${placement} was refused on a CTA`);
  }
});

test("the compiler's inset rule and the renderer's inset CSS cannot drift apart", () => {
  // The rule only holds because the emitted width is the measure the compiler reasons about. Sharing one
  // constant is what keeps a CSS tweak from silently invalidating the refusal above.
  const archetype = getArchetype(SPLIT.archetypeId)!;
  const ds = resolveDesignSystem(archetype, { id: "ds_placement", prompt: "a placed spine" });
  const rendered = renderCompiledPage(compile("inset", SPLIT, false, "FeatureGrid").page!, ds, []);
  assert.match(rendered.html, new RegExp(`\\[data-asa-placement=inset\\]\\{width:min\\(100%,${V7_INSET_MEASURE_CH}ch\\)`));
});

test("an ungoverned placement value is refused", () => {
  // The runtime schema's closed union rejects it before the compiler runs, which is the earlier and
  // cheaper refusal. V7_PLACEMENT_INVALID remains as defence in depth for callers that construct a
  // CompiledNode without passing through document validation.
  const result = compile("floating");
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.length > 0, "an ungoverned value must produce a diagnostic");
});

test("a slot child may not claim a page-level placement", () => {
  // Its parent already positions it — a Field's spans, a Gallery's strip. Two owners on one box.
  const base = marketingFixture(SPLIT.archetypeId);
  const field: PageNode = {
    id: "field_placed", component: "Field", componentVersion: 1, variant: "flush",
    props: { spans: [7, 5], gap: "md", align: "stretch" },
    slots: { children: [
      { id: "child_a", component: "Text", componentVersion: 1, props: { text: "A governed paragraph." }, placement: "offset-end" },
      { id: "child_b", component: "Text", componentVersion: 1, props: { text: "A second governed paragraph." } },
    ] },
  };
  const document = {
    ...base,
    identity: { ...base.identity, archetypeId: SPLIT.archetypeId },
    style: { ...base.style, registerId: SPLIT.registerId, axes: { ...base.style.axes, ...SPLIT.axes } },
    nodes: [...base.nodes, field],
  } as PageDocument;
  const result = compilePageDocument(document, { distinctivenessGate: "report", columns: 12 });
  assert.ok(codes(result).includes("V7_PLACEMENT_NOT_TOP_LEVEL"));
  assert.equal(result.ok, false);
});

test("a single-column register admits only flow", () => {
  assert.equal(codes(compile("flow", SINGLE)).filter((c) => c.startsWith("V7_PLACEMENT")).length, 0);
  for (const placement of ["full-bleed", "inset", "offset-start", "offset-end"] as V7Placement[]) {
    assert.ok(codes(compile(placement, SINGLE)).includes("V7_PLACEMENT_TOPOLOGY_INCOMPATIBLE"), `${placement} was admitted`);
  }
});

test("placement reaches the rendered page as a governed attribute, and flow adds nothing", () => {
  const archetype = getArchetype(SPLIT.archetypeId)!;
  const ds = resolveDesignSystem(archetype, { id: "ds_placement", prompt: "a placed spine" });
  const offset = compile("offset-end");
  const rendered = renderCompiledPage(offset.page!, ds, []);
  assert.match(rendered.body, /data-asa-placement="offset-end"/);
  // `flow` is the default rhythm and must not emit an attribute — an inert marker on every section
  // would be noise in the DOM and in every evidence digest.
  const flow = compile("flow");
  assert.doesNotMatch(renderCompiledPage(flow.page!, ds, []).body, /data-asa-placement/);
});

test("the engine owns the responsive collapse of offsets, not the agent", () => {
  const archetype = getArchetype(SPLIT.archetypeId)!;
  const ds = resolveDesignSystem(archetype, { id: "ds_placement", prompt: "a placed spine" });
  const rendered = renderCompiledPage(compile("offset-start").page!, ds, []);
  assert.match(rendered.html, /@media\(max-width:980px\)\{[^@]*\[data-asa-placement=offset-start\][^@]*width:100%/);
  // Nothing the agent authored may express a breakpoint.
  assert.doesNotMatch(JSON.stringify(compile("offset-start").page), /@media|max-width/);
});

/**
 * The surface must not offer what the compiler always refuses. Rounds 8 and 9 each spent two author
 * operations discovering that inset display type is illegal — from a schema that listed it. The
 * schema is what the model sees; the exclusion has to live there, exactly as setVariant never
 * offers a node its current variant.
 */
test("the placement tool never offers inset to a display-bearing section", async () => {
  const profile = ARCHETYPE_PROFILES[0]!;
  await authorPageDocument({
    prompt: "Create a marketing site for Trace North, an observability platform for distributed systems.",
    intent: createFallbackIntentPlan("Create a marketing site for Trace North, an observability platform for distributed systems."),
    identity: { archetypeId: profile.archetypeId, designSystemId: "ds_inset_exclusion", version: 1 },
    styleIntent: { archetypeId: profile.archetypeId, registerId: profile.registers[0]!.id },
    styleSelectionMode: "lock",
    styleSelectionSource: "bias",
  }, {
    runAgent: async (context) => {
      const getDocument = context.tools.find((item) => item.name === "getDocument") as unknown as {
        execute: (id: string, args: unknown) => Promise<{ content: { text: string }[] }>;
      };
      const document = JSON.parse((await getDocument.execute("d", {})).content[0]!.text) as PageDocument;
      const componentOf = new Map(document.nodes.map((node) => [node.id, node.component]));
      const tool = context.tools.find((item) => item.name === "setPlacement") as unknown as { parameters: unknown };
      assert.ok(tool, "setPlacement is absent from the tool surface");
      const schema = JSON.parse(JSON.stringify(tool.parameters)) as { anyOf?: { properties?: { nodeId?: { const?: string }; placement?: { anyOf?: { const?: string }[]; const?: string } } }[]; properties?: never };
      const branches = schema.anyOf ?? [schema as never];
      let displayBearing = 0;
      let others = 0;
      for (const branch of branches) {
        const id = branch.properties?.nodeId?.const;
        if (!id) continue;
        const placement = branch.properties?.placement;
        const options = placement?.const ? [placement.const] : (placement?.anyOf ?? []).map((entry) => entry.const!).filter(Boolean);
        assert.ok(options.length > 0, `${id} was listed with no placements`);
        const component = componentOf.get(id) ?? "";
        if (DISPLAY_BEARING_PLACEMENT_COMPONENTS.has(component)) {
          displayBearing += 1;
          assert.ok(!options.includes("inset"), `${component} "${id}" was offered inset, which the compiler always refuses`);
        } else {
          others += 1;
          assert.ok(options.includes("inset"), `${component} "${id}" lost inset without cause`);
        }
      }
      assert.ok(displayBearing > 0, "no display-bearing node was in the schema — the exclusion went untested");
      assert.ok(others > 0, "no ordinary node was in the schema — the non-exclusion went untested");
      return { summary: "placement schema check", toolCalls: [] };
    },
  });
});
