/**
 * Round 3's blinded reviewer-b failed all four pages for one systemic cause: the pages told the reader
 * how they had been generated. The quoted evidence is the test corpus below.
 *
 * The cause was not the agent. The seeded `SceneField` shipped that register itself — a visible
 * `Seed ASA-882D8607` chip, "a deterministic local composition ... complete without network access or
 * motion", a "Deterministic scene" eyebrow — so every author opened a document that modelled engine
 * provenance as page copy, and two of them extended it in their own words. Fixing the seed alone would
 * leave the amplification path open, which is why the gate exists as well.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { marketingFixture } from "./fixtures.js";
import { createPageSeedDocument, createRegisterSceneField } from "./seed.js";
import { createFallbackIntentPlan } from "./intent.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { resolveStyleCommitment } from "./registers.js";
import type { PageDocument, PageNode } from "./contracts.js";

const PROMPT =
  "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.";

/** A register that admits SceneField, so the node survives recipe resolution. */
const SCENE_HOME = (() => {
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      if (register.recipes?.SceneField) {
        return { archetypeId: profile.archetypeId, registerId: register.id, axes: { ...register.defaults } as Record<string, string> };
      }
    }
  }
  throw new Error("No register admits SceneField.");
})();

function documentWithScene(node: PageNode): PageDocument {
  const base = marketingFixture(SCENE_HOME.archetypeId);
  return {
    ...base,
    identity: { ...base.identity, archetypeId: SCENE_HOME.archetypeId },
    style: { ...base.style, registerId: SCENE_HOME.registerId, axes: { ...base.style.axes, ...SCENE_HOME.axes } },
    nodes: [...base.nodes, node],
  } as PageDocument;
}

function sceneNode(props: Record<string, unknown>): PageNode {
  return {
    id: "scene_leak", component: "SceneField", componentVersion: 1, variant: "museum-void",
    props: {
      heading: "Inside Trace North",
      description: "Three views of one system under load.",
      seed: "ASA-882D8607",
      chapters: [{ label: "01", title: "Origin" }, { label: "02", title: "Drift" }],
      ...props,
    },
  } as PageNode;
}

const compile = (node: PageNode) => compilePageDocument(documentWithScene(node), { distinctivenessGate: "report", columns: 12 });
const codes = (r: ReturnType<typeof compilePageDocument>) => r.diagnostics.map((d) => d.code);

test("every phrase the blinded reviewer quoted is refused", () => {
  // Verbatim from the round-3 board. If any of these compiles again, the round-3 failure can recur.
  const quoted = [
    "Legible without network access or motion.",
    "Deterministic from seed ASA-882D8607, no network calls, no hidden motion.",
    "Tilt follows the pointer within a bounded arc and settles to one frame when motion is reduced.",
    "A deterministic local composition for distributed systems.",
    "Regenerate this local field from the next deterministic seed.",
  ];
  for (const copy of quoted) {
    const result = compile(sceneNode({ description: copy }));
    assert.ok(codes(result).includes("V7_CONTENT_HARNESS_LEAK"), `not refused: ${copy}`);
    assert.equal(result.ok, false, `compiled anyway: ${copy}`);
  }
});

test("the leak is caught wherever copy lives, not only in one prop", () => {
  // Reviewer-a found it in a chapter title and reviewer-b in a heading; scanning one prop would miss it.
  const inHeading = compile(sceneNode({ heading: "Rendered without network access" }));
  assert.ok(codes(inHeading).includes("V7_CONTENT_HARNESS_LEAK"));
  const inChapter = compile(sceneNode({
    chapters: [{ label: "01", title: "Origin" }, { label: "02", title: "Seed ASA-4826BEDE" }],
  }));
  assert.ok(codes(inChapter).includes("V7_CONTENT_HARNESS_LEAK"), "a nested array prop escaped the scan");
});

test("a scene is not refused for carrying its own seed", () => {
  // `seed` is the reproducibility handle and reaches the DOM as an attribute, never as text. Scanning it
  // would refuse every scene ever authored — the gate would be unusable rather than strict.
  const result = compile(sceneNode({}));
  assert.equal(codes(result).filter((c) => c === "V7_CONTENT_HARNESS_LEAK").length, 0);
  assert.equal(result.ok, true, result.diagnostics.map((d) => d.message).join("; "));
});

