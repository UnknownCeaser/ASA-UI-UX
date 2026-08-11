/**
 * no-op-variant ratchet — a declared variant must be interpreted somewhere, or it is a constant
 * masquerading as an axis.
 *
 * The variant pipeline is wired at both ends: the catalog declares them, registers select them,
 * setVariant makes them reachable, and the renderer stamps every node with `is-<variant>` and
 * `data-asa-variant`. Interpretation is the middle that keeps not landing — the Navbar shipped three
 * declared variants that no stylesheet and no renderer branch ever read, so every page's nav was
 * identical whatever the register chose. At pinning time 35 of 68 non-default variants are dead.
 *
 * This is a RATCHET, not an aspiration: the pin is the exact dead set. Declaring a new variant
 * without interpreting it fails (an addition); interpreting a pinned one fails until it is removed
 * from the pin (so the debt only shrinks). Liveness = component-scoped CSS (`.asa-v7-<c>.is-<v>`,
 * `.asa-v7-<c>[data-asa-variant=<v>]`, `.asa-v7-<c>-<v>`), a renderer branch inside the component's
 * case, or a scene program in the runtime.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { COMPONENT_DEFINITIONS } from "./catalog.js";
import { V7_MARK_AXES, V7_MARK_VOCABULARY } from "./marks.js";
import { expandScrollPreset } from "./choreography.js";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { createPageSeedDocument } from "./seed.js";
import { createFallbackIntentPlan } from "./intent.js";
import { resolveStyleCommitment } from "./registers.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";

/** The debt reached zero on 2026-07-28; the ratchet stays so a new dead variant fails immediately. */
const KNOWN_DEAD: readonly string[] = [];

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");

test("every non-default variant is interpreted, except the pinned debt", () => {
  const renderer = read("./renderer-preact.ts");
  const expansion = read("./register-expression-expansion.ts");
  const runtime = read("./runtime-preact.ts");
  const css = `${renderer}\n${expansion}`;
  const caseParts = renderer.split(/case "([A-Za-z]+)":/);
  const blocks = new Map<string, string>();
  for (let i = 1; i < caseParts.length; i += 2) blocks.set(caseParts[i]!, caseParts[i + 1]!);

  const dead: string[] = [];
  for (const def of COMPONENT_DEFINITIONS) {
    const cls = `asa-v7-${def.name.toLowerCase()}`;
    const block = blocks.get(def.name) ?? "";
    for (const variant of def.variants ?? []) {
      if (variant.id === def.defaultVariant) continue;
      const live =
        css.includes(`${cls}.is-${variant.id}`) ||
        css.includes(`${cls}[data-asa-variant=${variant.id}`) ||
        css.includes(`${cls}[data-asa-variant="${variant.id}`) ||
        css.includes(`${cls}-${variant.id}`) ||
        block.includes(`variant === "${variant.id}"`) ||
        renderer.includes(`case "${variant.id}":`) ||
        runtime.includes(`"${variant.id}"`);
      if (!live) dead.push(`${def.name}/${variant.id}`);
    }
  }

  const added = dead.filter((entry) => !KNOWN_DEAD.includes(entry));
  const revived = KNOWN_DEAD.filter((entry) => !dead.includes(entry));
  assert.deepEqual(added, [], `new no-op variant(s) declared without interpretation: ${added.join(", ")}`);
  assert.deepEqual(revived, [], `now interpreted — remove from KNOWN_DEAD so the ratchet holds: ${revived.join(", ")}`);
});

const PROMPT = "Create a marketing site for Trace North, an observability platform for engineering teams.";

/** The rendered `<nav>` of a real register's marketing seed, plus the variant that register chose. */
function seededNav(wantVariant: (variant: string | undefined) => boolean): { nav: string; variant: string | undefined } | undefined {
  for (const profile of ARCHETYPE_PROFILES) {
    for (const register of profile.registers) {
      let document;
      try {
        document = createPageSeedDocument(
          createFallbackIntentPlan(PROMPT),
          { archetypeId: profile.archetypeId, designSystemId: `ds_variant_integrity_${register.id}`, version: 1 },
          resolveStyleCommitment(register),
        );
      } catch {
        continue;
      }
      const variant = document.nodes.find((node) => node.component === "Navbar")?.variant;
      if (!wantVariant(variant)) continue;
      const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
      if (!compiled.ok) continue;
      const ds = resolveDesignSystem(getArchetype(profile.archetypeId)!, { id: `ds_variant_integrity_${register.id}`, prompt: PROMPT });
      const { html } = renderCompiledPage(compiled.page!, ds);
      const nav = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
      if (nav.length > 0) return { nav, variant };
    }
  }
  return undefined;
}

test("nav index numbering belongs to dense-index, not to every page", () => {
  const dense = seededNav((variant) => variant === "dense-index");
  const other = seededNav((variant) => variant !== "dense-index");
  assert.ok(dense, "no register seeds a dense-index Navbar");
  assert.ok(other, "no register seeds a non-dense-index Navbar");
  assert.match(dense!.nav, /aria-hidden="true">01</);
  assert.doesNotMatch(other!.nav, /aria-hidden="true">01</);
});

/**
 * The same ratchet, extended to marks (layer 3). A mark axis is only an axis if every value it
 * admits is interpreted somewhere: the base sheet must give the value its structural meaning, and
 * the family sheet must accent at least three families per axis, or the "register interprets it"
 * claim is empty. `none` is excluded — it IS the absence of the mark.
 */
