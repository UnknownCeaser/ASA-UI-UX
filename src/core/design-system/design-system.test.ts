/**
 * ASA V5 DesignSystem — resolve + DTCG projection. Run: `node --test src/core/design-system`.
 *
 * Proves: every archetype resolves into a complete, deterministic DesignSystem; the stance→token
 * bridge is exact; the prompt threads through; and toDtcg is a faithful, spec-shaped projection of
 * the bespoke tree (the "bespoke now, DTCG export as a later projection" decision, demonstrated).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCHETYPES, getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "./resolve.js";
import { toDtcg } from "./dtcg.js";
import { flattenToCss, toCssVars, getToken, tokenPaths } from "./project.js";
import { validateDesignSystem } from "./validate.js";
import { TOKEN_KINDS } from "./types.js";
import type { DesignSystem } from "./types.js";
import { COLOR_BY_MOOD, TYPE_BY_STANCE, LAYOUT_BY_STANCE } from "./tables.js";

const KINDS = new Set<string>(TOKEN_KINDS);

test("every archetype resolves into a complete, well-formed DesignSystem", () => {
  for (const a of ARCHETYPES) {
    const ds = resolveDesignSystem(a);
    assert.equal(ds.meta.archetypeId, a.id);
    assert.equal(ds.meta.version, 1);
    assert.ok(ds.brief.startsWith(`# ${a.name}`), `brief should headline ${a.name}`);
    assert.ok(ds.brief.includes(a.colorMood), "brief should name the mood");
    // All six token groups present.
    for (const g of ["color", "typography", "space", "radius", "motion", "grid"] as const) {
      assert.ok(ds.tokens[g], `missing token group ${g} for ${a.id}`);
    }
    // A few representative leaves are real tokens.
    assert.equal(ds.tokens.color.bg.kind, "color");
    assert.equal(ds.tokens.typography.scale["4xl"].kind, "dimension");
    assert.equal(ds.tokens.grid.columns.kind, "number");
    assert.deepEqual(ds.assets, {});
  }
});

test("resolve is deterministic (same archetype → deep-equal DesignSystem)", () => {
  const a = ARCHETYPES[0]!;
  assert.deepEqual(resolveDesignSystem(a, { prompt: "x" }), resolveDesignSystem(a, { prompt: "x" }));
});

test("the stance → token bridge is exact (the whole point of resolve)", () => {
  for (const a of ARCHETYPES) {
    const ds = resolveDesignSystem(a);
    // Default resolve (no paletteVariant) → the mood family's canonical member (index 0).
    assert.equal(ds.tokens.color.bg.hex, COLOR_BY_MOOD[a.colorMood][0].bg, `${a.id} bg`);
    assert.equal(ds.tokens.color.accent.hex, COLOR_BY_MOOD[a.colorMood][0].accent, `${a.id} accent`);
    assert.deepEqual(ds.tokens.typography.displayFamily.family, TYPE_BY_STANCE[a.typographyStance].display);
    assert.equal(ds.tokens.grid.columns.value, LAYOUT_BY_STANCE[a.layoutStance].columns);
    assert.equal(ds.tokens.radius.md.value, LAYOUT_BY_STANCE[a.layoutStance].radius.md);
  }
});

test("palette families: paletteVariant selects an on-mood member, wraps modulo, and stays valid hex", () => {
  const HEX = /^#[0-9a-f]{6}$/;
  for (const a of ARCHETYPES) {
    const family = COLOR_BY_MOOD[a.colorMood];
    assert.ok(family.length >= 1, `${a.colorMood} family non-empty`);
    // Index 0 is the canonical member and matches an unseeded resolve.
    assert.equal(resolveDesignSystem(a, { paletteVariant: 0 }).tokens.color.accent.hex, family[0].accent, `${a.id} v0=canonical`);
    // Every declared member is reachable and is a well-formed 6-digit hex on all five roles.
    for (let i = 0; i < family.length; i++) {
      const pal = family[i]!;
      for (const role of ["bg", "fg", "accent", "muted", "surface"] as const) {
        assert.match(pal[role], HEX, `${a.colorMood}[${i}].${role} is 6-digit hex`);
      }
      assert.equal(resolveDesignSystem(a, { paletteVariant: i }).tokens.color.accent.hex, pal.accent, `${a.id} v${i} accent`);
    }
    // Wrap: paletteVariant === family.length lands back on index 0; negative wraps too.
    assert.equal(resolveDesignSystem(a, { paletteVariant: family.length }).tokens.color.accent.hex, family[0].accent, `${a.id} wraps`);
    assert.equal(resolveDesignSystem(a, { paletteVariant: -1 }).tokens.color.accent.hex, family[family.length - 1]!.accent, `${a.id} -1 wraps`);
  }
});

test("palette families give a multi-member mood genuinely different accents across variants", () => {
  // The whole point: two takes on the same archetype should not reuse the identical palette.
  const multi = ARCHETYPES.find((a) => COLOR_BY_MOOD[a.colorMood].length > 1)!;
  const v0 = resolveDesignSystem(multi, { paletteVariant: 0 }).tokens.color.accent.hex;
  const v1 = resolveDesignSystem(multi, { paletteVariant: 1 }).tokens.color.accent.hex;
  assert.notEqual(v0, v1, `${multi.colorMood} v0 and v1 accents differ`);
});

test("the prompt threads into meta + brief, and is omitted (not undefined) when absent", () => {
  const a = ARCHETYPES[0]!;
  const withP = resolveDesignSystem(a, { prompt: "a calm fintech landing" });
  assert.equal(withP.meta.prompt, "a calm fintech landing");
  assert.ok(withP.brief.includes("a calm fintech landing"));
  const without = resolveDesignSystem(a);
  assert.ok(!("prompt" in without.meta), "meta.prompt must be ABSENT, not undefined, when no prompt");
});

test("custom id/name override the archetype defaults", () => {
  const a = ARCHETYPES[0]!;
  const ds = resolveDesignSystem(a, { id: "vibe-7", name: "Aurora" });
  assert.equal(ds.meta.id, "vibe-7");
  assert.equal(ds.meta.name, "Aurora");
  assert.equal(ds.meta.archetypeId, a.id); // provenance preserved
});

// ─── DTCG projection ──────────────────────────────────────────────────────────────────────────

/** Walk a DTCG tree, collecting token leaves (objects with `$type`). Skips `$`-reserved keys. */
function collectDtcgTokens(node: unknown, acc: Array<{ $type: unknown; $value: unknown }>): void {
  if (node && typeof node === "object") {
    if ("$type" in node) {
      acc.push(node as { $type: unknown; $value: unknown });
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith("$")) continue;
      collectDtcgTokens(v, acc);
    }
  }
}