test("a financial seed round is still legitimate product copy", () => {
  // The one bare word in the pattern is `seed`, so the non-harness senses must survive. A gate that
  // refuses a startup's own funding announcement would be traded away by the next author who hits it.
  for (const copy of [
    "Three views of the metrics that closed our seed round.",
    "Built by a team of four since seed funding.",
  ]) {
    const result = compile(sceneNode({ description: copy }));
    assert.equal(codes(result).filter((c) => c === "V7_CONTENT_HARNESS_LEAK").length, 0, `false positive: ${copy}`);
  }
});

test("the seed's own scene passes the gate it introduced", () => {
  // The regression that matters most: the engine must not ship copy its own compiler refuses.
  const plan = createFallbackIntentPlan(PROMPT);
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      for (const pageKind of ["marketing", "editorial"] as const) {
        const node = createRegisterSceneField(register.id, pageKind, plan);
        const props = JSON.stringify({ ...node.props, seed: undefined });
        assert.doesNotMatch(props, /ASA-[0-9A-F]{4,}/i, `${register.id}/${pageKind} names a seed in copy`);
        assert.doesNotMatch(props, /without network access|no hidden motion|local composition|deterministic/i,
          `${register.id}/${pageKind} still describes the renderer`);
      }
    }
  }
});

test("no seed identifier survives into the rendered page's visible text", () => {
  // The end of the chain. The gate gets props; this asserts the renderer does not reintroduce the chip.
  const archetype = getArchetype(SCENE_HOME.archetypeId)!;
  const ds = resolveDesignSystem(archetype, { id: "ds_harness_leak", prompt: PROMPT });
  const compiled = compile(sceneNode({}));
  assert.equal(compiled.ok, true);
  const rendered = renderCompiledPage(compiled.page!, ds, []);
  // Provenance stays machine-readable...
  assert.match(rendered.body, /data-asa-scene-seed="ASA-882D8607"/);
  // ...and appears nowhere a reader or a screen reader would encounter it.
  const visible = rendered.body.replace(/<[^>]*>/g, " ");
  assert.doesNotMatch(visible, /ASA-882D8607/, "the seed is rendered as visible text");
  assert.doesNotMatch(visible, /Deterministic scene/, "the harness eyebrow is still rendered");
});

test("no seeded in-page link points at an anchor the renderer never emits", () => {
  // Three of four round-4 authors found and repaired the same dead `#overview` link by hand. No gate
  // inspects hrefs, so it shipped in the nav AND the footer of every seeded page in every family.
  // The anchor set is read back out of the rendered HTML rather than listed here, so a component that
  // stops emitting its id fails this test instead of quietly re-creating the same dangling link.
  // EVERY register, not only each archetype's default: the standalone flow picks its register by
  // prompt affinity, and the first live run found a technical-blueprint register whose seed nav
  // promised "#field" while the section rendered under another id — invisible to a default-register
  // sweep, fatal to the run that rolled it.
  const plan = createFallbackIntentPlan(PROMPT);
  let checked = 0;
  const offences: string[] = [];
  for (const profile of ARCHETYPE_PROFILES) {
    const archetype = getArchetype(profile.archetypeId);
    if (!archetype) continue;
    for (const register of profile.registers) {
      for (const pageKind of ["marketing", "editorial"] as const) {
        const identity = { archetypeId: profile.archetypeId, designSystemId: `ds_anchor_${register.id}`, version: 1 } as const;
        const document = createPageSeedDocument({ ...plan, pageKind }, identity, resolveStyleCommitment(register));
        const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
        if (!compiled.ok || !compiled.page) continue;
        const ds = resolveDesignSystem(archetype, { id: identity.designSystemId, prompt: PROMPT });
        const body = renderCompiledPage(compiled.page, ds, []).body;
        const emitted = new Set([...body.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]!));
        for (const [, href] of body.matchAll(/href="#([^"]+)"/g)) {
          if (!emitted.has(href!)) offences.push(`${register.id}/${pageKind} links to #${href}, which the page never emits`);
          checked += 1;
        }
      }
    }
  }
  assert.deepEqual([...new Set(offences)], [], offences.join("\n"));
  assert.ok(checked > 0, "no in-page links were checked at all");
});

