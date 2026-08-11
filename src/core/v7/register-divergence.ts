/**
 * Register divergence — how much of this page did the author actually decide?
 *
 * Every distinctiveness measure in the engine reads the RESOLVED document, and the resolved document
 * is mostly the register. `createCompositionFingerprint` hashes the resolved `component.variant`
 * tree; measured over the r13c corpus, 6 of 15 documents have a spine byte-identical to their
 * register's `sectionBlueprint`, so for those pages the composition fingerprint is a property of the
 * register and two unrelated briefs collide. The metric three blinded boards refused pages against
 * cannot see the thing it was built to see.
 *
 * This measures the other quantity: the DEPARTURE. Where the register supplied an answer and the
 * author chose a different one, that is a design decision; where the author took what was offered,
 * that is not. Nothing here is a gate — it is the instrument the ladder in docs/ASA_V8_LADDER.md is
 * graded with, and it must exist before any rung changes what registers supply, because otherwise a
 * rise in authorship and a rise in noise look identical.
 *
 * Deliberately NOT a quality signal. A page can depart in every dimension and be worse for it. High
 * divergence with flat release-worthiness is exactly the result that would falsify the ladder.
 */
import type { ArchetypeRegister, PageDocument, PageKind, PageNode, StyleAxes } from "./contracts.js";
import { getArchetypeRegister } from "./profiles.js";
import { V7_MARK_AXES } from "./marks.js";

/** One place the author answered differently from the register. */
export interface RegisterDeparture {
  kind: "spine" | "variant" | "axis";
  /** What was compared — the axis name, the component, or the spine as a whole. */
  subject: string;
  supplied: string;
  authored: string;
  nodeId?: string;
}

export interface RegisterDivergence {
  version: 1;
  registerId: string;
  pageKind: PageKind;
  /**
   * `comparable` is false for the five page kinds `sectionBlueprint` does not cover — it is typed
   * `Record<"marketing" | "editorial", …>` while `PageKind` has seven members, so spine divergence
   * is unmeasurable on product/dashboard/onboarding/auth/settings pages rather than zero.
   */
  spine: {
    comparable: boolean;
    authored: readonly string[];
    supplied: readonly string[];
    /** Levenshtein distance over the component sequence. */
    distance: number;
    identical: boolean;
  };
  variants: {
    /** Nodes whose component the register gives a recipe for — the only ones with a supplied answer. */
    considered: number;
    /** Variant omitted; the register's `defaultVariant` answers. */
    inherited: number;
    /** Variant written out and equal to the register's default — typed, but not a departure. */
    restated: number;
    /** Variant written out and different. */
    departed: number;
  };
  axes: { considered: number; departed: number };
  /**
   * Marks have no supplied baseline — `allowedMarks` is a bound, not a default — so every mark is an
   * authored decision and is reported rather than scored as a departure.
   */
  marks: { nodes: number; markedNodes: number; distinctValues: number };
  departures: readonly RegisterDeparture[];
  /** departures / decision points, where a decision point is a spine slot, a recipe'd node, or an axis. */
  departureRate: number;
  /**
   * Fingerprint of the DEPARTURES, not of the composition. Two pages that both took the blueprint
   * whole collide on `"conformant"` — which is the honest reading, and the signal today's
   * composition fingerprint hides by hashing a tree the register wrote.
   */
  fingerprint: string;
}

/** FNV-1a, local by design: this module is an instrument and must not import a gate's internals. */
function fingerprintOf(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function editDistance(left: readonly string[], right: readonly string[]): number {
  const rows = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1).fill(0));
  for (let i = 0; i <= left.length; i += 1) rows[i]![0] = i;
  for (let j = 0; j <= right.length; j += 1) rows[0]![j] = j;
  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      rows[i]![j] = Math.min(
        rows[i - 1]![j]! + 1,
        rows[i]![j - 1]! + 1,
        rows[i - 1]![j - 1]! + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
    }
  }
  return rows[left.length]![right.length]!;
}

function flatten(nodes: readonly PageNode[]): PageNode[] {
  const out: PageNode[] = [];
  const visit = (node: PageNode): void => {
    out.push(node);
    for (const children of Object.values(node.slots ?? {})) children.forEach(visit);
  };
  nodes.forEach(visit);
  return out;
}

function suppliedSpine(register: ArchetypeRegister, kind: PageKind): readonly string[] | undefined {
  return kind === "marketing" || kind === "editorial" ? register.layout.sectionBlueprint[kind] : undefined;
}

