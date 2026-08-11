/**
 * The capability-parity ratchet — the class-level fix for "every round finds an engine defect".
 *
 * r9 found an ordering defect, r10 a scrim defect, r11 three at once: Diagram missing from the mark
 * table, SVG text invisible to the glyph gate, and a caption rule fighting a reflow rule. The
 * pattern under all of them: a new capability touches several integration surfaces, and nothing
 * enforced that a component's author decided each one. The surfaces failed open, one board at a
 * time.
 *
 * This table is those decisions, written down. Every catalog component has a row; every row is an
 * explicit choice, cross-checked against the real tables where one exists. Adding a component
 * without deciding its surfaces is now a test failure instead of a blinded-review finding — the
 * KNOWN_DEAD ratchet idiom, pointed at capability integration.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ALL_COMPONENTS, V7_COMPONENT_CATALOG } from "./catalog.js";
import { COMPONENT_MARK_SUPPORT } from "./marks.js";
import { ARTIFACT_PAYLOAD } from "./compiler.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { marketingFixture } from "./fixtures.js";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { applyAuthoringOperation } from "./authoring-operations.js";

interface SurfaceDecisions {
  /** Where the component's text lives, and therefore which half of the glyph gate reads it. */
  glyphs: "html" | "svg-text" | "no-text";
  /** May a register blueprint seed it, or is pre-filling it structurally dishonest? */
  seed: "seedable" | "never-seeded";
  /** Can it carry an artifact obligation, and at what payload floor? */
  artifact: "evidence" | "not-evidence";
}

const DECISIONS: Readonly<Record<string, SurfaceDecisions>> = {
  Stack: { glyphs: "no-text", seed: "seedable", artifact: "not-evidence" },
  Grid: { glyphs: "no-text", seed: "seedable", artifact: "not-evidence" },
  Field: { glyphs: "no-text", seed: "seedable", artifact: "not-evidence" },
  Heading: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  Text: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  Button: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  Link: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  Image: { glyphs: "no-text", seed: "seedable", artifact: "not-evidence" },
  Navbar: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  Hero: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  FeatureGrid: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  EditorialMasthead: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  StoryIndex: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  ArticleBody: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  CTA: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  Footer: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  MediaSection: { glyphs: "html", seed: "seedable", artifact: "evidence" },
  DataLedger: { glyphs: "html", seed: "seedable", artifact: "evidence" },
  StatBand: { glyphs: "html", seed: "seedable", artifact: "evidence" },
  Gallery: { glyphs: "html", seed: "seedable", artifact: "evidence" },
  Ticker: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  TelemetryRail: { glyphs: "html", seed: "seedable", artifact: "evidence" },
  DataFigure: { glyphs: "html", seed: "seedable", artifact: "evidence" },
  SceneField: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  FlowField: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  SignalFrame: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  DioramaStage: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  InstrumentPanel: { glyphs: "html", seed: "seedable", artifact: "not-evidence" },
  // A plan's geometry cannot be inferred from a brief, so seeding one could only fabricate it —
  // and its words are drawn, which is the glyph-gate half that shipped unguarded on r11.
  Diagram: { glyphs: "svg-text", seed: "never-seeded", artifact: "evidence" },
  // A drawing carries no text at all — that exclusion is deliberate (drawing.ts), so neither half of
  // the glyph gate has anything to read. Never seeded for the same reason as Diagram and a stronger
  // one: a pre-filled picture is a picture the author did not make, which is the exact dishonesty
  // this rung exists to end. Not evidence: a plate makes no claim a brief can hold it to.
  Plate: { glyphs: "no-text", seed: "never-seeded", artifact: "not-evidence" },
  // Decorative by contract (aria-hidden, no text of its own), so no glyph gate reads it — but its
  // <svg> still registers as an occluding surface, which is correct and deliberate. Never seeded:
  // a blueprint seeding a bare icon could only be filler, the exact icon-slop the avoidWhen bans.
  Icon: { glyphs: "no-text", seed: "never-seeded", artifact: "not-evidence" },
};

test("every catalog component has decided every integration surface — no silent defaults", () => {
  const catalog = V7_COMPONENT_CATALOG.list().map((definition) => definition.name).sort();
  assert.deepEqual(
    Object.keys(DECISIONS).sort(),
    catalog,
    "a component exists without a surface-decision row (or a row outlives its component): decide its surfaces here before shipping it",
  );
});

test("the mark-support table is explicit for every component — the Diagram omission cannot recur", () => {
  for (const definition of V7_COMPONENT_CATALOG.list()) {
    assert.ok(
      definition.name in COMPONENT_MARK_SUPPORT,
      `${definition.name} is not in COMPONENT_MARK_SUPPORT; it would fall through to a default its author never chose`,
    );
  }
});

test("artifact decisions match the compiler's payload table exactly", () => {
  const declared = Object.entries(DECISIONS).filter(([, row]) => row.artifact === "evidence").map(([name]) => name).sort();
  assert.deepEqual(Object.keys(ARTIFACT_PAYLOAD).sort(), declared);
});

