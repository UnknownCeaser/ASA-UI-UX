/**
 * The fifth and largest instance of the pattern this study keeps surfacing: a capability the engine
 * fully implements but the agent cannot reach.
 *
 * Every component declares variants, every register recipe declares `allowedVariants`, the compiler
 * validates them and the renderer keys CSS on `data-asa-variant` — and until now no operation could
 * change one. The only route was `replaceNode`, which the system prompt reserves for real semantic
 * replacement, so three of four round-4 authors correctly left every variant alone; one wrote it down:
 * "I left features_main on variant cards (re-varianting requires the forbidden replaceNode)."
 *
 * It matters because both round-4 reviewers independently pinned the residual genericity on exactly this
 * layer — "the containers and their internal grammar repeat almost verbatim", "the variation sits mostly
 * in section swap and sequence rather than in structure" — and the one page they called genuinely
 * authored differed by a variant its register happened to assign, not by anything its author chose.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyAuthoringOperation } from "./authoring-operations.js";
import { compilePageDocument } from "./compiler.js";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { createPageSeedDocument } from "./seed.js";
import { resolveStyleCommitment } from "./registers.js";
import { createFallbackIntentPlan } from "./intent.js";
import { authorPageDocument } from "./authoring-session.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import type { PageDocument } from "./contracts.js";

const PROMPT =
  "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.";

/** A register whose recipe offers a real choice for FeatureGrid, so switching is meaningful. */
const CHOICE = (() => {
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      const allowed = register.recipes?.FeatureGrid?.allowedVariants ?? [];
      if (allowed.length > 1) return { archetypeId: profile.archetypeId, register, allowed };
    }
  }
  throw new Error("No register offers more than one FeatureGrid variant.");
})();

/**
 * Built from the real seed rather than a hand-assembled fixture. `applyAuthoringOperation` validates the
 * whole document, so any pre-existing invalidity (a signature move belonging to another family, say)
 * would block the operation under test and look like a setVariant failure.
 */
/** What the page actually renders as today: an unset `variant` resolves to the recipe's default. */
const effectiveVariant = (document: PageDocument): string =>
  document.nodes.find((node) => node.component === "FeatureGrid")!.variant
  ?? CHOICE.register.recipes!.FeatureGrid!.defaultVariant;

function fixture(): PageDocument {
  return createPageSeedDocument(
    createFallbackIntentPlan(PROMPT),
    { archetypeId: CHOICE.archetypeId, designSystemId: `ds_set_variant_${CHOICE.register.id}`, version: 1 },
    resolveStyleCommitment(CHOICE.register),
  );
}

test("a variant switch applies and keeps the node otherwise identical", () => {
  const document = fixture();
  const before = document.nodes.find((node) => node.component === "FeatureGrid")!;
  const target = CHOICE.allowed.find((variant) => variant !== before.variant)!;
  const result = applyAuthoringOperation(document, { type: "setVariant", nodeId: before.id, variant: target });
  assert.equal(result.ok, true, result.diagnostics.map((d) => d.message).join("; "));
  const after = result.document!.nodes.find((node) => node.id === before.id)!;
  assert.equal(after.variant, target);
  // Only the variant moves — a variant is not a licence to rewrite the section.
  assert.deepEqual({ ...after, variant: null }, { ...before, variant: null });
});

test("a variant outside the register's recipe is refused, and the document is left untouched", () => {
  // The operation writes a field; the compiler owns the vocabulary, exactly as for placement. Because
  // every operation is transactional, a refused variant must also leave no trace.
  const document = fixture();
  const node = document.nodes.find((node) => node.component === "FeatureGrid")!;
  const applied = applyAuthoringOperation(document, { type: "setVariant", nodeId: node.id, variant: "not-a-variant" });
  assert.equal(applied.ok, false);
  assert.ok(applied.diagnostics.some((d) => d.code === "V7_COMPONENT_VARIANT_INVALID"), applied.diagnostics.map((d) => d.code).join(","));
  assert.equal(applied.document, undefined, "a refused operation returned a document");
});

test("a missing node is reported rather than silently ignored", () => {
  const result = applyAuthoringOperation(fixture(), { type: "setVariant", nodeId: "nope", variant: CHOICE.allowed[0]! });
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.some((d) => d.code === "V7_OPERATION_NODE_NOT_FOUND"));
});

test("the switch reaches the rendered page, which is the whole point", () => {
  const archetype = getArchetype(CHOICE.archetypeId)!;
  const ds = resolveDesignSystem(archetype, { id: "ds_set_variant", prompt: PROMPT });
  const document = fixture();
  const node = document.nodes.find((component) => component.component === "FeatureGrid")!;
  // Against the EFFECTIVE variant, not the declared one — an unset variant already renders as the
  // recipe default, so switching to that default would be a no-op and the test would prove nothing.
  const target = CHOICE.allowed.find((variant) => variant !== effectiveVariant(document))!;
  const render = (doc: PageDocument) => {
    const compiled = compilePageDocument(doc, { distinctivenessGate: "report" });
    assert.equal(compiled.ok, true, compiled.diagnostics.map((d) => d.message).join("; "));
    return renderCompiledPage(compiled.page!, ds, []).body;
  };
  const switched = applyAuthoringOperation(document, { type: "setVariant", nodeId: node.id, variant: target }).document!;
  assert.match(render(switched), new RegExp(`data-asa-variant="${target}"`));
  // NB this asserts the DOCUMENT reached the DOM, not that pixels changed: `is-<variant>` is emitted as
  // a class, so the markup differs even for a variant nobody styled. Whether it renders differently is
  // the separate question the inert-budget test below tracks.
  assert.notEqual(render(document), render(switched), "the variant never reached the DOM");
});