test("toDtcg projects every leaf to a valid DTCG token and preserves group structure", () => {
  const ds = resolveDesignSystem(getArchetype("editorial-kinetic")!);
  const doc = toDtcg(ds);

  // Group structure mirrors the bespoke tree.
  for (const g of ["color", "typography", "space", "radius", "motion", "grid"]) {
    assert.ok(g in doc, `DTCG doc missing group ${g}`);
  }
  // Provenance extension is present.
  const ext = (doc.$extensions as Record<string, { archetypeId: string }>)["com.asa.designSystem"]!;
  assert.equal(ext.archetypeId, "editorial-kinetic");

  // Every token leaf has a known $type and a defined $value.
  const tokens: Array<{ $type: unknown; $value: unknown }> = [];
  collectDtcgTokens(doc, tokens);
  assert.ok(tokens.length >= 20, `expected many tokens, got ${tokens.length}`);
  for (const t of tokens) {
    assert.ok(KINDS.has(t.$type as string), `bad $type ${String(t.$type)}`);
    assert.notEqual(t.$value, undefined);
  }
});

test("DTCG $value shapes match the spec for each token kind", () => {
  const ds = resolveDesignSystem(getArchetype("brutalist-maximalist")!);
  const doc = toDtcg(ds) as Record<string, Record<string, { $type: string; $value: unknown }>>;

  // color → hex string
  assert.equal(doc.color!.accent!.$type, "color");
  assert.equal(doc.color!.accent!.$value, ds.tokens.color.accent.hex);
  // dimension → { value, unit }
  assert.deepEqual(doc.space!.md!.$value, { value: ds.tokens.space.md.value, unit: "px" });
  // number → number
  assert.equal(doc.grid!.columns!.$value, ds.tokens.grid.columns.value);
  // fontFamily → string[]
  assert.deepEqual(doc.typography!.displayFamily!.$value, ds.tokens.typography.displayFamily.family);

  // cubicBezier → 4-tuple (nested one level under motion)
  const motion = (doc as unknown as { motion: Record<string, { $type: string; $value: unknown }> }).motion;
  assert.equal(motion.easeStandard!.$type, "cubicBezier");
  assert.deepEqual(motion.easeStandard!.$value, ds.tokens.motion.easeStandard.value);
});

test("toDtcg fails LOUD on a malformed token-tree leaf (no silent {} / TypeError)", () => {
  const ds = resolveDesignSystem(ARCHETYPES[0]!);
  const withNull = { ...ds, tokens: { ...ds.tokens, color: { ...ds.tokens.color, bg: null } } } as unknown as DesignSystem;
  assert.throws(() => toDtcg(withNull), /neither a token nor a group/);
});

