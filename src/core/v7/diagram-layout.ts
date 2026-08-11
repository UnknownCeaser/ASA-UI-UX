/**
 * Diagram label geometry — one algorithm, two consumers.
 *
 * The renderer places labels with a deterministic greedy (r11: authored coordinates cluster, and a
 * label always drawn at (x, y-2.6) collides whenever they do — geometry stays authored, only the
 * LABEL slides: above, below, right, left, first position that overlaps no label already placed).
 * The compiler audits the same geometry so an infeasible plan is refused at authoring time, where
 * the refusal is a revisable rejection, instead of at capture, where it is a dead cell. r13 is the
 * bill for keeping them apart: both on-axis treatment cells died at capture on label overlaps —
 * one because the greedy falls back to overlap when all four candidates collide, one because the
 * width ESTIMATE under-measures real glyphs and a "clear" placement overlapped by a ~3-unit sliver.
 *
 * The two-phase design is load-bearing. A naive "re-run the greedy with wider boxes" is unsound:
 * greedy choices diverge under different widths, so a conservative simulation could choose
 * different slots than the renderer will and certify geometry the renderer then overlaps.
 * `planDiagramLabels` reproduces the renderer's exact placement; `auditDiagramLabels` re-widens
 * every box AT THE POSITIONS THE RENDERER WILL CHOOSE. Sound by construction under the model
 * "true glyph width <= conservative width"; the glyph gate at capture stays the pixel authority.
 */

import { V7_ADVANCE_FIRST_CODE, V7_FONT_ADVANCE_TABLES, V7_WIDEST_ADVANCES } from "./font-advance-tables.js";

export interface DiagramPoint { id: string; label: string; x: number; y: number }
export interface DiagramEdge { from: string; to: string; label?: string }
export interface DiagramRegion { id: string; label: string; x: number; y: number; w: number; h: number }
export interface PlacedLabel { x: number; y: number; anchor: "middle" | "start" | "end" }

/** The renderer's historical estimate. Placement geometry — MUST NOT change (byte-identical output). */
export const ESTIMATE_WIDTH_FACTOR = 0.55;
/**
 * The over-estimating bound the compiler audits with. r13's mercury overlap showed real glyph
 * advance exceeding the 0.55/char estimate by >=18% (~0.65/char effective in that register's
 * face); 0.72 is that worst case plus margin. Deliberately BELOW the all-caps true worst (~0.9):
 * this gate exists to catch cluster-level infeasibility at replay, not to re-prove pixel truth —
 * a bound that wide refuses healthy shipped diagrams, and the capture gate remains the backstop.
 */
export const CONSERVATIVE_WIDTH_FACTOR = 0.72;
/**
 * r13b's calibration: a flat 0.72 under-covers labels DOMINATED by wide glyphs — "MR1" (caps +
 * digit) slipped the audit and overlapped "Zone A" by a 2-unit sliver at capture. Advance is
 * per-character-class now: capitals, digits and the two widest letters take the true worst
 * (~0.9em); everything else keeps 0.72.
 *
 * Kept only as the last-resort bound for characters no measured table covers (outside printable
 * ASCII). Governed labels are measured, not guessed — see `conservativeTextWidth`.
 */
