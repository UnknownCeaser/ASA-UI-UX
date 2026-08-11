/**
 * Choreography — layer 4. Motion is an annotation over geometry that already stands still.
 *
 * These gates encode the two properties that make scroll animation safe to ship into a review
 * protocol built on screenshots: the rest pose is the END of every timeline (so SSR, reduced motion,
 * print, and every capture agree, and a reveal can never leave a section blank), and progress is a
 * pure function of geometry (so there is no frame a capture can catch mid-flight).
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
import {
  composeNodeStyle,
  deriveChoreographyBudget,
  easeProgress,
  expandScrollPreset,
  stepValueAt,
  V7_CHOREO_MAX_STEPS,
  V7_CHOREO_PROPERTIES,
  type V7ChoreoStep,
} from "./choreography.js";

const PROMPT = "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.";

function fixture(registerId: string) {
  const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.registers.some((register) => register.id === registerId))!;
  const register = profile.registers.find((candidate) => candidate.id === registerId)!;
  const ds = resolveDesignSystem(getArchetype(profile.archetypeId)!, { id: `ds_choreo_${registerId}`, prompt: PROMPT });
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

test("the motion budget follows the motion axis, and a still register gets no timeline at all", () => {
  const axes = { density: "balanced", ornament: "restrained", mediaMode: "geometric", typographyContrast: "contrasted", asymmetry: "controlled" } as const;
  assert.deepEqual(deriveChoreographyBudget({ ...axes, motion: "still" }), { maxSteps: 0, properties: [] });
  assert.deepEqual(deriveChoreographyBudget({ ...axes, motion: "subtle" }), { maxSteps: 4, properties: ["opacity", "translateY"] });
  assert.deepEqual(deriveChoreographyBudget({ ...axes, motion: "expressive" }), { maxSteps: V7_CHOREO_MAX_STEPS, properties: V7_CHOREO_PROPERTIES });
});

test("scrub math is pure, monotonic, and rests at the end of the timeline", () => {
  const step: V7ChoreoStep = { id: "s", target: "n", trigger: { self: "enter" }, property: "opacity", from: 0.2, to: 1, ease: "standard" };
  assert.equal(stepValueAt(step, 0), 0.2);
  assert.equal(stepValueAt(step, 1), 1);
  // Same input, same output — the property a screenshot protocol depends on.
  assert.equal(stepValueAt(step, 0.37), stepValueAt(step, 0.37));
  // Out-of-range progress is clamped rather than extrapolated past the composition.
  assert.equal(stepValueAt(step, -3), 0.2);
  assert.equal(stepValueAt(step, 9), 1);
  for (const ease of ["linear", "standard", "emphasized"] as const) {
    assert.equal(easeProgress(0, ease), 0);
    assert.equal(easeProgress(1, ease), 1);
    let previous = -1;
    for (let p = 0; p <= 1.0001; p += 0.1) {
      const value = easeProgress(p, ease);
      assert.ok(value >= previous, `${ease} must not reverse at ${p}`);
      previous = value;
    }
  }
});

test("every scroll preset rests fully visible and at zero offset", () => {
  const cases = [
    { preset: "reveal" as const, placement: undefined },
    // Parallax is a function of declared depth, so it needs a plane to be a plane OF.
    { preset: "parallax" as const, placement: { plane: 3, planes: 3, depth: "deep" as const } },
  ];
  for (const { preset, placement } of cases) {
    const steps = expandScrollPreset("hero_main", preset, placement);
    assert.ok(steps.length > 0);
    const rest = composeNodeStyle(steps, "rest");
    assert.equal(rest.opacity, "1.0000", `${preset} must rest fully visible`);
    assert.equal(rest.transform, "none", `${preset} must rest at its composed position`);
    // ...and must actually differ from the rest pose at the start, or it is not motion.
    const start = composeNodeStyle(steps, 0);
    assert.notDeepEqual(start, rest, `${preset} does nothing`);
  }
});

/**
 * The defect this preset was built to fix. Reviewers of a register literally named "parallax" never
 * once described movement, because the old preset drifted a single node 6% on entry and stopped —
 * an entrance animation wearing the name. Parallax is differential motion between planes, sustained
 * across the passage, and these are the three properties that distinguishes it.
 */
