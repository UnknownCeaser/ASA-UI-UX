/**
 * Stage geometry — layer 1. A region must be a real volume, and the register's topology is the ceiling.
 *
 * The gates here encode the four properties that make a run of sections one staged room rather than a
 * label over scattered bands: its members exist, they are spine sections, none is staged twice, and
 * they are contiguous. Each was chosen because its absence produces a page that looks staged in the
 * document and flat (or broken) on the screen — the exact gap five blinded rounds kept describing as
 * dead bands and undifferentiated fields.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { createPageSeedDocument } from "./seed.js";
import { createFallbackIntentPlan } from "./intent.js";
import { resolveStyleCommitment } from "./registers.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { applyAuthoringOperation } from "./authoring-operations.js";
import { deriveStageBudget, resolveStage, V7_STAGE_DEPTHS, V7_STAGE_HOLDS } from "./stage.js";

const PROMPT = "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.";

function fixture(registerId: string) {
  const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.registers.some((register) => register.id === registerId))!;
  const register = profile.registers.find((candidate) => candidate.id === registerId)!;
  const ds = resolveDesignSystem(getArchetype(profile.archetypeId)!, { id: `ds_stage_${registerId}`, prompt: PROMPT });
  return {
    register,
    ds,
    build: () => createPageSeedDocument(
      createFallbackIntentPlan(PROMPT),
      { archetypeId: profile.archetypeId, designSystemId: ds.meta.id, version: 1 },
      resolveStyleCommitment(register),
    ),
  };
}

test("the stage budget is derived from the topology the register already declared", () => {
  // A single-column register has committed to a flat stack; depth and hold would contradict it.
  const flat = deriveStageBudget(
    { density: "balanced", ornament: "none", motion: "subtle", mediaMode: "typographic", typographyContrast: "restrained", asymmetry: "none" },
    { navModel: "topbar", paneTopology: "single-column", density: "balanced", sectionBlueprint: { marketing: [], editorial: [] } },
  );
  assert.deepEqual(flat, { depth: ["flat"], hold: ["none"] });

  // A spatial topology earns the deep stage; a still register still refuses hold.
  const still = deriveStageBudget(
    { density: "balanced", ornament: "expressive", motion: "still", mediaMode: "geometric", typographyContrast: "extreme", asymmetry: "controlled" },
    { navModel: "topbar", paneTopology: "canvas", density: "balanced", sectionBlueprint: { marketing: [], editorial: [] } },
  );
  assert.deepEqual(still.depth, V7_STAGE_DEPTHS);
  assert.deepEqual(still.hold, ["none"]);

  const spatial = deriveStageBudget(
    { density: "balanced", ornament: "expressive", motion: "expressive", mediaMode: "geometric", typographyContrast: "extreme", asymmetry: "controlled" },
    { navModel: "topbar", paneTopology: "canvas", density: "balanced", sectionBlueprint: { marketing: [], editorial: [] } },
  );
  assert.deepEqual(spatial.hold, V7_STAGE_HOLDS);
});

test("a staged volume compiles, resolves to planes, and reaches the DOM", () => {
  const { build, ds, register } = fixture("parallax-atrium");
  assert.ok(register.allowedStage.depth.includes("deep"), "the fixture register must admit depth for this test to bite");
  const document = build();
  const ids = document.nodes.map((node) => node.id);
  document.stage = { regions: [{ id: "opening", nodes: ids.slice(1, 4), depth: "deep", hold: "first" }] };
  const compiled = compilePageDocument(document);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  assert.deepEqual(compiled.page!.stage, document.stage, "the compiled page carries the stage for the renderer");

  const resolved = resolveStage(compiled.page!.stage);
  assert.equal(resolved.byNode.get(ids[1]!)?.plane, 1);
  assert.equal(resolved.byNode.get(ids[1]!)?.held, true, "hold \"first\" holds the first member");
  assert.equal(resolved.byNode.get(ids[3]!)?.held, false);
  assert.equal(resolved.byNode.get(ids[3]!)?.planes, 3);

  const html = renderCompiledPage(compiled.page!, ds, []).html;
  assert.match(html, /data-asa-stage-region="opening"/);
  assert.match(html, /data-asa-stage-depth="deep"/);
  assert.match(html, /data-asa-stage-held="true"/);
  assert.match(html, /--asa-v7-stage-plane:3;--asa-v7-stage-planes:3/);
  // Depth and hold must be real at rest — CSS the browser composites, not a script.
  const css = renderCompiledPage(compiled.page!, ds, []).css;
  // Depth is carried by occlusion and a quantized surface ladder, never by changing the measure:
  // unequal widths read as misalignment long before they read as recession, and 3D transforms are
  // silently flattened by the opacity scrubbing layer 4 performs.
  assert.match(css, /\[data-asa-stage-depth=deep\]:not\(:first-of-type\)\{margin-block-start:calc\(-1 \* var\(--asa-v7-stage-overlap\)\)\}/);
  assert.doesNotMatch(css, /data-asa-stage-depth=(?:deep|layered)\][^{]*\{[^}]*(?:perspective|translateZ|margin-inline)/);
  assert.match(css, /\[data-asa-stage-held\]\{position:sticky/);
  // A page that pins a plane must reserve the pinned height for focus/anchor scrolling (WCAG F110).
  assert.match(css, /:has\(\[data-asa-stage-held\]\)\{scroll-padding-top/);
});

test("a region that skips a section, shares one, or names a slot child is refused", () => {
  const { build } = fixture("parallax-atrium");
  const ids = build().nodes.map((node) => node.id);

  const skipping = build();
  skipping.stage = { regions: [{ id: "opening", nodes: [ids[1]!, ids[3]!] }] };
  const skipped = compilePageDocument(skipping);
  assert.equal(skipped.ok, false);
  const gap = skipped.diagnostics.find((item) => item.code === "V7_STAGE_NOT_CONTIGUOUS");
  assert.ok(gap, JSON.stringify(skipped.diagnostics));
  assert.match(gap!.message, new RegExp(`"${ids[2]!}"`), "the refusal must name the section in the way");

  const shared = build();
  shared.stage = { regions: [{ id: "a", nodes: ids.slice(1, 3) }, { id: "b", nodes: ids.slice(2, 4) }] };
  assert.ok(compilePageDocument(shared).diagnostics.some((item) => item.code === "V7_STAGE_NODE_SHARED"));

  const unknown = build();
  unknown.stage = { regions: [{ id: "a", nodes: [ids[1]!, "no_such_section"] }] };
  assert.ok(compilePageDocument(unknown).diagnostics.some((item) => item.code === "V7_STAGE_NODE_UNKNOWN"));

  const nested = build();
  const parent = nested.nodes.find((node) => Object.values(node.slots ?? {}).some((children) => children.length > 0));
  if (parent) {
    const child = Object.values(parent.slots!).flat()[0]!;
    nested.stage = { regions: [{ id: "a", nodes: [ids[1]!, child.id] }] };
    assert.ok(compilePageDocument(nested).diagnostics.some((item) => item.code === "V7_STAGE_NODE_NOT_TOP_LEVEL"));
  }

  const duplicate = build();
  duplicate.stage = { regions: [{ id: "same", nodes: ids.slice(1, 3) }, { id: "same", nodes: ids.slice(3, 5) }] };
  assert.ok(compilePageDocument(duplicate).diagnostics.some((item) => item.code === "V7_STAGE_INVALID"));
});

test("a register whose topology forbids depth cannot acquire it", () => {
  const { build, register } = fixture("terminal-refusal");
  assert.deepEqual(register.allowedStage, { depth: ["flat"], hold: ["none"] });
  const document = build();
  const ids = document.nodes.map((node) => node.id);
  document.stage = { regions: [{ id: "opening", nodes: ids.slice(0, 2), depth: "deep", hold: "first" }] };
  const compiled = compilePageDocument(document);
  assert.equal(compiled.ok, false);
  assert.equal(compiled.diagnostics.filter((item) => item.code === "V7_STAGE_REGISTER_FORBIDS").length, 2);

  // A flat region is still expressible there: the region exists, it simply stages no depth.
  document.stage = { regions: [{ id: "opening", nodes: ids.slice(0, 2) }] };
  assert.equal(compilePageDocument(document).ok, true);
});

test("setStage replaces the stage wholesale and an empty region list returns a flat stack", () => {
  const { build } = fixture("parallax-atrium");
  const document = build();
  const ids = document.nodes.map((node) => node.id);

  const staged = applyAuthoringOperation(document, { type: "setStage", stage: { regions: [{ id: "opening", nodes: ids.slice(1, 3), depth: "layered" }] } });
  assert.equal(staged.ok, true, JSON.stringify(staged.diagnostics));
  assert.equal(staged.document!.stage?.regions.length, 1);

  // Wholesale replacement is what makes an undeclared overlap impossible to build up call by call.
  const replaced = applyAuthoringOperation(staged.document!, { type: "setStage", stage: { regions: [{ id: "closing", nodes: ids.slice(3, 5) }] } });
  assert.equal(replaced.ok, true, JSON.stringify(replaced.diagnostics));
  assert.deepEqual(replaced.document!.stage?.regions.map((region) => region.id), ["closing"]);

  const cleared = applyAuthoringOperation(replaced.document!, { type: "setStage", stage: { regions: [] } });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.document!.stage, undefined);

  // A refused stage never becomes committed state — the transactional guarantee, as with every op.
  const bad = applyAuthoringOperation(document, { type: "setStage", stage: { regions: [{ id: "gap", nodes: [ids[1]!, ids[3]!] }] } });
  assert.equal(bad.ok, false);
  assert.equal(bad.document, undefined);
});

test("a held plane sits behind the sections that pass it, and is never clipped", () => {
  // The first version gave the held section the region's HIGHEST z-index while pinning it at top:0,
  // so every following section slid underneath and vanished — blinded reviewers reported content
  // simply obscured in these layouts. A held plane is a backdrop: it belongs at the back of the
  // region's stack. And it must not clip itself, which would hide its own content instead.
  const { build, ds } = fixture("parallax-atrium");
  const document = build();
  const ids = document.nodes.map((node) => node.id);
  document.stage = { regions: [{ id: "opening", nodes: ids.slice(1, 4), depth: "layered", hold: "first" }] };
  const compiled = compilePageDocument(document);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const css = renderCompiledPage(compiled.page!, ds, []).css;

  const held = css.match(/\[data-asa-stage-held\]\{[^}]*\}/g)?.join(" ") ?? "";
  assert.match(held, /position:sticky/);
  assert.match(held, /z-index:0/, `a held plane must be at the back of the stack: ${held}`);
  assert.doesNotMatch(held, /overflow:clip/, "a held plane must not clip its own content");
  assert.doesNotMatch(held, /max-height:100vh/, "a held plane must not truncate itself");

  // ...and the planes that pass it must stack above it.
  const passing = css.match(/\[data-asa-stage-region\]:not\(\[data-asa-stage-held\]\)\{[^}]*\}/)?.[0] ?? "";
  assert.match(passing, /z-index:calc\(var\(--asa-v7-stage-plane,1\) \+ 1\)/, `passing planes must outrank the held one: ${passing}`);
});
