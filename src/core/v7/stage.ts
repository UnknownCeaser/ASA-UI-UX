/**
 * Stage geometry — layer 1 of the composition grammar, declared and real AT REST.
 *
 * Placement positions one section. Field proportions two. Neither can say that a run of sections is
 * one staged volume: that the masthead holds while its evidence scrolls past it, or that three
 * sections are planes at different depths of the same room rather than three flat bands in a column.
 * That absence is what the strictest blinded reviewer kept describing from the outside — "large dead
 * vertical band", "undifferentiated dark fields", "the scene register is mostly empty around the
 * ellipse". A page with no staged volume has nothing to fill those regions with but air.
 *
 * A stage names REGIONS over the spine. Every value is closed and resolved from the identity's own
 * grid, spacing, and motion tokens, and every effect is real without script: depth is layering and
 * perspective the browser composites at rest, hold is `position: sticky`. Choreography (layer 4) may
 * later bind timelines to these regions, but nothing here needs it — the geometry stands alone, which
 * is the whole point of declaring it separately.
 */
import type { ArchetypeRegisterLayout, StyleAxes } from "./contracts.js";

/** How many z-planes a region stages. */
export type V7StageDepth = "flat" | "layered" | "deep";
/** Which member of a region holds while the others pass it. */
export type V7StageHold = "none" | "first" | "last";

export const V7_STAGE_DEPTHS: readonly V7StageDepth[] = ["flat", "layered", "deep"];
export const V7_STAGE_HOLDS: readonly V7StageHold[] = ["none", "first", "last"];

export interface V7StageRegion {
  /** Referenceable name — choreography triggers bind to these, so it is part of the contract. */
  id: string;
  /** The spine sections this region stages, in reading order. Contiguous, top-level, unshared. */
  nodes: readonly string[];
  depth?: V7StageDepth;
  hold?: V7StageHold;
}

export interface V7StageGeometry {
  regions: readonly V7StageRegion[];
}

/** A region needs at least two sections to be a volume; one section is just a section. */
export const V7_STAGE_MIN_REGION_NODES = 2;
/** Bounded like every other document list, so a document cannot declare an unrenderable stage. */
export const V7_STAGE_MAX_REGIONS = 6;

export interface V7StageBudget {
  depth: readonly V7StageDepth[];
  hold: readonly V7StageHold[];
}

/**
 * The register's stage budget, derived from the topology it already declared.
 *
 * Pane topology is the honest source: a register that calls itself single-column has committed to a
 * flat stack, and staging depth or holding a section inside it contradicts the identity rather than
 * enriching it — the same rule Field and placement already enforce for that topology. Canvas, split,
 * and stepped-spine topologies are spatial by declaration, so they earn the deep stage; the rest may
 * layer. Motion "still" forbids hold: a held section only reveals itself against scroll, and a
 * register that declares itself still should not acquire that through a side door.
 */
export function deriveStageBudget(axes: StyleAxes, layout: ArchetypeRegisterLayout): V7StageBudget {
  if (layout.paneTopology === "single-column") return { depth: ["flat"], hold: ["none"] };
  const depth: readonly V7StageDepth[] = layout.paneTopology === "canvas"
    || layout.paneTopology === "split"
    || layout.paneTopology === "stepped-spine"
    ? V7_STAGE_DEPTHS
    : ["flat", "layered"];
  const hold: readonly V7StageHold[] = axes.motion === "still" ? ["none"] : V7_STAGE_HOLDS;
  return { depth, hold };
}

export interface V7StageResolution {
  /** nodeId → the region it belongs to, its plane index, and the region's declared values. */
  byNode: ReadonlyMap<string, { regionId: string; plane: number; planes: number; depth: V7StageDepth; hold: V7StageHold; held: boolean }>;
}

/**
 * Flatten a validated stage into per-node facts the renderer can emit without re-deriving anything.
 * Callers must compile first: this trusts that regions are contiguous, top-level, and unshared.
 */
export function resolveStage(stage: V7StageGeometry | undefined): V7StageResolution {
  const byNode = new Map<string, { regionId: string; plane: number; planes: number; depth: V7StageDepth; hold: V7StageHold; held: boolean }>();
  for (const region of stage?.regions ?? []) {
    const depth = region.depth ?? "flat";
    const hold = region.hold ?? "none";
    region.nodes.forEach((nodeId, index) => {
      const held = (hold === "first" && index === 0) || (hold === "last" && index === region.nodes.length - 1);
      byNode.set(nodeId, { regionId: region.id, plane: index + 1, planes: region.nodes.length, depth, hold, held });
    });
  }
  return { byNode };
}