test("parallax is depth read as motion, not an entrance", () => {
  const back = expandScrollPreset("scene_register", "parallax", { plane: 3, planes: 3, depth: "deep" });
  const mid = expandScrollPreset("media_register", "parallax", { plane: 2, planes: 3, depth: "deep" });
  const front = expandScrollPreset("hero_main", "parallax", { plane: 1, planes: 3, depth: "deep" });

  // 1. Rate is ordered by depth: the front plane is the reference and does not move at all.
  assert.equal(front.length, 0, "the front plane is the reference; it must not drift");
  assert.ok(Math.abs(back[0]!.to) > Math.abs(mid[0]!.to), "a deeper plane must lag more than a nearer one");

  // 2. It runs along the passage, not the arrival — the axis an entrance ramp does not have.
  assert.equal(back[0]!.timeline, "traverse");

  // 3. It is symmetric about the centre: lags below before, above after, zero where it was laid out.
  assert.equal(back[0]!.from, -back[0]!.to, "drift must be symmetric about the rest position");
  assert.equal(composeNodeStyle(back, 0.5).transform, "none", "a centred plane sits where the layout put it");
  assert.notEqual(composeNodeStyle(back, 0).transform, composeNodeStyle(back, 1).transform,
    "the two ends of the passage must be different poses");

  // A region with one plane has no depth to express, so it gets no motion rather than a token wobble.
  assert.deepEqual(expandScrollPreset("solo", "parallax", { plane: 1, planes: 1, depth: "deep" }), []);
  // "layered" is the quieter reading of the same geometry.
  const layered = expandScrollPreset("x", "parallax", { plane: 2, planes: 2, depth: "layered" });
  const deep = expandScrollPreset("x", "parallax", { plane: 2, planes: 2, depth: "deep" });
  assert.ok(Math.abs(layered[0]!.to) < Math.abs(deep[0]!.to), "deep must read as more depth than layered");
});