/**
 * Measure a document against the register it names. Returns undefined when the register is unknown —
 * an unresolvable register is a compile error's business, not this instrument's.
 */
export function measureRegisterDivergence(document: PageDocument): RegisterDivergence | undefined {
  const register = getArchetypeRegister(document.identity.archetypeId, document.style.registerId);
  if (!register) return undefined;

  const departures: RegisterDeparture[] = [];

  const authoredSpine = document.nodes.map((node) => node.component);
  const supplied = suppliedSpine(register, document.kind);
  const distance = supplied ? editDistance(authoredSpine, supplied) : 0;
  if (supplied && distance > 0) {
    departures.push({
      kind: "spine",
      subject: "spine",
      supplied: supplied.join(","),
      authored: authoredSpine.join(","),
    });
  }

  const axisKeys = Object.keys(register.defaults) as (keyof StyleAxes)[];
  for (const axis of axisKeys) {
    const authored = document.style.axes[axis];
    const offered = register.defaults[axis];
    if (authored !== offered) {
      departures.push({ kind: "axis", subject: axis, supplied: String(offered), authored: String(authored) });
    }
  }

  const nodes = flatten(document.nodes);
  let considered = 0;
  let inherited = 0;
  let restated = 0;
  let departed = 0;
  for (const node of nodes) {
    const recipe = register.recipes[node.component];
    if (!recipe) continue;
    considered += 1;
    if (node.variant === undefined) {
      inherited += 1;
    } else if (node.variant === recipe.defaultVariant) {
      restated += 1;
    } else {
      departed += 1;
      departures.push({
        kind: "variant",
        subject: node.component,
        supplied: recipe.defaultVariant,
        authored: node.variant,
        nodeId: node.id,
      });
    }
  }

  const markValues = new Set<string>();
  let markedNodes = 0;
  for (const node of nodes) {
    let marked = false;
    for (const axis of V7_MARK_AXES) {
      const value = node.marks?.[axis];
      if (value && value !== "none") {
        marked = true;
        markValues.add(`${axis}:${value}`);
      }
    }
    if (marked) markedNodes += 1;
  }

  const decisionPoints = (supplied?.length ?? 0) + considered + axisKeys.length;
  const descriptors = departures
    .map((item) => `${item.kind}/${item.subject}/${item.authored}`)
    .sort((left, right) => left.localeCompare(right));

  return {
    version: 1,
    registerId: register.id,
    pageKind: document.kind,
    spine: {
      comparable: supplied !== undefined,
      authored: authoredSpine,
      supplied: supplied ?? [],
      distance,
      identical: supplied !== undefined && distance === 0,
    },
    variants: { considered, inherited, restated, departed },
    axes: { considered: axisKeys.length, departed: departures.filter((item) => item.kind === "axis").length },
    marks: { nodes: nodes.length, markedNodes, distinctValues: markValues.size },
    departures,
    departureRate: decisionPoints === 0 ? 0 : departures.length / decisionPoints,
    fingerprint: descriptors.length === 0 ? "conformant" : fingerprintOf(descriptors.join("|")),
  };
}

export interface CorpusDivergence {
  documents: number;
  /** Documents whose spine is byte-identical to the blueprint AND whose axes are the register's. */
  fullyConformant: number;
  /** Distinct departure fingerprints — the count of genuinely different design decisions in the set. */
  distinctFingerprints: number;
  meanDepartureRate: number;
  meanSpineDistance: number;
}

/** Roll a set of measurements up. `distinctFingerprints` is the cross-page-sameness reading. */
export function summarizeDivergence(items: readonly RegisterDivergence[]): CorpusDivergence {
  if (items.length === 0) {
    return { documents: 0, fullyConformant: 0, distinctFingerprints: 0, meanDepartureRate: 0, meanSpineDistance: 0 };
  }
  const comparable = items.filter((item) => item.spine.comparable);
  return {
    documents: items.length,
    fullyConformant: items.filter((item) => item.fingerprint === "conformant").length,
    distinctFingerprints: new Set(items.map((item) => item.fingerprint)).size,
    meanDepartureRate: items.reduce((sum, item) => sum + item.departureRate, 0) / items.length,
    meanSpineDistance: comparable.length === 0
      ? 0
      : comparable.reduce((sum, item) => sum + item.spine.distance, 0) / comparable.length,
  };
}
