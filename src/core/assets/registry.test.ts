import { test } from "node:test";
import assert from "node:assert/strict";
import { ASSET_GENERATORS, assetGenerator, type ReprojectContext, type AssetTool } from "./registry.js";

// A base context = a colour-only edit that everything consumes; override per case.
function ctx(over: Partial<ReprojectContext> = {}): ReprojectContext {
  return {
    colorEdits: [{ key: "accent", oldHex: "#111111", newHex: "#00ff00" }],
    editedColorPaths: ["color.accent"],
    hasColorEdit: true,
    typeOrIllustrationChanged: false,
    motionChanged: false,
    ...over,
  };
}

// A Sanji/Picasso IR whose 'accent' palette entry matches the edit's key → recolorable.
const VECTOR_IR = JSON.stringify({
  size: 512,
  palette: { accent: { kind: "hex", value: "#111111" } },
  root: { kind: "group", id: "r", children: [] },
});

test("registry maps every tool to a generator tagged with that tool", () => {
  for (const tool of ["sanji", "picasso", "scopper", "ascii"] as AssetTool[]) {
    assert.equal(ASSET_GENERATORS[tool].tool, tool);
    assert.equal(assetGenerator(tool), ASSET_GENERATORS[tool]);
  }
});

// ─── vector tools (sanji / picasso): colour-only → deterministic recolor ────────
test("vector: a consumed colour edit with a matching palette recolors deterministically", () => {
  for (const tool of ["sanji", "picasso"] as const) {
    const out = assetGenerator(tool).reproject({ source: VECTOR_IR, tokensConsumed: ["color.accent"] }, ctx());
    assert.equal(out.status, "recolor");
    assert.ok(out.status === "recolor" && out.source.includes("#00ff00"), "remapped IR carries the new hex");
  }
});

test("vector: a colour edit that the palette can't match → regen", () => {
  const noMatch = JSON.stringify({ palette: { x: { kind: "hex", value: "#abcdef" } } });
  const out = assetGenerator("sanji").reproject(
    { source: noMatch }, // no tokensConsumed → consumes every colour
    ctx({ colorEdits: [{ key: "bg", oldHex: "#000000", newHex: "#ffffff" }], editedColorPaths: ["color.bg"] }),
  );
  assert.equal(out.status, "regen");
});

test("vector: a typography/illustration change → regen even when colours also changed", () => {
  const out = assetGenerator("sanji").reproject(
    { source: VECTOR_IR, tokensConsumed: ["color.accent"] },
    ctx({ typeOrIllustrationChanged: true }),
  );
  assert.equal(out.status, "regen");
});

test("vector: no colour edit and no structural change → skip", () => {
  const out = assetGenerator("sanji").reproject(
    { source: VECTOR_IR, tokensConsumed: ["color.accent"] },
    ctx({ hasColorEdit: false, editedColorPaths: [], colorEdits: [] }),
  );
  assert.equal(out.status, "skip");
});

test("vector: a colour edit the asset does NOT consume → skip", () => {
  const out = assetGenerator("sanji").reproject(
    { source: VECTOR_IR, tokensConsumed: ["color.bg"] }, // consumes bg, edit is accent
    ctx(),
  );
  assert.equal(out.status, "skip");
});

test("any tool: a sourceless (forked) asset is never touched → skip", () => {
  for (const tool of ["sanji", "picasso", "scopper", "ascii"] as AssetTool[]) {
    const out = assetGenerator(tool).reproject({ source: "", tokensConsumed: ["color.accent"] }, ctx());
    assert.equal(out.status, "skip");
  }
});

// ─── motion tools (scopper / ascii): parity with today = regen, never recolor ───
test("motion: a consumed colour edit → regen (no deterministic palette recolor yet)", () => {
  for (const tool of ["scopper", "ascii"] as const) {
    const out = assetGenerator(tool).reproject({ source: "spec", tokensConsumed: ["color.accent"] }, ctx());
    assert.equal(out.status, "regen");
  }
});

test("motion: a motion change → regen", () => {
  const out = assetGenerator("scopper").reproject(
    { source: "spec", tokensConsumed: ["color.accent"] },
    ctx({ hasColorEdit: false, editedColorPaths: [], colorEdits: [], motionChanged: true }),
  );
  assert.equal(out.status, "regen");
});

test("motion: no colour and no motion change → skip", () => {
  const out = assetGenerator("scopper").reproject(
    { source: "spec", tokensConsumed: ["color.accent"] },
    ctx({ hasColorEdit: false, editedColorPaths: [], colorEdits: [] }),
  );
  assert.equal(out.status, "skip");
});