test("a scroll mark expands into the compiled timeline and ships its rest pose in SSR", () => {
  const { build, ds, register } = fixture("parallax-atrium");
  assert.ok(register.allowedChoreography.maxSteps > 0, "the fixture register must admit motion");
  const document = build();
  document.nodes[1]!.marks = { scroll: "reveal" };
  const compiled = compilePageDocument(document);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  assert.equal(compiled.page!.choreography?.steps.length, 2, "reveal expands to opacity plus rise");
  assert.ok(compiled.page!.choreography!.steps.every((step) => step.target === document.nodes[1]!.id));

  const html = renderCompiledPage(compiled.page!, ds, []).html;
  assert.match(html, /data-asa-choreo="/, "the validated steps travel to the runtime");
  // The rest pose is the end state, so SSR must not ship a dimmed or displaced section.
  assert.doesNotMatch(html, /opacity:0\.\d+/, "SSR must never serve a page mid-timeline");
});

test("a timeline is refused for a dead target, an undeclared region, a conflict, or a range breach", () => {
  const { build } = fixture("parallax-atrium");
  const base = build();
  const ids = base.nodes.map((node) => node.id);
  const step = (over: Partial<V7ChoreoStep>): V7ChoreoStep => ({
    id: "s1", target: ids[1]!, trigger: { self: "enter" }, property: "opacity", from: 0.4, to: 1, ...over,
  });

  const dead = build();
  dead.choreography = { steps: [step({ target: "no_such_node" })] };
  assert.ok(compilePageDocument(dead).diagnostics.some((item) => item.code === "V7_CHOREO_TARGET_UNKNOWN"));

  // A region trigger can only name geometry the stage declared — layer 1 before layer 4, enforced.
  const unstaged = build();
  unstaged.choreography = { steps: [step({ trigger: { region: "opening" } })] };
  const unstagedResult = compilePageDocument(unstaged);
  const triggerFinding = unstagedResult.diagnostics.find((item) => item.code === "V7_CHOREO_TRIGGER_UNKNOWN_REGION");
  assert.ok(triggerFinding, JSON.stringify(unstagedResult.diagnostics));
  assert.match(triggerFinding!.message, /declares no stage/, "the refusal must say to declare the geometry first");

  // The same step, once the region exists, compiles.
  const stagedOk = build();
  stagedOk.stage = { regions: [{ id: "opening", nodes: ids.slice(1, 3), depth: "layered" }] };
  stagedOk.choreography = { steps: [step({ trigger: { region: "opening" } })] };
  assert.equal(compilePageDocument(stagedOk).ok, true, "a declared region must accept its own trigger");

  const conflict = build();
  conflict.choreography = { steps: [step({}), step({ id: "s2", from: 0.1 })] };
  assert.ok(compilePageDocument(conflict).diagnostics.some((item) => item.code === "V7_CHOREO_PROPERTY_CONFLICT"));

  const range = build();
  range.choreography = { steps: [step({ property: "scale", from: 0.2, to: 1 })] };
  assert.ok(compilePageDocument(range).diagnostics.some((item) => item.code === "V7_CHOREO_OUT_OF_RANGE"));

  const repeatedId = build();
  repeatedId.choreography = { steps: [step({}), step({ property: "translateY", from: 0.05, to: 0 })] };
  assert.ok(compilePageDocument(repeatedId).diagnostics.some((item) => item.code === "V7_CHOREO_INVALID"), "two steps may not share an id");

  const composing = build();
  composing.choreography = { steps: [step({}), step({ id: "s2", property: "translateY", from: 0.05, to: 0 })] };
  const composed = compilePageDocument(composing);
  assert.equal(composed.ok, true, JSON.stringify(composed.diagnostics));
  assert.equal(composed.page!.choreography?.steps.length, 2, "different properties on one node compose");
});

test("a still register cannot acquire motion, by timeline or by preset", () => {
  const { build, register } = fixture("terminal-refusal");
  assert.equal(register.allowedChoreography.maxSteps, 0);
  // The scroll axis is closed off for it at the mark budget too, so both routes are shut.
  assert.deepEqual(register.allowedMarks.scroll, ["none"]);

  const declared = build();
  declared.choreography = { steps: [{ id: "s", target: declared.nodes[1]!.id, trigger: { self: "enter" }, property: "opacity", from: 0.4, to: 1 }] };
  const declaredResult = compilePageDocument(declared);
  assert.equal(declaredResult.ok, false);
  const finding = declaredResult.diagnostics.find((item) => item.code === "V7_CHOREO_REGISTER_FORBIDS");
  assert.ok(finding);
  assert.match(finding!.message, /real at rest/, "the refusal must point at the layers that are");

  const marked = build();
  marked.nodes[1]!.marks = { scroll: "reveal" };
  assert.ok(compilePageDocument(marked).diagnostics.some((item) => item.code === "V7_MARK_REGISTER_FORBIDS"));
});

test("a subtle register admits its two properties and refuses the rest", () => {
  const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.registers.some((register) => register.allowedChoreography.maxSteps === 4));
  const register = profile?.registers.find((candidate) => candidate.allowedChoreography.maxSteps === 4);
  assert.ok(register, "no register derives the subtle motion budget");
  assert.deepEqual(register!.allowedChoreography.properties, ["opacity", "translateY"]);

  const ds = resolveDesignSystem(getArchetype(profile!.archetypeId)!, { id: "ds_subtle", prompt: PROMPT });
  const document = createPageSeedDocument(
    createFallbackIntentPlan(PROMPT),
    { archetypeId: profile!.archetypeId, designSystemId: ds.meta.id, version: 1 },
    resolveStyleCommitment(register!),
  );
  document.choreography = { steps: [{ id: "s", target: document.nodes[1]!.id, trigger: { self: "enter" }, property: "scale", from: 0.95, to: 1 }] };
  const result = compilePageDocument(document);
  assert.equal(result.ok, false);
  const finding = result.diagnostics.find((item) => item.code === "V7_CHOREO_REGISTER_FORBIDS");
  assert.ok(finding, JSON.stringify(result.diagnostics));
  assert.match(finding!.message, /opacity, translateY/, "the refusal must name what the register does admit");
});