test("round 10's paraphrase class is refused; the product copy it must not catch still compiles", () => {
  // Verbatim from the round-10 board: authors re-derived seed-speak in their own words after the
  // literal phrases were gated. Quoted by reviewer-b across three cells.
  for (const copy of [
    "Drawn from one fixed identifier so it returns the same way on every visit.",
    "The planes redraw the same way on every visit.",
    "Generated material plate — first pour, page palette.",
  ]) {
    const result = compile(sceneNode({ description: copy }));
    assert.ok(codes(result).includes("V7_CONTENT_HARNESS_LEAK"), `not refused: ${copy}`);
  }
  // The narrowness contract: each pattern is verb- or noun-anchored so ordinary business copy
  // near the same words keeps compiling. If one of these starts failing, the pattern grew too wide.
  for (const copy of [
    "The lamp returns to the bench for repair on every visit.",
    "Every lamp leaves the workshop the same way: inspected by hand.",
    "Returns are accepted on every visit to the atelier.",
    "Power generated across the field feeds the plant floor.",
  ]) {
    const result = compile(sceneNode({ description: copy }));
    assert.equal(codes(result).filter((c) => c === "V7_CONTENT_HARNESS_LEAK").length, 0, `false positive: ${copy}`);
  }
});

test("engine prose never teaches the vocabulary the gate refuses", () => {
  // Round 10's root cause was upstream of the authors: the dimensional-chrome profile preferred
  // "seed identifiers" in its voice, its signature move demanded a field "redrawing identically
  // from its stable seed", and the lumen manifest described assets as "Generated, deterministic".
  // Authors paraphrased what the engine taught, and the gate refused their paraphrases. So the
  // teaching material itself is held to the stricter bar. generative-procedural is exempt where
  // its subject matter IS generative art; literal-seed idioms (seed packets, seed rounds) stay.
  const ENGINE_PROSE_PROVENANCE = /\bseed(?:s|ed)?\b|\bdeterministic\b|\breproducib\w+\b|\bregenerat\w+\b|\bredraws? (?:identically|the same)\b|\bwithout network\b|\blocal composition\b/i;
  const literalSeedIdioms = /seed[- ]packets?|seed (?:round|funding|stage)/gi;
  const offences: string[] = [];
  const scan = (owner: string, value: unknown): void => {
    if (typeof value === "string") {
      const match = value.replace(literalSeedIdioms, "").match(ENGINE_PROSE_PROVENANCE);
      if (match) offences.push(`${owner}: "${match[0]}" in "${value.slice(0, 80)}"`);
    } else if (Array.isArray(value)) value.forEach((item) => scan(owner, item));
  };
  for (const profile of ARCHETYPE_PROFILES) {
    if (profile.archetypeId === "generative-procedural") continue;
    scan(`${profile.archetypeId}/description`, profile.description);
    scan(`${profile.archetypeId}/forbiddenTreatments`, profile.constraints.forbiddenTreatments);
    scan(`${profile.archetypeId}/voice.tone`, profile.voice.tone);
    scan(`${profile.archetypeId}/voice.prefer`, profile.voice.prefer);
    // voice.avoid is exempt: naming a failure in a negative instruction is how it is prevented.
    for (const move of profile.artistry.signatureMoves) scan(`${profile.archetypeId}/${move.id}`, move.description);
    scan(`${profile.archetypeId}/verifierRubric`, profile.verifierRubric);
    for (const register of profile.registers) {
      scan(`${register.id}/description`, register.description);
      scan(`${register.id}/signatureMoves`, register.artistry.signatureMoves.map((move) => move.description));
      scan(`${register.id}/verifierRubric`, register.verifierRubric);
    }
  }
  assert.deepEqual(offences, [], `engine prose teaches provenance vocabulary:\n${offences.join("\n")}`);
});

test("interactionHint may state reduced-motion behavior; body copy still may not", () => {
  // Two rounds of authors independently wrote "motion is reduced" in the hint — the prop whose whole
  // job is interaction and accessibility semantics — and were rejected for narrating the renderer.
  // They were right. Provenance language stays forbidden everywhere, including the hint.
  const hint = compile(sceneNode({
    interactionHint: "The light tilts with the pointer and settles to one still frame when motion is reduced.",
  }));
  assert.equal(codes(hint).filter((code) => code === "V7_CONTENT_HARNESS_LEAK").length, 0,
    hint.diagnostics.map((d) => d.message).join("; "));

  const body = compile(sceneNode({
    description: "The field holds one still frame when motion is reduced.",
  }));
  assert.ok(codes(body).includes("V7_CONTENT_HARNESS_LEAK"), "motion narration in body copy must stay a leak");

  const seedHint = compile(sceneNode({
    interactionHint: "Drawn from a stable seed, the field returns identically.",
  }));
  assert.ok(codes(seedHint).includes("V7_CONTENT_HARNESS_LEAK"), "seed language in the hint must stay a leak");
});