test("every mark value is interpreted in the base sheet, and every axis by at least three families", () => {
  const base = read("./renderer-preact.ts");
  const expansion = read("./register-expression-expansion.ts");

  // `scroll` is the one axis whose interpretation is not CSS: it expands into choreography steps, and
  // the runtime applies those as compositor properties. Its ratchet is the expansion itself, below.
  const cssAxes = V7_MARK_AXES.filter((axis) => axis !== "scroll");
  const uninterpreted: string[] = [];
  for (const axis of cssAxes) {
    for (const value of V7_MARK_VOCABULARY[axis]) {
      if (value === "none") continue;
      if (!base.includes(`[data-asa-${axis}=${value}]`)) uninterpreted.push(`${axis}/${value}`);
    }
  }
  assert.deepEqual(uninterpreted, [], `mark value(s) declared without a base meaning: ${uninterpreted.join(", ")}`);

  for (const axis of cssAxes) {
    const families = new Set(
      [...expansion.matchAll(new RegExp(String.raw`data-asa-archetype=([a-z-]+)\][^\n]*data-asa-${axis}=`, "g"))]
        .map((match) => match[1]!),
    );
    assert.ok(families.size >= 3, `mark axis "${axis}" is interpreted by only ${families.size} famil(ies): ${[...families].join(", ")}`);
  }

  // Every scroll preset must expand into at least one step that a register could actually run, or it
  // is a declared value the engine silently ignores — the same defect the CSS half of this ratchet
  // exists to catch.
  for (const preset of V7_MARK_VOCABULARY.scroll) {
    // Parallax is differential motion between planes, so its precondition is a staged depth to be a
    // plane OF. Supplying one keeps this ratchet asking its real question — "does every declared value
    // reach the runtime?" — rather than asserting that a preset works with its inputs withheld. The
    // unstaged case is not silently ignored either: the compiler refuses it, pinned in choreography.test.ts.
    const steps = expandScrollPreset("probe_node", preset as never,
      preset === "parallax" ? { plane: 2, planes: 2, depth: "deep" } : undefined);
    if (preset === "none") {
      assert.deepEqual(steps, [], "\"none\" is the absence of the preset and must expand to nothing");
      continue;
    }
    assert.ok(steps.length > 0, `scroll preset "${preset}" expands to no steps`);
    assert.ok(steps.every((step) => step.target === "probe_node"), "an expanded step must target the marked node");
    // The rest pose is the end of the timeline, so a preset may never rest a section invisible.
    const opacity = steps.find((step) => step.property === "opacity");
    if (opacity) assert.equal(opacity.to, 1, `scroll preset "${preset}" must rest fully visible`);
  }
});

test("marks are refused when the component, the spine position, or the register forbids them", () => {
  const profile = ARCHETYPE_PROFILES.find((item) => item.archetypeId === "dimensional-chrome")!;
  const register = profile.registers.find((item) => item.id === "fog-observatory")!;
  const plan = createFallbackIntentPlan(PROMPT);
  const archetype = getArchetype("dimensional-chrome")!;
  const ds = resolveDesignSystem(archetype, { id: "ds_marks", prompt: PROMPT });
  const build = () => createPageSeedDocument(plan, { archetypeId: "dimensional-chrome", designSystemId: ds.meta.id, version: 1 }, resolveStyleCommitment(register));

  // fog-observatory is ornament "none" and density "dense": no brackets, no widening void.
  assert.deepEqual(register.allowedMarks.edge, ["none", "hairline", "ruled"]);
  assert.ok(!register.allowedMarks.seam.includes("void"));

  const forbidden = build();
  forbidden.nodes[0]!.marks = { edge: "bracket" };
  const forbiddenResult = compilePageDocument(forbidden);
  assert.equal(forbiddenResult.ok, false);
  assert.ok(forbiddenResult.diagnostics.some((item) => item.code === "V7_MARK_REGISTER_FORBIDS"));

  // Out-of-vocabulary values are caught by the schema first — the outer gate — and by
  // validateNodeMarks for any caller that reaches the compiler with a hand-built document.
  const bogus = build();
  bogus.nodes[0]!.marks = { edge: "gilded" as never };
  const bogusDiagnostics = compilePageDocument(bogus).diagnostics;
  assert.ok(
    bogusDiagnostics.some((item) => item.code === "V7_MARK_INVALID"
      || (item.code === "V7_SCHEMA_INVALID" && item.path === "/nodes/0/marks/edge")),
    JSON.stringify(bogusDiagnostics.slice(0, 3)),
  );

  // A seam is a joint between spine sections, so a slot child cannot own one.
  const nested = build();
  const withSlots = nested.nodes.find((node) => Object.values(node.slots ?? {}).some((kids) => kids.length > 0));
  if (withSlots) {
    const child = Object.values(withSlots.slots!).flat()[0]!;
    child.marks = { seam: "rule" };
    assert.ok(compilePageDocument(nested).diagnostics.some((item) => item.code === "V7_MARK_NOT_TOP_LEVEL"));
  }

  // An admitted mark compiles, travels to the renderer, and reaches the DOM as one attribute.
  const good = build();
  good.nodes[0]!.marks = { edge: "hairline", emphasis: "strong", seam: "none" };
  const ok = compilePageDocument(good);
  assert.equal(ok.ok, true, JSON.stringify(ok.diagnostics));
  assert.deepEqual(ok.page!.nodes[0]!.marks, { edge: "hairline", emphasis: "strong" }, "an explicit \"none\" must not travel");
  const html = renderCompiledPage(ok.page!, ds, []).html;
  assert.match(html, /data-asa-edge="hairline"/);
  assert.match(html, /data-asa-emphasis="strong"/);
  // The attribute form only — the stylesheet legitimately carries `[data-asa-seam=rule]` selectors.
  assert.doesNotMatch(html, /data-asa-seam="/);
});