test("the variants a register can reach are recorded as expressed or inert", () => {
  // The no-op lint, reporting rather than enforcing — deliberately.
  //
  // 71 of the catalog's 100 declared variants have no CSS anywhere, so setVariant moves an attribute and
  // the page renders unchanged. Implementing them is NOT a gap-fill: every family has been tuned around
  // their absence, and styling just Hero/FeatureGrid/Footer broke 8 browser tests (glyph overlap in
  // candy-shop-maximal's `geometric` grid, ancestor clipping in four `ruled-list` registers) and shifted
  // three brutalist visual baselines. That is a scoped project with baseline re-approval, not a patch.
  //
  // This test fails only if the situation gets WORSE, so the debt is visible and cannot quietly grow.
  const INERT_BUDGET = 71;
  const stylesheet = renderCompiledPage(
    compilePageDocument(fixture(), { distinctivenessGate: "report" }).page!,
    resolveDesignSystem(getArchetype(CHOICE.archetypeId)!, { id: "ds_variant_lint", prompt: PROMPT }),
    [],
  ).html;
  const inert: string[] = [];
  for (const definition of V7_COMPONENT_CATALOG.list()) {
    for (const variant of definition.variants ?? []) {
      if (!stylesheet.includes(`.is-${variant.id}`)) inert.push(`${definition.name}:${variant.id}`);
    }
  }
  assert.ok(
    inert.length <= INERT_BUDGET,
    `${inert.length} variants render identically to their component's default (budget ${INERT_BUDGET}). New ones: ${inert.slice(INERT_BUDGET).join(", ")}`,
  );
});

test("the tool offers every node a real choice, and never its current variant", async () => {
  // The schema is what the model actually sees. A node is only listed if its recipe permits a variant it
  // is not already using; offering a choice of one would imply a capability that does not exist.
  const registerId = CHOICE.register.id;
  await authorPageDocument({
    prompt: PROMPT,
    intent: createFallbackIntentPlan(PROMPT),
    identity: { archetypeId: CHOICE.archetypeId, designSystemId: "ds_set_variant_tool", version: 1 },
    styleIntent: { archetypeId: CHOICE.archetypeId, registerId },
    styleSelectionMode: "lock",
    styleSelectionSource: "bias",
  }, {
    runAgent: async (context) => {
      const tool = context.tools.find((item) => item.name === "setVariant") as unknown as {
        parameters: unknown; execute: (id: string, args: unknown) => Promise<{ content: { text: string }[] }>;
      };
      assert.ok(tool, "setVariant is absent from the tool surface");
      const schema = JSON.parse(JSON.stringify(tool.parameters)) as unknown;
      const options = new Map<string, string[]>();
      const collect = (value: unknown): void => {
        if (!value || typeof value !== "object") return;
        const branch = value as { anyOf?: unknown[]; properties?: { nodeId?: { const?: string }; variant?: { const?: string; anyOf?: { const?: string }[] } } };
        if (Array.isArray(branch.anyOf)) { branch.anyOf.forEach(collect); return; }
        const id = branch.properties?.nodeId?.const;
        const variant = branch.properties?.variant;
        if (!id || !variant) return;
        options.set(id, variant.const ? [variant.const] : (variant.anyOf ?? []).map((entry) => entry.const!).filter(Boolean));
      };
      collect(schema);
      assert.ok(options.size > 0, "the tool offers no node any variant");
      for (const [, variants] of options) assert.ok(variants.length > 0, "a node was listed with no options");
      // A node is never offered the variant it already renders as.
      const document = JSON.parse(JSON.stringify(fixture())) as PageDocument;
      for (const node of document.nodes) {
        const listed = options.get(node.id);
        if (listed && node.variant) assert.ok(!listed.includes(node.variant), `${node.id} was offered its current variant`);
      }
      const [firstId, firstOptions] = [...options][0]!;
      // Structural authoring is gated on committing a register first, so the switch runs after that.
      const commit = context.tools.find((item) => item.name === "commitStyleChoice") as unknown as
        { execute: (id: string, args: unknown) => Promise<unknown> };
      await commit.execute("c", { registerId, axes: {}, rationale: "variant tool check" });
      const applied = await tool.execute("v", { nodeId: firstId, variant: firstOptions[0]! });
      assert.match(applied.content[0]!.text, /accepted/, `switching ${firstId} was refused: ${applied.content[0]!.text}`);
      return { summary: "variant tool check", toolCalls: [] };
    },
  });
});