export const WIDE_GLYPH_FACTOR = 0.9;
const WIDE_GLYPH = /[A-Z0-9@#%]/;

/**
 * An upper bound on a label's rendered width.
 *
 * Measured, not guessed. `bodyFamily` is the CSS font-family value the page renders diagram labels
 * in (they inherit `--asa-font-body`); given it, this is that face's own advances. Without it — a
 * catalog or workshop compile with no design system — the bound is the widest advance any governed
 * body face gives each character, which is conservative rather than merely plausible.
 *
 * Summing per-character advances ignores kerning, which is almost always negative, so the sum stays
 * an upper bound on the rendered run. That is the direction this has to be wrong in: the audit may
 * refuse a diagram the page would have drawn cleanly, but must never pass one it will not.
 */
export function conservativeTextWidth(text: string, size: number, bodyFamily?: string): number {
  const row = advanceRow(bodyFamily);
  let units = 0;
  for (const character of text) {
    const index = character.codePointAt(0)! - V7_ADVANCE_FIRST_CODE;
    const measured = index >= 0 && index < row.length ? row[index] : undefined;
    units += measured ?? (WIDE_GLYPH.test(character) ? WIDE_GLYPH_FACTOR : CONSERVATIVE_WIDTH_FACTOR);
  }
  return units * size;
}

/** The measured advances for a body stack, or the widest across all governed faces. */
function advanceRow(bodyFamily: string | undefined): readonly number[] {
  if (!bodyFamily) return V7_WIDEST_ADVANCES;
  return V7_FONT_ADVANCE_TABLES[bodyFamily] ?? V7_FONT_ADVANCE_TABLES[normalizeFamily(bodyFamily)] ?? V7_WIDEST_ADVANCES;
}

/** Tolerate spacing and quote-style differences between a CSS value and the generated key. */
function normalizeFamily(bodyFamily: string): string {
  return bodyFamily
    .split(",")
    .map((family) => family.trim().replace(/^['"]|['"]$/g, ""))
    .map((family) => (/^(serif|sans-serif|monospace|cursive|fantasy)$/.test(family) ? family : `"${family}"`))
    .join(",");
}
export const NODE_LABEL_SIZE = 3;
export const EDGE_LABEL_SIZE = 2.4;

type Box = { left: number; right: number; top: number; bottom: number };
const CANDIDATE_NAMES = ["above", "below", "right", "left"] as const;

export interface PlacedDiagramLabel {
  kind: "node" | "edge";
  ownerId: string;
  text: string;
  size: number;
  /** The point the label annotates (node position / edge midpoint). */
  anchorX: number;
  anchorY: number;
  at: PlacedLabel;
  /** Index into the candidate order (above/below/right/left) the greedy chose. */
  candidate: number;
  /** Estimate-width box actually reserved by the greedy. */
  box: Box;
  /** All four candidates collided; the greedy fell back to "above" and the label overlaps. */
  forced: boolean;
}

export interface DiagramLabelPlan {
  /** Edge index (in authored order, only labelled edges with both endpoints) → placement. */
  edgeLabels: ReadonlyMap<number, PlacedLabel>;
  /** Node id → placement. */
  nodeLabels: ReadonlyMap<string, PlacedLabel>;
  placements: readonly PlacedDiagramLabel[];
}

function regionSeedBoxes(regions: readonly DiagramRegion[], mode: "estimate" | "conservative", bodyFamily?: string): { box: Box; text: string }[] {
  // Region labels are drawn at a fixed offset and never slide, so they are genuinely immovable
  // obstacles. Estimate mode reproduces the renderer's historical seed exactly (1.65/char =
  // length * NODE_LABEL_SIZE * ESTIMATE_WIDTH_FACTOR); conservative mode re-widens them with the
  // same glyph-aware advance the sliding labels get, plus a small vertical margin — r13b's sliver
  // was partly the region label's real extent exceeding its fixed seed box.
  return regions.map((region) => ({
    text: region.label,
    box: mode === "estimate"
      ? {
          left: region.x + 1.5,
          right: region.x + 1.5 + region.label.length * NODE_LABEL_SIZE * ESTIMATE_WIDTH_FACTOR,
          top: region.y + 2.5,
          bottom: region.y + 5.5,
        }
      : {
          left: region.x + 1.5,
          right: region.x + 1.5 + conservativeTextWidth(region.label, NODE_LABEL_SIZE, bodyFamily),
          top: region.y + 2.3,
          bottom: region.y + 5.7,
        },
  }));
}

function candidatesFor(x: number, y: number, width: number, half: number): { box: Box; at: PlacedLabel }[] {
  return [
    { box: { left: x - width / 2, right: x + width / 2, top: y - 2.6 - half, bottom: y - 2.6 + half }, at: { x, y: y - 2.6, anchor: "middle" } },
    { box: { left: x - width / 2, right: x + width / 2, top: y + 3.4 - half, bottom: y + 3.4 + half }, at: { x, y: y + 3.4, anchor: "middle" } },
    { box: { left: x + 2.2, right: x + 2.2 + width, top: y - half, bottom: y + half }, at: { x: x + 2.2, y, anchor: "start" } },
    { box: { left: x - 2.2 - width, right: x - 2.2, top: y - half, bottom: y + half }, at: { x: x - 2.2, y, anchor: "end" } },
  ];
}

const collides = (box: Box, occupied: readonly Box[]): boolean =>
  occupied.some((other) => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom);

/** The renderer's exact algorithm: region seed boxes, then edge labels in edge order, then node
 *  labels in node order, greedy above/below/right/left at ESTIMATE_WIDTH_FACTOR. */
export function planDiagramLabels(
  nodes: readonly DiagramPoint[],
  edges: readonly DiagramEdge[],
  regions: readonly DiagramRegion[],
): DiagramLabelPlan {
  const at = new Map(nodes.map((point) => [point.id, point]));
  const occupied: Box[] = regionSeedBoxes(regions, "estimate").map((seed) => seed.box);
  const placements: PlacedDiagramLabel[] = [];
  const place = (kind: "node" | "edge", ownerId: string, x: number, y: number, text: string, size: number): PlacedLabel => {
    const width = text.length * size * ESTIMATE_WIDTH_FACTOR;
    const half = size / 2 + 0.4;
    const candidates = candidatesFor(x, y, width, half);
    const index = candidates.findIndex((candidate) => !collides(candidate.box, occupied));
    const chosen = index >= 0 ? candidates[index]! : candidates[0]!;
    occupied.push(chosen.box);
    placements.push({
      kind, ownerId, text, size, anchorX: x, anchorY: y,
      at: chosen.at, candidate: index >= 0 ? index : 0, box: chosen.box, forced: index < 0,
    });
    return chosen.at;
  };
  const edgeLabels = new Map<number, PlacedLabel>();
  edges.forEach((edge, index) => {
    const from = at.get(edge.from);
    const to = at.get(edge.to);
    if (!from || !to || !edge.label) return;
    edgeLabels.set(index, place("edge", `${edge.from}→${edge.to}`, (from.x + to.x) / 2, (from.y + to.y) / 2, edge.label, EDGE_LABEL_SIZE));
  });
  const nodeLabels = new Map<string, PlacedLabel>();
  for (const point of nodes) {
    nodeLabels.set(point.id, place("node", point.id, point.x, point.y, point.label, NODE_LABEL_SIZE));
  }
  return { edgeLabels, nodeLabels, placements };
}

export interface DiagramLabelFinding {
  ownerKind: "node" | "edge";
  ownerId: string;
  text: string;
  at: { x: number; y: number };
  tried: readonly (typeof CANDIDATE_NAMES)[number][];
  collidesWith: string;
  forced: boolean;
  /** Measured width of this label in canvas units — the clear space it actually needs. */
  width: number;
}

/** Conservative box at the position the renderer will actually choose. */
function conservativeBox(placement: PlacedDiagramLabel, bodyFamily?: string): Box {
  const width = conservativeTextWidth(placement.text, placement.size, bodyFamily);
  // +0.2 vertical margin over the estimate half: the r13b sliver was 2 units tall.
  const half = placement.size / 2 + 0.6;
  const { at } = placement;
  const left = at.anchor === "middle" ? at.x - width / 2 : at.anchor === "start" ? at.x : at.x - width;
  return { left, right: left + width, top: at.y - half, bottom: at.y + half };
}

export function auditDiagramLabels(
  nodes: readonly DiagramPoint[],
  edges: readonly DiagramEdge[],
  regions: readonly DiagramRegion[],
  bodyFamily?: string,
): readonly DiagramLabelFinding[] {
  const plan = planDiagramLabels(nodes, edges, regions);
  const findings: DiagramLabelFinding[] = [];
  const regionBoxes = regionSeedBoxes(regions, "conservative", bodyFamily);
  const widened = plan.placements.map((placement) => ({ placement, box: conservativeBox(placement, bodyFamily) }));
  const overlap = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  for (const [index, entry] of widened.entries()) {
    const tried = entry.placement.forced ? [...CANDIDATE_NAMES] : CANDIDATE_NAMES.slice(0, entry.placement.candidate + 1);
    if (entry.placement.forced) {
      // Reconstruct what the greedy hit: the first collider of the fallback box among what was
      // occupied before it. Cheapest honest answer — the label IS overlapping something.
      const prior = [
        ...regionSeedBoxes(regions, "estimate").map((seed) => ({ text: seed.text, box: seed.box })),
        ...plan.placements.slice(0, plan.placements.indexOf(entry.placement)).map((other) => ({ text: other.text, box: other.box })),
      ];
      const collider = prior.find((other) => overlap(entry.placement.box, other.box));
      findings.push({
        ownerKind: entry.placement.kind, ownerId: entry.placement.ownerId, text: entry.placement.text,
        at: { x: entry.placement.anchorX, y: entry.placement.anchorY },
        tried, collidesWith: collider?.text ?? "another label", forced: true,
        width: Math.round((entry.box.right - entry.box.left) * 10) / 10,
      });
      continue;
    }
    const regionHit = regionBoxes.find((seed) => overlap(entry.box, seed.box));
    const labelHit = widened.find((other, otherIndex) => otherIndex !== index && overlap(entry.box, other.box));
    if (regionHit || labelHit) {
      findings.push({
        ownerKind: entry.placement.kind, ownerId: entry.placement.ownerId, text: entry.placement.text,
        at: { x: entry.placement.anchorX, y: entry.placement.anchorY },
        tried, collidesWith: regionHit ? regionHit.text : labelHit!.placement.text, forced: false,
        width: Math.round((entry.box.right - entry.box.left) * 10) / 10,
      });
    }
  }
  return findings;
}