test("never-seeded components appear in no register blueprint", () => {
  const forbidden = Object.entries(DECISIONS).filter(([, row]) => row.seed === "never-seeded").map(([name]) => name);
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      for (const pageKind of ["marketing", "editorial"] as const) {
        for (const name of forbidden) {
          assert.equal(
            (register.layout.sectionBlueprint[pageKind] ?? []).includes(name),
            false,
            `${register.id}/${pageKind} seeds ${name}, which is declared never-seeded`,
          );
        }
      }
    }
  }
});

test("every register can build every component it might be handed", () => {
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      for (const definition of V7_COMPONENT_CATALOG.list()) {
        // A catalog-granted recipe satisfies this as surely as a register-authored one: the point of
        // the check is that no component is unreachable, not that every register restates its taste.
        // A capability the CATALOG owns — drawing, per docs/ASA_V8_LADDER.md — would otherwise be
        // gated on 96 registers opting in, which hands the register the decision it exists to return
        // to the author. Registers may still narrow it; `defaultRecipe` is only the last fallback.
        assert.ok(
          register.recipes[definition.name] ?? definition.defaultRecipe,
          `${register.id} has no recipe for ${definition.name}, and the catalog grants no default`,
        );
      }
    }
  }
});

/**
 * The NESTING ratchet — the same idiom pointed at the one integration surface the table above
 * missed. ALL_COMPONENTS (the Stack/Grid/Field child allow-list) was hand-maintained with no
 * completeness check, and Diagram was silently absent: not a decision, an omission of exactly the
 * class this file exists to end. Every component now declares its membership explicitly.
 */
const NESTING: Readonly<Record<string, "nestable" | "top-level-only">> = {
  Stack: "nestable",
  Grid: "nestable",
  Field: "nestable",
  Heading: "nestable",
  Text: "nestable",
  Button: "nestable",
  Link: "nestable",
  Icon: "nestable",
  Image: "nestable",
  Navbar: "nestable",
  Hero: "nestable",
  FeatureGrid: "nestable",
  EditorialMasthead: "nestable",
  StoryIndex: "nestable",
  ArticleBody: "nestable",
  CTA: "nestable",
  Footer: "nestable",
  MediaSection: "nestable",
  DataLedger: "nestable",
  StatBand: "nestable",
  Gallery: "nestable",
  Ticker: "nestable",
  TelemetryRail: "nestable",
  DataFigure: "nestable",
  SceneField: "nestable",
  FlowField: "nestable",
  SignalFrame: "nestable",
  DioramaStage: "nestable",
  InstrumentPanel: "nestable",
  // Inherited state, now a documented decision instead of a silent default: Diagram shipped absent
  // from ALL_COMPONENTS and no board has yet needed a nested plan. Revisit deliberately — flipping
  // this row and adding the name to ALL_COMPONENTS is the entire change.
  Diagram: "top-level-only",
  // Nestable on purpose, unlike Diagram: a plate's whole use is to sit INSIDE something — a mark in
  // a hero, a ground in a field, a figure beside prose. Confining it to the spine would leave the
  // author able to make a picture and unable to put it anywhere.
  Plate: "nestable",
};

test("every catalog component has an explicit nesting decision, and the allow-list agrees", () => {
  const catalogNames = V7_COMPONENT_CATALOG.list().map((definition) => definition.name).sort();
  assert.deepEqual(Object.keys(NESTING).sort(), catalogNames, "a component is missing its NESTING row");
  for (const [name, decision] of Object.entries(NESTING)) {
    assert.equal(
      (ALL_COMPONENTS as readonly string[]).includes(name),
      decision === "nestable",
      `${name}: NESTING says ${decision} but ALL_COMPONENTS disagrees`,
    );
  }
});

test("bounded node composition crosses schema, authoring, compiler, and renderer surfaces deterministically", () => {
  const document = marketingFixture();
  const authored = applyAuthoringOperation(document, { type: "setComposition", nodeId: "hero_main", composition: {
    mode: "grid", tracks: [7, 5], gap: "lg", overlap: { z: 2, x: "-sm" }, transform: { rotate: -2, scale: 1.02 },
    clip: "diagonal-end", mask: "fade-end", responsive: { narrow: { mode: "grid", tracks: [1], gap: "sm", transform: { rotate: 0, scale: 1 } } },
  } });
  assert.equal(authored.ok, true);
  const first = compilePageDocument(authored.document!); const second = compilePageDocument(authored.document!);
  assert.equal(first.ok, true); assert.deepEqual(first.page, second.page);
  assert.equal(first.page!.nodes.find((node) => node.id === "hero_main")!.origin.composition, "authored");
  const archetype = getArchetype("swiss-modernist")!;
  const rendered = renderCompiledPage(first.page!, resolveDesignSystem(archetype, { id: document.identity.designSystemId }));
  assert.match(rendered.body, /data-asa-composition="grid"/);
  assert.match(rendered.css, /#hero_main\{display:grid;grid-template-columns:7fr 5fr/);
  assert.match(rendered.css, /@media\(max-width:760px\)\{#hero_main\{display:grid;grid-template-columns:1fr/);

  const invalid = structuredClone(document);
  invalid.nodes[1]!.composition = { mode: "grid", tracks: [12, 12, 1] };
  const refused = compilePageDocument(invalid);
  assert.equal(refused.ok, false);
  assert.ok(refused.diagnostics.some((diagnostic) => diagnostic.code === "V7_COMPOSITION_INVALID"));
});
