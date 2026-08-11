/**
 * The drawing surface's boundary tests. Two of these are the load-bearing ones:
 * `a literal colour cannot reach the DOM` (paint is governance, and it is also what makes a drawing
 * recolour per register), and `the same drawing renders the same bytes` (the capture comparison).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  auditDrawing,
  renderDrawingSvg,
  V7_DRAWING_LIMITS,
  V7_DRAWING_TOKENS,
  type V7Drawing,
  type V7DrawingShape,
} from "./drawing.js";

function drawing(children: readonly V7DrawingShape[], seed?: number): V7Drawing {
  return {
    version: 1,
    alt: "Three poured bars cooling on an iron field.",
    root: { kind: "group", children },
    ...(seed === undefined ? {} : { seed }),
  };
}

const BAR: V7DrawingShape = {
  kind: "rect",
  x: -0.6,
  y: -0.2,
  width: 1.2,
  height: 0.4,
  paint: { fill: "accent", stroke: "fg", strokeWidth: 0.02 },
};

test("a clean drawing audits clean and renders inside the normalized field", () => {
  const svg = renderDrawingSvg(drawing([BAR]));
  assert.deepEqual(auditDrawing(drawing([BAR])), []);
  assert.match(svg, /^<svg viewBox="-1 -1 2 2"/);
  assert.match(svg, /role="img"/);
  assert.match(svg, /aria-label="Three poured bars cooling on an iron field\."/);
});

test("a literal colour cannot reach the DOM — paint only ever names a governed token", () => {
  const svg = renderDrawingSvg(drawing([BAR]));
  assert.match(svg, /fill="var\(--asa-color-accent\)"/);
  assert.match(svg, /stroke="var\(--asa-color-fg\)"/);
  assert.doesNotMatch(svg, /#[0-9a-fA-F]{3,8}/, "no hex may appear");
  assert.doesNotMatch(svg, /rgb|hsl|oklch/, "no colour function may appear");

  // And an ungoverned token is refused rather than rendered — the type forbids it, the audit catches
  // anything that arrived as untyped JSON from an author.
  const smuggled = drawing([{ ...BAR, paint: { fill: "#ff0000" as never } }]);
  const findings = auditDrawing(smuggled);
  assert.equal(findings.length, 1);
  assert.equal(findings[0]?.kind, "paint-not-governed");
  assert.match(findings[0]!.message, new RegExp(V7_DRAWING_TOKENS[0]));
});

test("the same drawing renders the same bytes, and a different seed renders different ones", () => {
  const jittered = (seed: number) => renderDrawingSvg(drawing([{ ...BAR, jitter: 0.1 }], seed));
  assert.equal(jittered(7), jittered(7), "byte-stable under replay");
  assert.notEqual(jittered(7), jittered(8), "the seed is a real axis, not decoration");
  // Absent seed means no jitter resolves at all, so authorship stays explicit.
  assert.equal(renderDrawingSvg(drawing([{ ...BAR, jitter: 0.1 }])), renderDrawingSvg(drawing([BAR])));
});

test("geometry that leaves the drawable field is refused", () => {
  const findings = auditDrawing(drawing([{ ...BAR, x: -40, width: 1 }]));
  assert.equal(findings[0]?.kind, "coordinate-out-of-bounds");
  assert.deepEqual(auditDrawing(drawing([{ kind: "circle", cx: 0, cy: 0, r: Number.NaN }])).map((f) => f.kind), [
    "coordinate-out-of-bounds",
  ]);
});

test("a stroke heavy enough to be a fill is refused", () => {
  const findings = auditDrawing(drawing([{ ...BAR, paint: { fill: "accent", strokeWidth: 3 } }]));
  assert.equal(findings[0]?.kind, "stroke-too-heavy");
  assert.match(findings[0]!.message, new RegExp(String(V7_DRAWING_LIMITS.maxStrokeWidth)));
});

test("a scene is not a plate — the shape ceiling holds", () => {
  const many = Array.from({ length: V7_DRAWING_LIMITS.maxShapes + 1 }, (): V7DrawingShape => ({
    kind: "circle",
    cx: 0,
    cy: 0,
    r: 0.1,
    paint: { fill: "muted" },
  }));
  assert.ok(auditDrawing(drawing(many)).some((finding) => finding.kind === "too-many-shapes"));
});

test("an empty drawing and a drawing without alt are both findings", () => {
  assert.ok(auditDrawing(drawing([])).some((finding) => finding.kind === "empty"));
  assert.ok(
    auditDrawing({ ...drawing([BAR]), alt: "   " }).some((finding) => finding.kind === "missing-alt"),
    "a drawing is content and owes an account of itself",
  );
});

test("paths carry a closed command set and emit stable, fixed-precision data", () => {
  const svg = renderDrawingSvg(
    drawing([
      {
        kind: "path",
        paint: { stroke: "muted", strokeWidth: 0.01 },
        commands: [
          { op: "M", to: [-0.5, 0] },
          { op: "Q", control: [0, -0.5], to: [0.5, 0] },
          { op: "C", control1: [0.3, 0.2], control2: [-0.3, 0.2], to: [-0.5, 0] },
          { op: "Z" },
        ],
      },
    ]),
  );
  assert.match(svg, /d="M-0\.5 0Q0 -0\.5 0\.5 0C0\.3 0\.2 -0\.3 0\.2 -0\.5 0Z"/);
  assert.doesNotMatch(svg, /[Aa]\d/, "arcs are outside the governed command set");
});

test("groups nest and a tree deeper than the ceiling is refused", () => {
  let deep: V7DrawingShape = { kind: "circle", cx: 0, cy: 0, r: 0.1 };
  for (let index = 0; index <= V7_DRAWING_LIMITS.maxDepth + 1; index += 1) {
    deep = { kind: "group", children: [deep] };
  }
  assert.ok(auditDrawing(drawing([deep])).some((finding) => finding.kind === "too-deep"));
});