/**
 * The gate that makes the name honest. A register called "parallax-atrium" shipped eight pages with
 * one parallax mark between them and no differential motion on any, because the preset would expand
 * against nothing at all. Depth now has to be declared before it can be read as motion.
 */
test("parallax is refused when the page has staged no depth for it to read", () => {
  const { build } = fixture("parallax-atrium");

  const unstaged = build();
  unstaged.nodes[1]!.marks = { scroll: "parallax" };
  const refused = compilePageDocument(unstaged);
  const finding = refused.diagnostics.find((item) => item.code === "V7_MARK_INVALID" && item.nodeId === unstaged.nodes[1]!.id);
  assert.ok(finding, `expected a refusal, got ${JSON.stringify(refused.diagnostics)}`);
  assert.match(finding!.message, /parallax is depth read as motion/i);
  // The refusal names both legal ways out, so the author is never stuck.
  assert.match(finding!.message, /layered|deep/);
  assert.match(finding!.message, /reveal/);

  // Staged, it compiles and the deeper plane actually carries a traversal step.
  const stagedDoc = build();
  stagedDoc.nodes[1]!.marks = { scroll: "parallax" };
  stagedDoc.stage = { regions: [{ id: "atrium", nodes: [stagedDoc.nodes[0]!.id, stagedDoc.nodes[1]!.id], depth: "deep" }] };
  const compiled = compilePageDocument(stagedDoc);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const step = compiled.page!.choreography?.steps.find((item) => item.target === stagedDoc.nodes[1]!.id);
  assert.ok(step, "the staged second plane must drift");
  assert.equal(step!.timeline, "traverse");
  assert.ok(step!.from < 0 && step!.to > 0, "it must lag below before centre and above after");
});

/**
 * Order-independence, which round 9 paid for. Depth and the mark that reads it are two declarations,
 * and a transactional session validates each against the document as it STANDS. Under enforce that
 * means whichever is made first is refused and gone: a control author staged a legal three-plane
 * region and still shipped no parallax, because it had marked first. The composition it arrived at
 * was valid; only the order it arrived in was not.
 */
test("a parallax mark survives being declared before the stage that justifies it", () => {
  const { build } = fixture("parallax-atrium");

  // Mark first. Under authoring's gate this is a warning, so the operation is not lost...
  const marked = build();
  marked.nodes[1]!.marks = { scroll: "parallax" };
  const midFlight = compilePageDocument(marked, { stagedMotionGate: "report" });
  assert.equal(midFlight.ok, true, JSON.stringify(midFlight.diagnostics));
  const warning = midFlight.diagnostics.find((item) => item.code === "V7_MARK_INVALID");
  assert.equal(warning?.severity, "warning", "an unstaged mark mid-authoring must warn, not wedge the session");
  assert.match(warning!.message, /declaring the stage after this mark is fine/);

  // ...and the stage that arrives afterwards makes it real.
  marked.stage = { regions: [{ id: "atrium", nodes: [marked.nodes[0]!.id, marked.nodes[1]!.id], depth: "deep" }] };
  const settled = compilePageDocument(marked);
  assert.equal(settled.ok, true, JSON.stringify(settled.diagnostics));
  const step = settled.page!.choreography?.steps.find((item) => item.target === marked.nodes[1]!.id);
  assert.ok(step, "the mark declared first must still be expressed once the depth exists");
  assert.equal(step!.timeline, "traverse");

  // Release compilation is still strict: a mark that never gets its stage is refused, not shipped.
  const never = build();
  never.nodes[1]!.marks = { scroll: "parallax" };
  const released = compilePageDocument(never);
  assert.equal(released.diagnostics.find((item) => item.code === "V7_MARK_INVALID")?.severity, "error");
});