// ─── Projections for ASA's own consumption (flat / CSS vars) + token addressing ────────────────

test("flattenToCss / getToken / tokenPaths expose the canonical dot-path token vocabulary", () => {
  const ds = resolveDesignSystem(getArchetype("editorial-kinetic")!);
  const flat = flattenToCss(ds);

  assert.equal(flat["color.accent"], ds.tokens.color.accent.hex);
  assert.equal(flat["space.md"], "16px"); // dimension → "<value><unit>"
  assert.equal(flat["motion.easeStandard"], "cubic-bezier(0.2, 0, 0, 1)");
  // fontFamily → CSS stack, spaced names quoted.
  assert.equal(flat["typography.displayFamily"], '"Playfair Display", Georgia, serif');

  // getToken round-trips a path back to its Token; unknown path → undefined.
  assert.equal(getToken(ds, "color.accent")?.kind, "color");
  assert.equal(getToken(ds, "typography.scale.4xl")?.kind, "dimension");
  assert.equal(getToken(ds, "color.nope"), undefined);

  const paths = tokenPaths(ds);
  for (const p of ["color.bg", "typography.displayFamily", "typography.scale.4xl", "grid.columns"]) {
    assert.ok(paths.includes(p), `tokenPaths missing ${p}`);
  }
  // Every path resolves and every leaf is flattened (the vocabulary is complete + consistent).
  assert.equal(paths.length, Object.keys(flat).length);
});

test("toCssVars emits one custom property per token, optionally scoped", () => {
  const ds = resolveDesignSystem(getArchetype("y2k-vaporwave")!);
  const block = toCssVars(ds, { selector: ":root" });
  assert.ok(block.startsWith(":root {\n"));
  assert.ok(block.includes(`--asa-color-accent: ${ds.tokens.color.accent.hex};`));
  assert.ok(block.includes("--asa-space-md: 16px;"));
  assert.ok(block.includes("--asa-typography-scale-4xl:"));
});

// ─── Validation seam ───────────────────────────────────────────────────────────────────────────

test("validateDesignSystem passes the curated resolver output for every archetype", () => {
  for (const a of ARCHETYPES) {
    const v = validateDesignSystem(resolveDesignSystem(a));
    assert.ok(v.ok, `${a.id} failed validation: ${v.errors.join("; ")}`);
  }
});

test("validateDesignSystem catches malformed token values with a located error", () => {
  const ds = resolveDesignSystem(ARCHETYPES[0]!);
  const corrupt = (mut: (d: DesignSystem) => void): DesignSystem => {
    const d = structuredClone(ds);
    mut(d);
    return d;
  };
  const badHex = validateDesignSystem(corrupt((d) => { d.tokens.color.bg.hex = "not-a-hex"; }));
  assert.ok(!badHex.ok && badHex.errors.some((e) => e.startsWith("color.bg")));

  const badWeight = validateDesignSystem(corrupt((d) => { d.tokens.typography.weightBold.weight = 99999; }));
  assert.ok(!badWeight.ok && badWeight.errors.some((e) => e.includes("weightBold")));

  const badBezier = validateDesignSystem(corrupt((d) => { d.tokens.motion.easeStandard.value = [5, 0, 2, 1]; }));
  assert.ok(!badBezier.ok && badBezier.errors.some((e) => e.includes("easeStandard")));

  const badDim = validateDesignSystem(corrupt((d) => { d.tokens.space.md.value = -4; }));
  assert.ok(!badDim.ok && badDim.errors.some((e) => e.startsWith("space.md")));
});

// ─── Brief is not a markdown/prompt-injection surface ──────────────────────────────────────────

test("a hostile prompt can't inject markdown structure into the brief", () => {
  const inj = "make it pop\n# Pwned\n```js\nalert(1)\n```\n## Fake Section";
  const ds = resolveDesignSystem(ARCHETYPES[0]!, { prompt: inj });
  const linesArr = ds.brief.split("\n");
  // Exactly one H1 (the real title); the injected "# Pwned" was collapsed inline, not a heading line.
  assert.equal(linesArr.filter((l) => l.startsWith("# ")).length, 1);
  // No injected fence line survives.
  assert.ok(!linesArr.some((l) => l.trim().startsWith("```")));
  // The text is preserved (as data on the prompt line), just neutralized structurally.
  assert.ok(ds.brief.includes("# Pwned"));
  assert.ok(linesArr.some((l) => l.startsWith("**Prompt:**") && l.includes("Pwned")));
});
