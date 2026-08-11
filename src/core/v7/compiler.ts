import { Value } from "@sinclair/typebox/value";
import type {
  ArchetypeProfile,
  ArchetypeRegister,
  CompileResult,
  CompiledNode,
  ComponentDefinition,
  Diagnostic,
  PageDocument,
  PageNode,
} from "./contracts.js";
import { V7_INSET_MEASURE_CH, V7_PLACEMENTS } from "./contracts.js";
import { SPINE_ONLY_MARK_AXES, supportedMarkAxes, V7_MARK_AXES, V7_MARK_VOCABULARY } from "./marks.js";
import { expandScrollPreset, V7_CHOREO_RANGE, type V7Choreography } from "./choreography.js";
import { resolveStage } from "./stage.js";
import type { LayoutStructure } from "../design-system/types.js";
import { V7_COMPONENT_CATALOG, type ComponentCatalog } from "./catalog.js";
import { migratePageDocument } from "./migrate.js";
import { getArchetypeProfile } from "./profiles.js";
import { validateStyleCommitment } from "./registers.js";
import {
  ArtistryCapabilityCatalog,
  EMPTY_ARTISTRY_CAPABILITY_CATALOG,
  assessDistinctiveness,
  resolveEscapeFragment,
} from "./artistry.js";
import { resolveRegisterMediaRecipe } from "./media-choreography.js";
import { assessDisplayFit, assessDisplayWordFit, longestDisplayToken, V7_DISPLAY_FIT } from "./display-fit.js";
import { V7_DISPLAY_COPY_ROLES } from "./copy-budgets.js";
import { anchorSlug, declaredAnchors, generatedAnchors, normalizeAnchors, resolveAnchor } from "./anchors.js";
import { auditDiagramLabels } from "./diagram-layout.js";
import { auditDrawing, type V7DrawingShape } from "./drawing.js";
import { surfaceOverriddenComponents } from "./mark-legibility.js";
import { auditNodeComposition } from "./composition.js";

interface CompileContext {
  catalog: ComponentCatalog;
  /** The identity's column field — the denominator every Field span is validated against. */
  columns: number;
  profile: ArchetypeProfile;
  register: ArchetypeRegister;
  diagnostics: Diagnostic[];
  sourceMap: Record<string, string>;
  /** Generated slug → rendered id, built once per compile before any node is compiled. */
  anchorIndex?: ReadonlyMap<string, string>;
}

const ORCHESTRATION_COPY = /\b(?:create|build|design|generate|make|publish)\s+(?:an?\s+)?(?:(?:marketing|product|editorial)\s+)?(?:site|website|page|magazine|publication|journal)\s+for\b/i;
const INTERNAL_POLICY_COPY = /(?:\b(?:do not|don't|must not)\s+(?:invent|fabricate|hallucinate)\b|\babsent from (?:the )?brief\b|\b(?:authoring|generation|system) (?:prompt|instruction)\b)/i;
/**
 * The third leak class: the generation harness describing its own guarantees as if they were product
 * copy. Round-3's blinded reviewer failed all four pages for it and quoted the evidence — a visible
 * `SEED ASA-882D8607` chip, "legible without network access or motion", "no hidden motion", "Tilt
 * follows the pointer ... when motion is reduced". The seed originally shipped that register itself, so
 * authors learned it from their own starting document and extended it; catching it at compile is what
 * stops the amplification loop.
 *
 * Phrase-level on purpose. A blanket ban on "deterministic" or "governed" would refuse legitimate copy
 * for a build tool or a compliance product; these phrases have no product reading. The one bare word is
 * `seed`, whose only non-harness senses in this corpus are financial and are excluded explicitly.
 */
const HARNESS_PROVENANCE_COPY = new RegExp([
  "\\bASA-[0-9A-F]{4,}\\b",
  "\\bwithout network access\\b",
  "\\bno network calls\\b",
  "\\blocal composition\\b",
  "\\bno hidden motion\\b",
  "\\bmotion is (?:reduced|unavailable)\\b",
  "\\bseeds?\\b(?!\\s+(?:round|funding|stage|capital|investors?))",
  // Round 10's paraphrase class: authors re-derived seed-speak in new words. Each pattern is
  // anchored to a draw/render verb or a harness noun so product copy ("returns accepted on every
  // visit", "power generated across the field") keeps compiling.
  "\\bfixed identifier\\b",
  "\\b(?:draws?|drawn|redraws?|renders?|rendered|returns?)\\b[^.!?\\n]{0,30}\\b(?:the same|identically)\\b[^.!?\\n]{0,30}\\b(?:every|each) visit\\b",
  "\\bgenerated (?:material |procedural )?(?:plate|field|scene|composition|art(?:work)?)\\b",
].join("|"), "i");
/**
 * The subset that stays forbidden even inside `interactionHint`. The hint is the document's
 * designated channel for interaction and accessibility semantics — the verifier rubric itself
 * requires stating the reduced-motion fallback there — and two rounds of authors independently
 * phrased it as "motion is reduced" and were rejected for narrating the renderer. They were right
 * and the scan was wrong: motion narration is the hint's job. Provenance language (seeds, harness
 * ids, network claims) remains a leak in any prop.
 */
const HARNESS_PROVENANCE_COPY_HINT = new RegExp([
  "\\bASA-[0-9A-F]{4,}\\b",
  "\\bwithout network access\\b",
  "\\bno network calls\\b",
  "\\blocal composition\\b",
  "\\bseeds?\\b(?!\\s+(?:round|funding|stage|capital|investors?))",
  "\\bfixed identifier\\b",
  "\\b(?:draws?|drawn|redraws?|renders?|rendered|returns?)\\b[^.!?\\n]{0,30}\\b(?:the same|identically)\\b[^.!?\\n]{0,30}\\b(?:every|each) visit\\b",
  "\\bgenerated (?:material |procedural )?(?:plate|field|scene|composition|art(?:work)?)\\b",
].join("|"), "i");
/**
 * Props that carry an identifier rather than page copy. `SceneField.seed` is the reproducibility handle:
 * it reaches the DOM as `data-asa-scene-seed` and is never rendered as visible text, so scanning it would
 * refuse every scene for containing its own id.
 */
const NON_COPY_PROP_KEYS = new Set(["seed"]);

interface DisplayCopyRef {
  nodeId: string;
  path: string;
  value: string;
  maxWords: number;
}

function displayCopyRefs(node: PageNode, path: string): DisplayCopyRef[] {
  const refs: DisplayCopyRef[] = [];
  const add = (property: string, value: unknown, maxWords: number): void => {
    if (typeof value === "string" && value.trim()) refs.push({ nodeId: node.id, path: `${path}/props/${property}`, value, maxWords });
  };
  for (const role of V7_DISPLAY_COPY_ROLES) {
    if (node.component === role.component) add(role.property, node.props[role.property], role.maxWords);
  }
  if (node.component === "Ticker" && Array.isArray(node.props.items)) {
    node.props.items.forEach((item, index) => {
      if (typeof item === "string" && item.trim()) refs.push({ nodeId: node.id, path: `${path}/props/items/${index}`, value: item, maxWords: 8 });
    });
  }
  for (const [slot, children] of Object.entries(node.slots ?? {})) {
    children.forEach((child, index) => refs.push(...displayCopyRefs(child, `${path}/slots/${slot}/${index}`)));
  }
  return refs;
}

function normalizeDisplayCopy(value: string): string {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function validateDisplayCopy(nodes: readonly PageNode[], diagnostics: Diagnostic[]): void {
  const refs = nodes.flatMap((node, index) => displayCopyRefs(node, `/nodes/${index}`));
  const seen = new Map<string, DisplayCopyRef>();
  for (const ref of refs) {
    const words = ref.value.trim().split(/\s+/u).filter(Boolean);
    if (words.length > ref.maxWords) {
      diagnostic(diagnostics, {
        code: "V7_CONTENT_DISPLAY_UNSAFE",
        nodeId: ref.nodeId,
        path: ref.path,
        owner: "author",
        message: `Display copy has ${words.length} words; this role permits at most ${ref.maxWords}. Split the idea into headline and supporting copy.`,
      });
    }
    const normalized = normalizeDisplayCopy(ref.value);
    if (words.length < 4 || normalized.length < 18) continue;
    const prior = seen.get(normalized);
    if (prior) {
      diagnostic(diagnostics, {
        code: "V7_CONTENT_DUPLICATE_DISPLAY",
        nodeId: ref.nodeId,
        path: ref.path,
        owner: "author",
        message: `Display copy duplicates ${prior.path}. Give each visitor-facing role a distinct editorial purpose.`,
      });
    } else {
      seen.set(normalized, ref);
    }
  }
}

function containsOrchestrationCopy(value: unknown): boolean {
  if (typeof value === "string") return ORCHESTRATION_COPY.test(value) || INTERNAL_POLICY_COPY.test(value);
  if (Array.isArray(value)) return value.some(containsOrchestrationCopy);
  return !!value && typeof value === "object" && Object.values(value as Record<string, unknown>).some(containsOrchestrationCopy);
}

/** As above, but skipping identifier props so a scene is not refused for carrying its own seed,
 * and holding `interactionHint` to the provenance-only subset — motion narration is its job. */
function findHarnessProvenanceCopy(value: unknown, pattern: RegExp = HARNESS_PROVENANCE_COPY): string | undefined {
  if (typeof value === "string") return pattern.exec(value)?.[0];
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findHarnessProvenanceCopy(item, pattern);
      if (found) return found;
    }
    return undefined;
  }
  if (!value || typeof value !== "object") return undefined;
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (NON_COPY_PROP_KEYS.has(key)) continue;
    const found = findHarnessProvenanceCopy(item, key === "interactionHint" ? HARNESS_PROVENANCE_COPY_HINT : pattern);
    if (found) return found;
  }
  return undefined;
}

function diagnostic(
  diagnostics: Diagnostic[],
  value: Omit<Diagnostic, "severity" | "owner"> & Partial<Pick<Diagnostic, "severity" | "owner">>,
): void {
  diagnostics.push({ severity: "error", owner: "document", ...value });
}

function collectCopyStrings(value: unknown, into: string[]): void {
  if (typeof value === "string") into.push(value);
  else if (Array.isArray(value)) for (const item of value) collectCopyStrings(item, into);
  else if (value && typeof value === "object") for (const item of Object.values(value)) collectCopyStrings(item, into);
}

/**
 * Compile-time anchor resolution — the capture-time dead-anchor check moved to where the author
 * can act on it. The first three live grok pages each wrote a bare `href="#"` placeholder
 * ("Sheet 01", "Reviews", "01 INDEX") and died at capture, where a failure is post-hoc and fatal;
 * at compile the same defect is a transactional refusal carrying the list of ids the page actually
 * renders, and the agent corrects it in-loop like any other rejected operation. The known-id set
 * mirrors the renderer exactly: node ids are DOM ids, EXCEPT EditorialMasthead and StoryIndex
 * (whose elements render as `issue` and `stories`), plus the alias spans FeatureGrid (`system`),
 * CTA (`start`), and StoryIndex's `story-NN` items. The capture check remains as the backstop for
 * anything only a browser can add.
 */
/** Every id one node answers to: its own, plus the aliases its component emits. */
function anchorIdsOwnedBy(node: PageNode): string[] {
  const owned: string[] = [];
  if (node.component === "EditorialMasthead") owned.push("issue");
  else if (node.component === "StoryIndex") {
    owned.push("stories");
    const items = Array.isArray(node.props.items) ? node.props.items.length : 0;
    for (let index = 1; index <= items; index += 1) owned.push(`story-${String(index).padStart(2, "0")}`);
  } else owned.push(node.id);
  if (node.component === "FeatureGrid") owned.push("system");
  if (node.component === "CTA") owned.push("start");
  if (node.component === "ArticleBody" && node.id === "article_main") owned.push("article");
  return owned;
}

/**
 * Every id the page renders, plus the aliases components emit for readable linking.
 * Shared by anchor validation and anchor generation so the two can never disagree about what exists.
 */
function renderedAnchorIds(nodes: readonly PageNode[]): { known: Set<string>; flat: PageNode[]; renderedIdFor: (node: PageNode) => string } {
  const known = new Set<string>();
  const flat: PageNode[] = [];
  const walk = (list: readonly PageNode[]): void => {
    for (const node of list) {
      flat.push(node);
      for (const children of Object.values(node.slots ?? {})) walk(children as readonly PageNode[]);
    }
  };
  walk(nodes);
  const renderedIdFor = (node: PageNode): string =>
    node.component === "EditorialMasthead" ? "issue" : node.component === "StoryIndex" ? "stories" : node.id;
  for (const node of flat) {
    if (node.component === "EditorialMasthead") known.add("issue");
    else if (node.component === "StoryIndex") {
      known.add("stories");
      const items = Array.isArray(node.props.items) ? node.props.items.length : 0;
      for (let index = 1; index <= items; index += 1) known.add(`story-${String(index).padStart(2, "0")}`);
    } else known.add(node.id);
    if (node.component === "FeatureGrid") known.add("system");
    if (node.component === "CTA") known.add("start");
    if (node.component === "ArticleBody" && node.id === "article_main") known.add("article");
  }
  return { known, flat, renderedIdFor };
}

/**
 * The whole anchor vocabulary of one document, computed once: what the page renders, what authors
 * declared (and which declarations were refused, with reasons), and how either resolves.
 *
 * This is the single source both the compiler's validation and the authoring session's result
 * echoes read. r13 proved what happens when they diverge: `withAnchorEcho` computed "now reachable
 * as #contents" from the REQUEST args while `declaredAnchors` had refused the name, so the author
 * shipped four links to ids that never existed and learned it at release, one revision cycle later.
 */
export interface DocumentAnchorState {
  known: ReadonlySet<string>;
  /** slug → rendered id; declared names first and authoritative, heading-derived fill the gaps. */
  index: ReadonlyMap<string, string>;
  conflicts: readonly { nodeId: string; declared: string; reason: string }[];
  renderedIdFor: (node: PageNode) => string;
  ownIdsOf: (node: PageNode) => readonly string[];
  flat: readonly PageNode[];
}

export function documentAnchorState(document: PageDocument): DocumentAnchorState {
  const { known, flat, renderedIdFor } = renderedAnchorIds(document.nodes);
  const declaration = declaredAnchors(document.nodes, known, renderedIdFor, anchorIdsOwnedBy);
  const index = new Map(declaration.anchors);
  for (const [slug, id] of generatedAnchors(document.nodes, new Set([...known, ...declaration.anchors.keys()]), renderedIdFor)) {
    if (!index.has(slug)) index.set(slug, id);
  }
  return { known, index, conflicts: declaration.conflicts, renderedIdFor, ownIdsOf: anchorIdsOwnedBy, flat };
}

/** Slug → rendered id for this document, the generated half of the anchor vocabulary. */
export function documentAnchorIndex(document: PageDocument): ReadonlyMap<string, string> {
  return documentAnchorState(document).index;
}

/**
 * Refuse, at authoring time, the diagram geometry the capture gate would refuse as a dead cell.
 *
 * r13's two on-axis treatment cells died at capture on label overlaps: one where all four
 * placement candidates collided (the greedy renders the overlap anyway — a renderer never blanks a
 * label), one where the width ESTIMATE cleared and the real glyphs overlapped by a ~3-unit sliver.
 * An author cannot see either from the schema. The audit runs the renderer's own placement (shared
 * module — the two cannot drift) and re-widens every box conservatively at the positions the
 * renderer will actually choose; see diagram-layout.ts for the soundness argument.
 */
/**
 * Authored drawings are legality-checked here for the same reason diagram labels are: the author
 * cannot see from the schema that a stroke reads as a fill or that a coordinate has left the field.
 * Whether the drawing is any GOOD is a judgement and is deliberately not made here.
 */
function validateDrawings(document: PageDocument, ctx: CompileContext): void {
  const walk = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      if (node.component === "Plate") {
        // Defensive reads, same posture as validateDiagramLabels: this runs before per-node prop
        // validation has vouched for shapes.
        const shapes = Array.isArray(node.props.shapes) ? (node.props.shapes as V7DrawingShape[]) : [];
        const alt = typeof node.props.alt === "string" ? node.props.alt : "";
        const seed = typeof node.props.seed === "number" ? node.props.seed : undefined;
        const findings = auditDrawing({
          version: 1,
          alt,
          root: { kind: "group", children: shapes },
          ...(seed === undefined ? {} : { seed }),
        });
        if (findings.length > 0) {
          diagnostic(ctx.diagnostics, {
            code: "V7_DRAWING_INVALID",
            nodeId: node.id,
            path: `/nodes/${node.id}/props`,
            message: `Plate "${node.id}" cannot be drawn as authored: ${findings.map((finding) => `${finding.path} — ${finding.message}`).join("; ")}`,
            owner: "author",
          });
        }
      }
      for (const children of Object.values(node.slots ?? {})) walk(children);
    }
  };
  walk(document.nodes);
}

function validateDiagramLabels(document: PageDocument, ctx: CompileContext, gate: "enforce" | "report", bodyFamily?: string): void {
  const walk = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      if (node.component === "Diagram") {
        // Defensive reads: this pass runs beside the document-level validators, before per-node
        // prop validation has vouched for shapes — same posture as ARTIFACT_PAYLOAD.
        const points = Array.isArray(node.props.nodes) ? node.props.nodes as never[] : [];
        const edges = Array.isArray(node.props.edges) ? node.props.edges as never[] : [];
        const regions = Array.isArray(node.props.regions) ? node.props.regions as never[] : [];
        const findings = auditDiagramLabels(points, edges, regions, bodyFamily);
        if (findings.length > 0) {
          // One diagnostic per Diagram carrying every finding: the rejection channel is a sentence
          // stream, and the first live run re-sent near-identical arguments 39 times when it had
          // to guess what else was wrong.
          const detail = findings.map((finding) =>
            `"${finding.text}" (${finding.ownerKind} ${finding.ownerId} at ${finding.at.x},${finding.at.y}, needs ${finding.width} units of clear width) collides with "${finding.collidesWith}"${finding.forced ? " at every position tried (above, below, right, left)" : ` when placed ${finding.tried[finding.tried.length - 1]}`}`).join("; ");
          diagnostic(ctx.diagnostics, {
            code: "V7_DIAGRAM_LABELS_INFEASIBLE",
            nodeId: node.id,
            path: `/nodes/${node.id}/props`,
            severity: gate === "report" ? "warning" : "error",
            message: `Diagram "${node.id}" cannot place ${findings.length} of its labels without overlap on the 0-100 canvas: ${detail}. Widths are measured in the face this page renders labels in, so they are what the page will draw — spread the colliding coordinates apart, shorten these labels, or drop the edge label.`,
            owner: "author",
          });
        }
      }
      for (const children of Object.values(node.slots ?? {})) walk(children);
    }
  };
  walk(document.nodes);
}

/**
 * Warn when a surface mark's ground is known to be restyled by the committed register — the pair
 * split r13b measured at 1:1 on the parallax CTA. Warning-only in both gate modes; see
 * mark-legibility.ts for why refusal here would be premature and the capture gate remains the
 * pixel authority.
 */
function validateMarkLegibility(document: PageDocument, ctx: CompileContext): void {
  const overridden = surfaceOverriddenComponents(document.style.registerId, document.identity.archetypeId);
  if (overridden.size === 0) return;
  for (const node of document.nodes) {
    if (!node.marks?.surface || node.marks.surface === "none") continue;
    if (!overridden.has(node.component)) continue;
    diagnostic(ctx.diagnostics, {
      code: "V7_MARK_SURFACE_OVERRIDDEN",
      nodeId: node.id,
      path: `/nodes/${node.id}/marks/surface`,
      severity: "warning",
      message: `${node.id} marks surface "${node.marks.surface}", but ${document.style.registerId}'s own styling restyles a ${node.component}'s ground — the mark's ink may land on a ground it was never paired with (r13b measured exactly this at 1:1). Trust the register's ground and drop the surface mark, or verify the capture.`,
      owner: "author",
    });
  }
}

function validateInternalAnchors(document: PageDocument, ctx: CompileContext, gate: "enforce" | "report"): void {
  // One derivation, shared with documentAnchorIndex and the session echoes. The previous inline
  // re-implementation of renderedAnchorIds sat under a comment promising the two "can never
  // disagree" — made true by construction now instead of by promise.
  const state = documentAnchorState(document);
  const { known, flat } = state;
  for (const conflict of state.conflicts) {
    // A name that cannot be honoured does not make the page invalid: the section keeps every id it
    // already had, and the contested name still resolves to the section that owns it, so no link goes
    // anywhere wrong. Refusing it cost far more than the defect — an r10 author declared "System" on
    // its SceneField, and the refusal took down the batch carrying seven nodes of copy, which then
    // failed a content obligation the page would otherwise have paid. Fourth instance of the same
    // lesson: refuse what breaks the page, report what merely goes unfulfilled.
    diagnostic(ctx.diagnostics, {
      code: "V7_CONTENT_ANCHOR_UNRESOLVED",
      nodeId: conflict.nodeId,
      path: `/nodes/${conflict.nodeId}/anchor`,
      severity: "warning",
      message: `${conflict.nodeId} asked to be named "${conflict.declared}", but ${conflict.reason}, so the name was not taken and links to it still reach that section. Name this one something else if you meant to link here.`,
      owner: "author",
    });
  }
  const generated = state.index;
  const knownList = [...known].sort().join(", ");
  // Named for what the section SAYS, which is what an author reaches for first.
  const generatedList = [...generated.keys()].sort().join(", ");
  const scan = (node: PageNode, value: unknown, path: string): void => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => scan(node, item, `${path}/${index}`));
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (key === "href" && typeof item === "string" && item.startsWith("#")) {
        const target = item.slice(1);
        if (!known.has(target) && resolveAnchor(target, generated) === undefined) {
          diagnostic(ctx.diagnostics, {
            code: "V7_CONTENT_ANCHOR_UNRESOLVED",
            nodeId: node.id,
            path: `${path}/${key}`,
            // An empty target is an ABSENCE — the author has not decided yet — and the renderer now
            // degrades it to plain text rather than emitting a link that goes nowhere. Refusing it
            // killed two live runs, because the refusal also discarded the copy in the same
            // transactional call. A NAMED target that does not resolve stays an error: that is a
            // claim about a section the page does not have.
            severity: target === "" || gate === "report" ? "warning" : "error",
            message: target === ""
              ? `${node.component} has a link with no destination yet, so it renders as plain text rather than a dead link. Give it a target when you know one: ${knownList}.`
              : `${node.component} links to "#${target}" but the page renders no such id. Link by section id (${knownList})${generatedList ? `, or by what the section says (${generatedList})` : ""}.`,
            owner: "author",
          });
        }
      } else scan(node, item, `${path}/${key}`);
    }
  };
  flat.forEach((node) => scan(node, node.props, `/nodes/${node.id}/props`));
}

/**
 * The anchor-resolution doctrine applied to content. Round 10's boards failed pages for facts the
 * briefs promised and the pages never stated — no dates, no names, no record — and nothing before
 * the blinded reviewers could catch it, because the document carried no representation of what the
 * page owed. Deciding WHAT is owed stays with the author: an obligation may be declined with a
 * reason a reviewer can weigh. But a declared obligation is a debt, and payment is decidable:
 * every `mustInclude` literal must appear in the covering node's own copy.
 */
/**
 * A stage region must be a real volume, not a label over scattered sections. Four properties make it
 * one, and each is decidable here: its members exist, they are spine sections (a slot child is staged
 * by its parent), no section is staged twice (two owners on one box, the rule placement already
 * enforces), and they are CONTIGUOUS in reading order — sections with something else between them are
 * not one room. The register's topology budget is the ceiling, as with marks.
 */
function validateStageGeometry(document: PageDocument, ctx: CompileContext): void {
  const stage = document.stage;
  if (!stage) return;
  const topLevel = document.nodes.map((node) => node.id);
  const indexOf = new Map(topLevel.map((id, index) => [id, index] as const));
  const claimed = new Map<string, string>();
  const seenRegionIds = new Set<string>();

  stage.regions.forEach((region, regionIndex) => {
    const path = `/stage/regions/${regionIndex}`;
    if (seenRegionIds.has(region.id)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_STAGE_INVALID",
        path: `${path}/id`,
        message: `Stage region id "${region.id}" is declared twice; a region id names one volume.`,
      });
      return;
    }
    seenRegionIds.add(region.id);

    const positions: number[] = [];
    for (const [nodeIndex, nodeId] of region.nodes.entries()) {
      const position = indexOf.get(nodeId);
      if (position === undefined) {
        const nested = findNodeAnywhere(document.nodes, nodeId);
        diagnostic(ctx.diagnostics, {
          code: nested ? "V7_STAGE_NODE_NOT_TOP_LEVEL" : "V7_STAGE_NODE_UNKNOWN",
          nodeId,
          path: `${path}/nodes/${nodeIndex}`,
          message: nested
            ? `Stage region "${region.id}" stages "${nodeId}", which is a slot child; a region stages page-level sections, and a slot child is staged by the section that contains it.`
            : `Stage region "${region.id}" stages "${nodeId}", which is not a section of this page. Its sections are: ${topLevel.join(", ")}.`,
        });
        continue;
      }
      const owner = claimed.get(nodeId);
      if (owner) {
        diagnostic(ctx.diagnostics, {
          code: "V7_STAGE_NODE_SHARED",
          nodeId,
          path: `${path}/nodes/${nodeIndex}`,
          message: `Section "${nodeId}" is already staged by region "${owner}"; a section belongs to one volume.`,
        });
        continue;
      }
      claimed.set(nodeId, region.id);
      positions.push(position);
    }

    if (positions.length === region.nodes.length && positions.length > 1) {
      const ordered = [...positions].sort((a, b) => a - b);
      const contiguous = ordered.every((position, index) => index === 0 || position === ordered[index - 1]! + 1);
      if (!contiguous) {
        const between = topLevel.slice(ordered[0]!, ordered[ordered.length - 1]! + 1)
          .filter((id) => !region.nodes.includes(id));
        diagnostic(ctx.diagnostics, {
          code: "V7_STAGE_NOT_CONTIGUOUS",
          path: `${path}/nodes`,
          message: `Stage region "${region.id}" skips ${between.map((id) => `"${id}"`).join(", ")}; a staged volume is a continuous run of sections. Move the intervening section out of the run, or include it.`,
        });
      }
    }

    for (const [axis, value] of [["depth", region.depth], ["hold", region.hold]] as const) {
      if (!value || value === (axis === "depth" ? "flat" : "none")) continue;
      const allowed = ctx.register.allowedStage[axis];
      if (!allowed.includes(value as never)) {
        diagnostic(ctx.diagnostics, {
          code: "V7_STAGE_REGISTER_FORBIDS",
          path: `${path}/${axis}`,
          message: `Register "${ctx.register.id}" does not admit stage ${axis} "${value}"; its budget is: ${allowed.join(", ")}.`,
        });
      }
    }
  });
}

/**
 * Resolve every step the page will scrub: the authored timeline plus the expansion of each `scroll`
 * mark. Both tiers land in one list, so the runtime, the rest pose, and the capture sampler all read
 * a single representation and cannot disagree about what this page does.
 *
 * Gates, in the order an author trips them: the register's motion axis admits a timeline at all; each
 * target exists (anchor-resolution doctrine, applied to motion); a region trigger names a region the
 * stage actually declared (which is what forces layer 1 to be declared before layer 4); values sit
 * inside the per-property range so a step cannot throw a section off-screen under a unitless number;
 * and no two steps drive the same property of the same node, because two owners of one transform is a
 * silent last-write-wins rather than a composition.
 */
function resolveChoreography(document: PageDocument, ctx: CompileContext, stagedMotionGate: "enforce" | "report"): V7Choreography | undefined {
  const budget = ctx.register.allowedChoreography;
  const declared = document.choreography?.steps ?? [];
  // Parallax is differential motion between planes of one staged volume, so it can only be expanded
  // against declared depth. A register that calls itself parallax and stages nothing renders none —
  // r8's board had exactly one parallax mark across eight pages and no page showed the effect.
  const staged = resolveStage(document.stage);
  const fromMarks = document.nodes.flatMap((node) => {
    const preset = node.marks?.scroll;
    if (!preset || preset === "none") return [];
    if (preset !== "parallax") return expandScrollPreset(node.id, preset);
    const facts = staged.byNode.get(node.id);
    if (!facts || facts.depth === "flat") {
      diagnostic(ctx.diagnostics, {
        code: "V7_MARK_INVALID",
        nodeId: node.id,
        path: "/nodes/marks/scroll",
        severity: stagedMotionGate === "report" ? "warning" : "error",
        message: `Node "${node.id}" asks for parallax, but it is ${facts ? `in a region staged "flat"` : "in no staged region"}. Parallax is depth read as motion: planes drift at different rates BECAUSE they sit at different depths. Stage the region "layered" or "deep" with this node among its planes${stagedMotionGate === "report" ? " — declaring the stage after this mark is fine, the mark keeps its place" : ""}, or use "reveal", which needs no depth.`,
      });
      return [];
    }
    return expandScrollPreset(node.id, preset, { plane: facts.plane, planes: facts.planes, depth: facts.depth });
  });
  const steps = [...fromMarks, ...declared];
  if (steps.length === 0) return undefined;

  if (budget.maxSteps === 0) {
    diagnostic(ctx.diagnostics, {
      code: "V7_CHOREO_REGISTER_FORBIDS",
      path: "/choreography",
      message: `Register "${ctx.register.id}" declares motion "${document.style.axes.motion}", which admits no choreography. Express the emphasis with marks or stage depth, which are real at rest.`,
    });
    return undefined;
  }
  if (steps.length > budget.maxSteps) {
    diagnostic(ctx.diagnostics, {
      code: "V7_CHOREO_REGISTER_FORBIDS",
      path: "/choreography/steps",
      message: `This page declares ${steps.length} choreography step(s) (including ${fromMarks.length} expanded from scroll marks); register "${ctx.register.id}" admits at most ${budget.maxSteps}.`,
    });
    return undefined;
  }

  const nodeIds = new Set<string>();
  const collect = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      nodeIds.add(node.id);
      for (const children of Object.values(node.slots ?? {})) collect(children);
    }
  };
  collect(document.nodes);
  const regionIds = new Set((document.stage?.regions ?? []).map((region) => region.id));
  const owned = new Map<string, string>();
  const seenIds = new Set<string>();
  let ok = true;

  steps.forEach((step, index) => {
    // Marks expand first, so a declared step's index in the document is offset by them; report the
    // authored path where one exists and the mark's node where it does not.
    const authoredIndex = index - fromMarks.length;
    const path = authoredIndex >= 0 ? `/choreography/steps/${authoredIndex}` : `/nodes/marks/scroll`;
    if (seenIds.has(step.id)) {
      diagnostic(ctx.diagnostics, { code: "V7_CHOREO_INVALID", path: `${path}/id`, message: `Choreography step id "${step.id}" is declared twice.` });
      ok = false;
      return;
    }
    seenIds.add(step.id);
    if (!nodeIds.has(step.target)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_CHOREO_TARGET_UNKNOWN",
        nodeId: step.target,
        path: `${path}/target`,
        message: `Choreography step "${step.id}" moves "${step.target}", which is not a node on this page.`,
      });
      ok = false;
      return;
    }
    if (!budget.properties.includes(step.property)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_CHOREO_REGISTER_FORBIDS",
        path: `${path}/property`,
        message: `Register "${ctx.register.id}" admits only ${budget.properties.join(", ")} for choreography; "${step.property}" is outside its motion budget.`,
      });
      ok = false;
      return;
    }
    if ("region" in step.trigger && !regionIds.has(step.trigger.region)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_CHOREO_TRIGGER_UNKNOWN_REGION",
        path: `${path}/trigger/region`,
        message: regionIds.size === 0
          ? `Choreography step "${step.id}" is triggered by stage region "${step.trigger.region}", but this page declares no stage. Declare the geometry first (setStage), or trigger on the target's own entry.`
          : `Choreography step "${step.id}" is triggered by stage region "${step.trigger.region}", which this page does not declare. Its regions are: ${[...regionIds].join(", ")}.`,
      });
      ok = false;
      return;
    }
    const range = V7_CHOREO_RANGE[step.property];
    for (const [edge, value] of [["from", step.from], ["to", step.to]] as const) {
      if (value < range.min || value > range.max) {
        diagnostic(ctx.diagnostics, {
          code: "V7_CHOREO_OUT_OF_RANGE",
          path: `${path}/${edge}`,
          message: `Choreography step "${step.id}" sets ${step.property} ${edge} ${value}; this property is bounded to ${range.min}–${range.max} so a step cannot move a section out of its own composition.`,
        });
        ok = false;
      }
    }
    const key = `${step.target}::${step.property}`;
    const owner = owned.get(key);
    if (owner) {
      diagnostic(ctx.diagnostics, {
        code: "V7_CHOREO_PROPERTY_CONFLICT",
        nodeId: step.target,
        path: `${path}/property`,
        message: `Step "${step.id}" and step "${owner}" both drive ${step.property} on "${step.target}"; one property of one node has one owner.`,
      });
      ok = false;
      return;
    }
    owned.set(key, step.id);
  });

  return ok ? { steps } : undefined;
}

/** Depth-first id lookup used only to tell "unknown section" apart from "staged a slot child". */
function findNodeAnywhere(nodes: readonly PageNode[], id: string): PageNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    for (const children of Object.values(node.slots ?? {})) {
      const found = findNodeAnywhere(children, id);
      if (found) return found;
    }
  }
  return undefined;
}

function validateContentObligations(document: PageDocument, ctx: CompileContext, gate: "enforce" | "report"): void {
  const obligations = document.content?.obligations;
  if (!obligations) return;
  const unpaidSeverity = gate === "report" ? ("warning" as const) : ("error" as const);
  // Every node, at any depth. Coverage asks WHERE THE WORDS ARE, and words live in slot children as
  // readily as in sections — a Text inside a Stack is exactly where an author who composed a figure
  // put its caption. Restricting this to the spine was incidental (stage regions genuinely need
  // top-level members; obligations do not), and two authors in two rounds lost an operation to it,
  // both after correctly building a nested figure and pointing coverage at the child that carries the
  // phrase. A container with no copy of its own still fails, which is the honest answer for a Stack.
  const nodesById = new Map<string, PageNode>();
  const indexNodes = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      nodesById.set(node.id, node);
      for (const children of Object.values(node.slots ?? {})) indexNodes(children);
    }
  };
  indexNodes(document.nodes);
  const seen = new Set<string>();
  obligations.forEach((obligation, index) => {
    const path = `/content/obligations/${index}`;
    if (seen.has(obligation.id)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_CONTENT_OBLIGATION_INVALID",
        path,
        message: `Obligation id "${obligation.id}" is declared twice; each debt needs one owner.`,
        owner: "author",
      });
      return;
    }
    seen.add(obligation.id);
    if ("declined" in obligation.coverage) return;
    const node = nodesById.get(obligation.coverage.nodeId);
    if (!node) {
      diagnostic(ctx.diagnostics, {
        code: "V7_CONTENT_OBLIGATION_UNKNOWN_NODE",
        path,
        severity: unpaidSeverity,
        message: `Obligation "${obligation.id}" says node "${obligation.coverage.nodeId}" pays it, but no such node exists.`,
        owner: "author",
      });
      return;
    }
    const strings: string[] = [];
    collectCopyStrings(node.props, strings);
    const text = strings.join(" ").toLowerCase();
    // A container that fails the own-props rule gets a message that names the fix, not just the
    // rule. r13's fog author covered "documentary photo sequence" with a Stack whose literal lived
    // in a slot child; every call was accepted and the page died at release with a message that
    // never said WHERE the words actually were. The scan below finds them.
    const childCarrying = (literal: string): PageNode | undefined => {
      const needle = literal.toLowerCase();
      const walk = (children: readonly PageNode[]): PageNode | undefined => {
        for (const child of children) {
          const own: string[] = [];
          collectCopyStrings(child.props, own);
          if (own.join(" ").toLowerCase().includes(needle)) return child;
          const nested = walk(Object.values(child.slots ?? {}).flat());
          if (nested) return nested;
        }
        return undefined;
      };
      return walk(Object.values(node.slots ?? {}).flat());
    };
    const isContainer = Object.values(node.slots ?? {}).some((children) => children.length > 0);
    for (const literal of obligation.mustInclude) {
      if (text.includes(literal.toLowerCase())) continue;
      const carrier = isContainer ? childCarrying(literal) : undefined;
      const message = carrier
        ? `The page owes "${obligation.fact}" and names ${node.id} to pay it, but coverage reads only a node's own copy and ${node.id} is a container — "${literal}" lives in its child "${carrier.id}". Point the coverage at ${carrier.id}.`
        : isContainer
          ? `The page owes "${obligation.fact}" and names ${node.id} to pay it, but "${literal}" appears nowhere in that node's own copy — and ${node.id} is a container; its children's words never count for their parent. Name the child that carries "${literal}", or put the words in a child and cover that.`
          : `The page owes "${obligation.fact}" and names ${node.id} to pay it, but "${literal}" appears nowhere in that node's copy. State it there, move the coverage, or decline the obligation with a reason.`;
      diagnostic(ctx.diagnostics, {
        code: "V7_CONTENT_OBLIGATION_UNPAID",
        nodeId: node.id,
        path,
        severity: unpaidSeverity,
        message,
        owner: "author",
      });
    }
    if (obligation.kind === "artifact") {
      if (!obligation.provenance) {
        // Gate-riding since r13: report at mutations, enforce at release. The original warning-only
        // stance existed for pre-provenance documents that r12-style retrospective rounds would
        // re-render; r12's RESULT declared that design dead (frozen boards rot), and r13's fresh
        // board showed every author on BOTH arms declaring provenance unprompted — the corpus this
        // deferred to now exists. Pre-provenance archival documents will fail a release compile at
        // HEAD, which is the same honesty the harness-leak rule already applies to them.
        diagnostic(ctx.diagnostics, {
          code: "V7_CONTENT_PROVENANCE_UNDECLARED",
          nodeId: node.id,
          path,
          severity: unpaidSeverity,
          message: `"${obligation.fact}" is an artifact debt with no declared provenance. If its specifics come from the brief, declare provenance: "brief" (the audit will hold every number and name to that). If they are invented scaffold — which is legitimate for a comp — declare provenance: "illustrative" so a reader, a reviewer, or a client can tell.`,
          owner: "author",
        });
      }
      const shortfall = artifactShortfall(node);
      if (shortfall) {
        diagnostic(ctx.diagnostics, {
          code: "V7_CONTENT_OBLIGATION_UNBUILT",
          nodeId: node.id,
          path,
          severity: unpaidSeverity,
          message: `The page owes "${obligation.fact}" as something a visitor can read off the page, and names ${node.id} to carry it, but ${shortfall} Naming the deliverable is not building it: put the thing itself in a component that renders it, move the coverage to one that does, or decline the obligation with a reason a reviewer can weigh.`,
          owner: "author",
        });
      }
    }
  });
}

/**
 * Components that can carry an artifact, and the least payload that makes each one the thing rather
 * than a label for it.
 *
 * The `DataLedger` numbers are chosen against the engine's own scaffold, not picked for roundness:
 * the seeded placeholder is exactly 2 columns by 4 rows of restated brief phrases, so a 3-column
 * floor is one the scaffold cannot clear and a real table clears without trying. That is the whole
 * mechanism — the arithmetic difference between naming and building.
 */
export const ARTIFACT_PAYLOAD: Readonly<Record<string, (node: PageNode) => string | undefined>> = {
  DataLedger: (node) => {
    const columns = Array.isArray(node.props["columns"]) ? node.props["columns"].length : 0;
    const rows = Array.isArray(node.props["rows"]) ? node.props["rows"].length : 0;
    if (columns < 3) return `it is a ${columns}-column table, which is an index of subjects rather than the data itself (three columns is the floor).`;
    if (rows < 3) return `it carries only ${rows} row${rows === 1 ? "" : "s"} (three is the floor).`;
    return undefined;
  },
  Diagram: (node) => {
    const nodes = Array.isArray(node.props["nodes"]) ? node.props["nodes"].length : 0;
    return nodes < 3 ? `it plots ${nodes} place${nodes === 1 ? "" : "s"}, which is a caption with a line through it rather than a plan (three is the floor).` : undefined;
  },
  StatBand: (node) => {
    const items = Array.isArray(node.props["items"]) ? node.props["items"].length : 0;
    return items < 3 ? `it shows ${items} metric${items === 1 ? "" : "s"} (three is the floor).` : undefined;
  },
  DataFigure: (node) => {
    const series = Array.isArray(node.props["series"]) ? node.props["series"].length : 0;
    return series < 3 ? `it plots ${series} point${series === 1 ? "" : "s"} (three is the floor).` : undefined;
  },
  TelemetryRail: (node) => {
    const readouts = Array.isArray(node.props["readouts"]) ? node.props["readouts"].length : 0;
    return readouts < 3 ? `it shows ${readouts} readout${readouts === 1 ? "" : "s"} (three is the floor).` : undefined;
  },
  Gallery: (node) => {
    const items = node.slots?.["items"]?.length ?? 0;
    return items < 2 ? `it holds ${items} image${items === 1 ? "" : "s"} (two is the floor).` : undefined;
  },
  MediaSection: (node) => (
    Object.keys(node.bindings?.assets ?? {}).length === 0 ? "it has no asset bound to it, so there is nothing to look at." : undefined
  ),
};

/** Why this node does not yet constitute the artifact, or undefined if it does. */
export function artifactShortfall(node: PageNode): string | undefined {
  const check = ARTIFACT_PAYLOAD[node.component];
  if (!check) {
    return `${node.component} renders copy, not evidence — it can say the thing but cannot show it.`;
  }
  return check(node);
}

function compileProps(node: PageNode, definition: ComponentDefinition, path: string, ctx: CompileContext): Record<string, unknown> | undefined {
  // A generated slug is a name for a section, not an element: the DOM keeps its own ids, and the href
  // is normalized to whatever the page really emits. Nothing renders differently, so no layout can
  // shift on the strength of an author's link.
  const props = normalizeAnchors({ ...definition.defaults, ...node.props }, (target) => ctx.anchorIndex && resolveAnchor(target, ctx.anchorIndex));
  if (containsOrchestrationCopy(props)) {
    diagnostic(ctx.diagnostics, {
      code: "V7_CONTENT_ORCHESTRATION_LEAK",
      nodeId: node.id,
      path: `${path}/props`,
      message: `${node.component} contains request-language copy. Extract product content instead of echoing the authoring prompt.`,
      owner: "author",
    });
  }
  const harness = findHarnessProvenanceCopy(props);
  if (harness) {
    diagnostic(ctx.diagnostics, {
      code: "V7_CONTENT_HARNESS_LEAK",
      nodeId: node.id,
      path: `${path}/props`,
      message: `${node.component} states how the page was generated ("${harness}"). Describe the product, not the renderer; reproducibility stays in data-asa-scene-seed.`,
      owner: "author",
    });
  }
  if (Value.Check(definition.propsSchema, props)) return props;
  for (const error of Value.Errors(definition.propsSchema, props)) {
    diagnostic(ctx.diagnostics, {
      code: "V7_COMPONENT_PROPS_INVALID",
      nodeId: node.id,
      path: `${path}/props${error.path}`,
      message: `${node.component}: ${error.message}`,
    });
  }
  return undefined;
}


/** The narrowest span that can carry display copy without fracturing words. Below roughly a quarter
 *  of the field, a heading wraps mid-word — the defect the capture gate reports as
 *  `h1 word "observability" fragments across lines`. Refusing it here costs nothing; discovering it
 *  costs a full render. */
const MIN_LEGIBLE_TEXT_SPAN_RATIO = 0.25;
/** Display-bearing sections set type with `clamp()` against the viewport, so they need far more of
 *  the field than body copy does. Calibrated to what the capture gate actually reported: 4-, 5-, and
 *  6-of-12 Heroes all fracture "Understand" at the wide viewport while 7 renders clean. The rule that
 *  falls out is simple and worth stating plainly: a display-bearing section must hold the MAJORITY of
 *  the field. Every tightening here came from a capture the gate refused, never from a guess. */
const MIN_LEGIBLE_DISPLAY_SPAN_RATIO = 0.58;
const DISPLAY_BEARING_COMPONENTS = new Set(["Hero", "EditorialMasthead"]);
/**
 * The same idea for placement, plus `CTA`. A CTA is a band whose entire content is a display headline
 * and a button, which is why both round-4 reviewers independently failed the one page that inset it —
 * Field never had to rule on CTA because a CTA is not usually a Field child, but placement reaches it.
 */
/** Exported so the authoring surface can refuse to OFFER what this file would always refuse to
 * accept: rounds 8 and 9 each spent two author operations discovering that inset display type is
 * illegal, from a schema that happily listed it. */
export const DISPLAY_BEARING_PLACEMENT_COMPONENTS = new Set([...DISPLAY_BEARING_COMPONENTS, "CTA"]);
const TEXT_BEARING_COMPONENTS = new Set([
  "Heading", "Text", "Hero", "EditorialMasthead", "ArticleBody", "StoryIndex", "FeatureGrid", "CTA",
]);

/**
 * Validates a Field's geometry against the identity's column field. Every check is arithmetic over
 * declared values — no rendering — so an unbuildable composition never reaches a capture.
 */
function validateFieldGeometry(node: PageNode, path: string, ctx: CompileContext): void {
  const spans = (node.props as { spans?: unknown } | undefined)?.spans;
  if (!Array.isArray(spans) || spans.some((span) => !Number.isInteger(span))) return; // schema already reported it
  const children = node.slots?.children ?? [];

  if (spans.length !== children.length) {
    diagnostic(ctx.diagnostics, {
      code: "V7_FIELD_SPANS_INVALID",
      nodeId: node.id,
      path: `${path}/props/spans`,
      message: `Field declares ${spans.length} span(s) for ${children.length} child area(s); the mapping must be one to one.`,
    });
    return;
  }

  const total = spans.reduce((sum: number, span: number) => sum + span, 0);
  if (total > ctx.columns) {
    diagnostic(ctx.diagnostics, {
      code: "V7_FIELD_SPANS_INVALID",
      nodeId: node.id,
      path: `${path}/props/spans`,
      message: `Field spans total ${total}, which overflows the identity's ${ctx.columns}-column field.`,
    });
    return;
  }

  spans.forEach((span: number, index: number) => {
    const child = children[index];
    if (!child) return;
    const isDisplay = DISPLAY_BEARING_COMPONENTS.has(child.component);
    if (!isDisplay && !TEXT_BEARING_COMPONENTS.has(child.component)) return;
    const ratio = isDisplay ? MIN_LEGIBLE_DISPLAY_SPAN_RATIO : MIN_LEGIBLE_TEXT_SPAN_RATIO;
    const minimum = Math.max(1, Math.ceil(ctx.columns * ratio));
    if (span >= minimum) return;
    diagnostic(ctx.diagnostics, {
      code: "V7_FIELD_SPAN_ILLEGIBLE",
      nodeId: node.id,
      path: `${path}/props/spans/${index}`,
      message: `${child.component} occupies ${span} of ${ctx.columns} columns; ${isDisplay ? "display" : "text"}-bearing areas need at least ${minimum} or copy fractures mid-word.`,
    });
  });

  // A register that declares a single-column topology has committed to one; an asymmetric field
  // there is a contradiction of the identity, not a decoration of it.
  if (ctx.register.layout.paneTopology === "single-column") {
    diagnostic(ctx.diagnostics, {
      code: "V7_FIELD_TOPOLOGY_INCOMPATIBLE",
      nodeId: node.id,
      path,
      message: `Register "${ctx.register.id}" declares a single-column topology, which cannot host a proportional Field.`,
    });
  }
}

/**
 * Warns when display text cannot hold the display floor within the stylesheet's container-fit cap.
 *
 * The renderer's cap keeps overlong display type from colliding or escaping, but it degrades
 * silently: the text renders below the clamp minimum the engine itself defines as display scale, and
 * the author never learns the composition was the problem. This pass runs the same arithmetic at
 * compile time so the author is told — and told what would fix it — while the page still compiles,
 * because the safety net does render. A warning is a negotiation; the silent shrink was an override.
 *
 * Share context mirrors the CSS exactly: a Field column's share is span/total, it persists through
 * non-Field containers the way the inherited custom property does, and a nested Field replaces it
 * rather than compounding — the innermost field wins in both places.
 */
/**
 * Column share per node id, by the same walk validateDisplayFit uses: a Field column's share is
 * span/total, it persists through non-Field containers the way the inherited custom property does,
 * and a nested Field replaces it — the innermost field wins. Exported so the authoring surface can
 * compute copy budgets from the same geometry the compiler warns with.
 */
export function resolveColumnShares(nodes: readonly PageNode[]): Map<string, number> {
  const shares = new Map<string, number>();
  const walk = (node: PageNode, share: number): void => {
    shares.set(node.id, share);
    const spans = node.component === "Field" ? (node.props as { spans?: unknown } | undefined)?.spans : undefined;
    const children = node.slots?.children;
    if (Array.isArray(spans) && spans.every((span) => Number.isInteger(span) && (span as number) > 0) &&
        Array.isArray(children) && children.length === spans.length) {
      const total = (spans as number[]).reduce((sum, span) => sum + span, 0);
      children.forEach((child, index) => walk(child, (spans as number[])[index]! / total));
      return;
    }
    for (const slotChildren of Object.values(node.slots ?? {})) slotChildren.forEach((child) => walk(child, share));
  };
  nodes.forEach((node) => walk(node, 1));
  return shares;
}

/**
 * The word half of container fit: wrapping absorbs long COPY, but a single unbroken word either fits
 * its measure or the stylesheet's word cap shrinks the type to make it fit. The shrink is safe — the
 * render stays clean — but silent, so a word that forces the type under the role's floor costs a
 * warning naming the word. The 23/96 sweep failures ("photolithography" at narrow) all reduce to this.
 */
function validateWordFit(node: PageNode, path: string, text: string, share: number, floorPx: number, roleLabel: string, ctx: CompileContext): void {
  const wordChars = longestDisplayToken(text);
  const fit = assessDisplayWordFit(wordChars, share, floorPx);
  if (fit.feasible) return;
  const word = text.split(/\s+/u).reduce((longest, token) => (token.length > longest.length ? token : longest), "");
  diagnostic(ctx.diagnostics, {
    code: "V7_DISPLAY_TEXT_INFEASIBLE",
    severity: "warning",
    nodeId: node.id,
    path,
    message: `${node.component} "${node.id}" carries "${word}" (${wordChars} characters) in ${roleLabel} type; a word this long cannot wrap, so at the ${fit.bindingViewport} viewport the word cap shrinks the type to ~${Math.round(fit.wordCapPx)}px, under the ${floorPx}px ${roleLabel} floor. Use a word of ≤${fit.maxWordChars} characters, hyphenate it yourself, or move the idea into supporting copy.`,
  });
}

function validateDisplayFit(node: PageNode, path: string, ctx: CompileContext, share = 1): void {
  if (node.component === "Heading") {
    const definition = ctx.catalog.get(node.component);
    const variant = node.variant ?? ctx.register.recipes?.[node.component]?.defaultVariant ?? definition?.defaultVariant;
    const text = (node.props as { text?: unknown } | undefined)?.text;
    if (variant === "display" && typeof text === "string" && text.length > 0) {
      const fit = assessDisplayFit(text.length, share);
      if (!fit.feasible) {
        const remedy = fit.columnBound
          ? `Shorten it to ≤${fit.maxChars} characters, widen its column to ≥${Math.ceil(fit.minShare * ctx.columns)} of ${ctx.columns} spans, or use variant "section".`
          : `Shorten it to ≤${fit.maxChars} characters or use variant "section".`;
        diagnostic(ctx.diagnostics, {
          code: "V7_DISPLAY_TEXT_INFEASIBLE",
          severity: "warning",
          nodeId: node.id,
          path: `${path}/props/text`,
          message: `Heading "${node.id}" sets ${text.length} characters of display type${share < 1 ? ` in a column occupying ${Math.round(share * 100)}% of its field` : ""}; at the ${fit.bindingViewport} viewport the container-fit cap lands at ~${Math.round(fit.bindingCapPx)}px, under the ${V7_DISPLAY_FIT.floorPx}px display floor, so it will render below display scale. ${remedy}`,
        });
      }
      validateWordFit(node, `${path}/props/text`, text, share, V7_DISPLAY_FIT.floorPx, "display", ctx);
    }
    return;
  }
  for (const role of V7_DISPLAY_COPY_ROLES) {
    if (role.floorPx === undefined || node.component !== role.component) continue;
    const value = node.props[role.property];
    if (typeof value === "string" && value.length > 0) {
      validateWordFit(node, `${path}/props/${role.property}`, value, share, role.floorPx, "headline", ctx);
    }
  }
  const spans = node.component === "Field" ? (node.props as { spans?: unknown } | undefined)?.spans : undefined;
  const children = node.slots?.children;
  if (Array.isArray(spans) && spans.every((span) => Number.isInteger(span) && (span as number) > 0) &&
      Array.isArray(children) && children.length === spans.length) {
    const total = (spans as number[]).reduce((sum, span) => sum + span, 0);
    children.forEach((child, index) => {
      validateDisplayFit(child, `${path}/slots/children/${index}`, ctx, (spans as number[])[index]! / total);
    });
    return;
  }
  for (const [slotName, slotChildren] of Object.entries(node.slots ?? {})) {
    slotChildren.forEach((child, index) => validateDisplayFit(child, `${path}/slots/${slotName}/${index}`, ctx, share));
  }
}

/**
 * Validates spine placement. Order is `moveNode`, proportion is `Field`, and this is the third axis:
 * where a section sits in the page's own rhythm. Every check is arithmetic or set membership over
 * declared values, so an impossible composition costs a compile rather than a render.
 */
/**
 * Marks are checked exactly like placement: the vocabulary is closed, the component must be able to
 * express the axis, and the register's own budget is the ceiling. Every refusal names the values that
 * WOULD work, because a diagnostic an author cannot act on is a dead end.
 */
function validateNodeMarks(node: PageNode, path: string, isTopLevel: boolean, ctx: CompileContext): void {
  const marks = node.marks;
  if (!marks) return;
  const supported = supportedMarkAxes(node.component);
  for (const axis of V7_MARK_AXES) {
    const value = marks[axis];
    if (value === undefined) continue;
    const vocabulary = V7_MARK_VOCABULARY[axis];
    if (!vocabulary.includes(value)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_MARK_INVALID",
        nodeId: node.id,
        path: `${path}/marks/${axis}`,
        message: `"${value}" is not a ${axis} mark. Use one of: ${vocabulary.join(", ")}.`,
      });
      continue;
    }
    // "none" is the absence of the mark, so it is always expressible — refusing it would make
    // explicitly declaring today's rendering an error.
    if (value === "none") continue;
    if (!supported.includes(axis)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_MARK_UNSUPPORTED_COMPONENT",
        nodeId: node.id,
        path: `${path}/marks/${axis}`,
        message: `${node.component} cannot express a ${axis} mark; it owns no box for one. It supports: ${supported.join(", ")}.`,
      });
      continue;
    }
    if (!isTopLevel && SPINE_ONLY_MARK_AXES.includes(axis)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_MARK_NOT_TOP_LEVEL",
        nodeId: node.id,
        path: `${path}/marks/${axis}`,
        message: `${node.component} is a slot child, so it has no neighbouring section to meet; a ${axis} mark belongs to the page-level section that contains it.`,
      });
      continue;
    }
    const allowed = ctx.register.allowedMarks[axis];
    if (!allowed.includes(value)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_MARK_REGISTER_FORBIDS",
        nodeId: node.id,
        path: `${path}/marks/${axis}`,
        message: `Register "${ctx.register.id}" does not admit ${axis} "${value}"; its budget for this axis is: ${allowed.join(", ")}.`,
      });
    }
  }
}

function validateNodePlacement(node: PageNode, path: string, isTopLevel: boolean, ctx: CompileContext): void {
  const placement = node.placement;
  if (placement === undefined) return;
  if (!V7_PLACEMENTS.includes(placement)) {
    diagnostic(ctx.diagnostics, {
      code: "V7_PLACEMENT_INVALID",
      nodeId: node.id,
      path: `${path}/placement`,
      message: `"${String(placement)}" is not a governed placement. Use one of: ${V7_PLACEMENTS.join(", ")}.`,
    });
    return;
  }
  if (!isTopLevel) {
    // A slot child is positioned by its parent (a Field's spans, a Gallery's strip). Letting it also
    // claim a page-level placement would put two owners on one box.
    diagnostic(ctx.diagnostics, {
      code: "V7_PLACEMENT_NOT_TOP_LEVEL",
      nodeId: node.id,
      path: `${path}/placement`,
      message: `${node.component} is a slot child; placement belongs to the section that contains it.`,
    });
    return;
  }
  // A register that declares one column has committed to one. Offsetting or bleeding a section there
  // contradicts the identity rather than decorating it — the same rule Field already enforces.
  if (ctx.register.layout.paneTopology === "single-column" && placement !== "flow") {
    diagnostic(ctx.diagnostics, {
      code: "V7_PLACEMENT_TOPOLOGY_INCOMPATIBLE",
      nodeId: node.id,
      path: `${path}/placement`,
      message: `Register "${ctx.register.id}" declares a single-column topology, which admits only "flow" placement.`,
    });
  }
  // `inset` is a reading measure — `width:min(100%,68ch)`, roughly 47% of a 1440 viewport. That is right
  // for prose and wrong for a section that sets display type, and the engine already says so elsewhere:
  // Field refuses a display-bearing child below MIN_LEGIBLE_DISPLAY_SPAN_RATIO of the field, on the rule
  // that display copy must hold the MAJORITY. Placement is the other route to the same geometry and had
  // no such check, so round 4's two `inset` pages were failed by both blinded reviewers for it and by
  // nobody for anything else — "a 672px island in a 1440px viewport where the headline breaks to four
  // lines and the primary button label wraps to three". One rule, both paths.
  if (placement === "inset" && DISPLAY_BEARING_PLACEMENT_COMPONENTS.has(node.component)) {
    diagnostic(ctx.diagnostics, {
      code: "V7_PLACEMENT_DISPLAY_TOO_NARROW",
      nodeId: node.id,
      path: `${path}/placement`,
      message: `${node.component} sets display type, so "inset" (a ${V7_INSET_MEASURE_CH}ch reading measure) leaves it below the ${Math.round(MIN_LEGIBLE_DISPLAY_SPAN_RATIO * 100)}% of the field display copy requires. Use "flow" or "full-bleed".`,
    });
  }
}

function compileNode(node: PageNode, path: string, parent: ComponentDefinition | undefined, slotName: string | undefined, ctx: CompileContext): CompiledNode | undefined {
  const definition = ctx.catalog.get(node.component);
  if (!definition) {
    diagnostic(ctx.diagnostics, {
      code: "V7_COMPONENT_UNKNOWN",
      nodeId: node.id,
      path: `${path}/component`,
      message: `Component "${node.component}" is not in the approved v7 catalog.`,
    });
    return undefined;
  }

  if (node.componentVersion !== definition.version) {
    diagnostic(ctx.diagnostics, {
      code: "V7_COMPONENT_VERSION_UNSUPPORTED",
      nodeId: node.id,
      path: `${path}/componentVersion`,
      message: `${node.component}@${node.componentVersion} is unavailable; catalog version is ${definition.version}.`,
    });
  }

  if (parent && slotName) {
    const slot = parent.slots[slotName];
    if (slot && !slot.allowedComponents.includes(node.component)) {
      diagnostic(ctx.diagnostics, {
        code: "V7_SLOT_CHILD_INVALID",
        nodeId: node.id,
        path,
        message: `${node.component} is not allowed in ${parent.name}.${slotName}.`,
      });
    }
  }

  // Register taste first, then the archetype's, then whatever the catalog grants everywhere. The
  // last rung exists so a capability the catalog owns is not gated on 24 profiles opting into it.
  const recipe = ctx.register.recipes[node.component] ?? ctx.profile.recipes[node.component] ?? definition.defaultRecipe;
  if (!recipe) {
    diagnostic(ctx.diagnostics, {
      code: "V7_COMPONENT_ARCHETYPE_INCOMPATIBLE",
      nodeId: node.id,
      path: `${path}/component`,
      message: `${node.component} has no approved recipe for ${ctx.profile.archetypeId}/${ctx.register.id}.`,
    });
    return undefined;
  }

  const variant = node.variant ?? recipe.defaultVariant ?? definition.defaultVariant;
  if (!definition.variants.some((candidate) => candidate.id === variant)) {
    diagnostic(ctx.diagnostics, {
      code: "V7_COMPONENT_VARIANT_INVALID",
      nodeId: node.id,
      path: `${path}/variant`,
      message: `Variant "${variant}" does not exist on ${node.component}.`,
    });
  } else if (!recipe.allowedVariants.includes(variant)) {
    diagnostic(ctx.diagnostics, {
      code: "V7_COMPONENT_ARCHETYPE_INCOMPATIBLE",
      nodeId: node.id,
      path: `${path}/variant`,
      message: `${node.component}.${variant} is not approved for ${ctx.profile.archetypeId}/${ctx.register.id}.`,
    });
  }

  const props = compileProps(node, definition, path, ctx);
  const compiledSlots: Record<string, readonly CompiledNode[]> = {};
  const suppliedSlots = node.slots ?? {};
  const suppliedAssets = node.bindings?.assets ?? {};

  for (const [name, assetSlot] of Object.entries(definition.assetSlots ?? {})) {
    if (assetSlot.required && !suppliedAssets[name]) {
      diagnostic(ctx.diagnostics, {
        code: "V7_ASSET_SLOT_REQUIRED",
        nodeId: node.id,
        path: `${path}/bindings/assets/${name}`,
        message: `${node.component}.${name} requires an asset binding.`,
      });
    }
  }

  for (const [name, binding] of Object.entries(suppliedAssets)) {
    const assetSlot = definition.assetSlots?.[name];
    if (!assetSlot) {
      diagnostic(ctx.diagnostics, {
        code: "V7_ASSET_SLOT_UNKNOWN",
        nodeId: node.id,
        path: `${path}/bindings/assets/${name}`,
        message: `${node.component} has no asset slot named "${name}".`,
      });
      continue;
    }
    if (assetSlot.alt === "required" && !binding.alt?.trim()) {
      diagnostic(ctx.diagnostics, {
        code: "V7_COMPONENT_PROPS_INVALID",
        nodeId: node.id,
        path: `${path}/bindings/assets/${name}/alt`,
        message: `${node.component}.${name} requires meaningful alternative text.`,
      });
    }
  }

  for (const name of Object.keys(suppliedSlots)) {
    if (!definition.slots[name]) {
      diagnostic(ctx.diagnostics, {
        code: "V7_SLOT_UNKNOWN",
        nodeId: node.id,
        path: `${path}/slots/${name}`,
        message: `${node.component} has no slot named "${name}".`,
      });
    }
  }

  for (const [name, slot] of Object.entries(definition.slots)) {
    const children = suppliedSlots[name] ?? [];
    if (children.length < slot.min || children.length > slot.max) {
      diagnostic(ctx.diagnostics, {
        code: "V7_SLOT_CARDINALITY",
        nodeId: node.id,
        path: `${path}/slots/${name}`,
        message: `${node.component}.${name} requires ${slot.min}–${slot.max} children; received ${children.length}.`,
      });
    }
    compiledSlots[name] = children.flatMap((child, index) => {
      const compiled = compileNode(child, `${path}/slots/${name}/${index}`, definition, name, ctx);
      return compiled ? [compiled] : [];
    });
  }

  if (node.component === "Field") validateFieldGeometry(node, path, ctx);
  validateNodePlacement(node, path, parent === undefined, ctx);
  validateNodeMarks(node, path, parent === undefined, ctx);
  if (node.composition) {
    for (const finding of auditNodeComposition(node.composition)) diagnostic(ctx.diagnostics, {
      code: "V7_COMPOSITION_INVALID", nodeId: node.id, path: `${path}/composition${finding.path}`, message: finding.message,
    });
    if (node.composition.mode === "layer" && Object.values(node.slots ?? {}).flat().length < 2) diagnostic(ctx.diagnostics, {
      code: "V7_COMPOSITION_INVALID", nodeId: node.id, path: `${path}/composition/mode`, message: "Layer composition requires at least two governed slot children to overlap.",
    });
  }

  ctx.sourceMap[node.id] = path;
  if (!props || ctx.diagnostics.some((item) => item.nodeId === node.id && item.severity === "error")) return undefined;

  const marks = activeMarks(node.marks);
  const placed = Boolean(node.placement && node.placement !== "flow");
  return {
    id: node.id,
    component: node.component,
    componentVersion: definition.version,
    variant,
    // Stamped here because this is the only place resolution happens: `variant` above falls back to
    // the register recipe and then the catalog, and once it has, nothing downstream can tell an
    // authored choice from an inherited one. Taste gates need that difference; legality gates do not.
    origin: {
      variant: node.variant === undefined ? "inherited" : "authored",
      marks: marks ? "authored" : "absent",
      placement: placed ? "authored" : "absent",
      anchor: node.anchor === undefined ? "absent" : "authored",
      ...(node.composition ? { composition: "authored" as const } : {}),
    },
    recipe,
    props,
    bindings: node.bindings ?? {},
    ...(node.placement && node.placement !== "flow" ? { placement: node.placement } : {}),
    // Only marks that actually change the rendering travel: an axis explicitly set to "none" is the
    // default, and emitting it would put a meaningless attribute in the DOM and the screenshots.
    ...(marks ? { marks } : {}),
    ...(node.composition ? { composition: structuredClone(node.composition) } : {}),
    slots: compiledSlots,
  };
}

/** The declared marks minus every axis whose value is the default, or undefined if none remain. */
function activeMarks(marks: PageNode["marks"]): PageNode["marks"] | undefined {
  if (!marks) return undefined;
  const active = Object.fromEntries(
    V7_MARK_AXES.flatMap((axis) => (marks[axis] && marks[axis] !== "none" ? [[axis, marks[axis]]] : [])),
  ) as PageNode["marks"];
  return active && Object.keys(active).length > 0 ? active : undefined;
}

export interface CompileOptions {
  catalog?: ComponentCatalog;
  artistryCapabilities?: ArtistryCapabilityCatalog;
  /** Explicitly for isolated catalog/workshop renders; product compilation is enforce by default. */
  distinctivenessGate?: "enforce" | "report";
  /**
   * "report" keeps unpaid obligations as warnings so incremental authoring can declare debts before
   * the copy that pays them exists — under "enforce", two outstanding debts could never be paid one
   * transactional operation at a time. Release compilation is enforce by default.
   */
  contentObligationGate?: "enforce" | "report";
  /**
   * "report" keeps an unstaged parallax mark as a warning, for exactly the reason obligations do.
   * Depth and the mark that reads it are two declarations, and under "enforce" they can never both
   * be made one transactional operation at a time: whichever comes first is refused and lost. Round 9
   * measured that cost — an author staged a legal three-plane region and ended with no parallax mark,
   * because it had marked first and the refusal is permanent. Release compilation is enforce.
   */
  stagedMotionGate?: "enforce" | "report";
  /**
   * "report" exists here for a different reason than the two above: a Diagram's geometry is
   * self-contained in one setProps, so no cross-operation ordering needs the grace. The reason is
   * the r10 batch lesson — an enforced refusal at mutation rolls back every unrelated edit the
   * same transactional call carried, and r13 showed the author self-corrects given any signal. The
   * end-of-loop compile and every release path enforce with defaults, so an ignored warning
   * becomes a readable compile refusal at replay — never a dead cell at capture, which is what
   * both r13 on-axis treatment cells became. Like the provenance gate, enforce-by-default means
   * archival documents with infeasible diagrams fail a release compile at HEAD; that is the same
   * honesty stance, recorded there.
   */
  diagramLabelGate?: "enforce" | "report";
  /**
   * "report" keeps an unresolved internal link as a warning, for the third time and the same reason.
   * A link and the section it names are two declarations; under "enforce" an author that writes a nav
   * before naming its targets is refused, though the finished page is valid. An r10 author spent
   * operations splitting one batch into four solely to order around it. Release is enforce.
   */
  internalAnchorGate?: "enforce" | "report";
  /**
   * The CSS font-family the page renders diagram labels in (`tokens.typography.bodyFamily`, as the
   * renderer emits it). Given it, label widths are that face's measured advances; without it they
   * are the widest any governed body face gives — conservative, so a compile with no design system
   * refuses more than it must rather than less. Callers that hold a design system should pass it.
   */
  bodyFamily?: string;
  layoutStructure?: LayoutStructure;
  /** The identity's column field (`tokens.grid.columns`), the denominator for Field spans. Defaults
   *  to the layout grammar's own 12 so catalog and workshop renders compile without a design system. */
  columns?: number;
}

export function compilePageDocument(input: unknown, options: CompileOptions = {}): CompileResult {
  const migrated = migratePageDocument(input);
  if (!migrated.ok || !migrated.value) return { ok: false, diagnostics: migrated.diagnostics };
  const document: PageDocument = migrated.value;
  const profile = getArchetypeProfile(document.identity.archetypeId);
  if (!profile) {
    return {
      ok: false,
      diagnostics: [{
        code: "V7_ARCHETYPE_UNKNOWN",
        severity: "error",
        owner: "document",
        path: "/identity/archetypeId",
        message: `No v7 archetype profile exists for "${document.identity.archetypeId}".`,
      }],
    };
  }

  const register = profile.registers.find((candidate) => candidate.id === document.style.registerId);
  if (!register) {
    return { ok: false, diagnostics: [{
      code: "V7_REGISTER_UNKNOWN",
      severity: "error",
      owner: "document",
      path: "/style/registerId",
      message: `Register "${document.style.registerId}" is not governed by ${profile.archetypeId}.`,
    }] };
  }
  const styleErrors = validateStyleCommitment(document.style, register);
  if (styleErrors.length > 0) {
    return { ok: false, diagnostics: styleErrors.map((message) => ({
      code: "V7_STYLE_AXIS_INVALID" as const,
      severity: "error" as const,
      owner: "document" as const,
      path: "/style/axes",
      message,
    })) };
  }

  const catalog = options.catalog ?? V7_COMPONENT_CATALOG;
  // The column field comes from the resolved identity when present; 12 is the grammar's own default
  // and keeps compilation total for catalog/workshop renders that pass no layout.
  const columns = options.columns ?? 12;
  const ctx: CompileContext = { catalog, profile, register, columns, diagnostics: [], sourceMap: {} };
  validateDisplayCopy(document.nodes, ctx.diagnostics);
  ctx.anchorIndex = documentAnchorIndex(document);
  validateInternalAnchors(document, ctx, options.internalAnchorGate ?? "enforce");
  validateDiagramLabels(document, ctx, options.diagramLabelGate ?? "enforce", options.bodyFamily);
  validateDrawings(document, ctx);
  validateMarkLegibility(document, ctx);
  validateContentObligations(document, ctx, options.contentObligationGate ?? "enforce");
  validateStageGeometry(document, ctx);
  const choreography = resolveChoreography(document, ctx, options.stagedMotionGate ?? "enforce");
  document.nodes.forEach((node, index) => validateDisplayFit(node, `/nodes/${index}`, ctx));
  const nodes = document.nodes.flatMap((node, index) => {
    const compiled = compileNode(node, `/nodes/${index}`, undefined, undefined, ctx);
    return compiled ? [compiled] : [];
  });

  if (ctx.diagnostics.some((item) => item.severity === "error")) return { ok: false, diagnostics: ctx.diagnostics };
  const distinctiveness = assessDistinctiveness(
    document,
    nodes,
    profile,
    options.artistryCapabilities ?? EMPTY_ARTISTRY_CAPABILITY_CATALOG,
  );
  const artistryDiagnostics = options.distinctivenessGate === "report"
    // Report mode softens taste, never safety: an unapproved capability and an UNSAFE authored
    // fragment both stay errors. A fragment that failed sanitization must not become a warning
    // because the caller happened to be measuring rather than gating.
    ? distinctiveness.diagnostics.map((item) => item.code === "V7_ARTISTRY_ESCAPE_UNAPPROVED" || item.code === "V7_ARTISTRY_ESCAPE_UNSAFE"
      ? item
      : { ...item, severity: "warning" as const })
    : distinctiveness.diagnostics;
  ctx.diagnostics.push(...artistryDiagnostics);
  if (ctx.diagnostics.some((item) => item.severity === "error")) return { ok: false, diagnostics: ctx.diagnostics };
  // Resolved here, not in the renderer: the compiler owns capability access and verification, so the
  // renderer stays pure and emits only what compilation already approved, sanitized, and digested.
  const escape = resolveEscapeFragment(
    document,
    distinctiveness.assessment,
    options.artistryCapabilities ?? EMPTY_ARTISTRY_CAPABILITY_CATALOG,
  );
  if (escape.finding) {
    // Warning, not error: the page is still correct and complete without the fragment. The document
    // is not at fault, so refusing to compile it would punish the author for a catalog fault.
    ctx.diagnostics.push({
      code: "V7_ARTISTRY_ESCAPE_FRAGMENT_REFUSED",
      severity: "warning",
      owner: "catalog",
      path: "/artistry/escapeHatch",
      message: `${escape.finding}. The governed target node renders instead.`,
    });
  }
  const escapeFragment = escape.fragment;
  // Declared-illustrative substance is stamped through to the DOM and listed on the page, so the
  // declaration is inspectable everywhere the page goes — never enforced here, purely carried.
  const illustrativeIds = new Set(
    (document.content?.obligations ?? [])
      .filter((item) => item.kind === "artifact" && item.provenance === "illustrative" && "nodeId" in item.coverage)
      .map((item) => (item.coverage as { nodeId: string }).nodeId),
  );
  if (illustrativeIds.size > 0) {
    const stamp = (list: readonly CompiledNode[]): void => {
      for (const compiled of list) {
        if (illustrativeIds.has(compiled.id)) (compiled as { provenance?: "illustrative" }).provenance = "illustrative";
        for (const children of Object.values(compiled.slots)) stamp(children);
      }
    };
    stamp(nodes);
  }
  return {
    ok: true,
    diagnostics: ctx.diagnostics,
    page: {
      compilerVersion: 1,
      documentId: document.id,
      ...(illustrativeIds.size > 0 ? { illustrativeNodeIds: [...illustrativeIds].sort() } : {}),
      kind: document.kind,
      route: document.route,
      title: document.title ?? document.id,
      locale: document.locale ?? "en",
      direction: document.direction ?? "ltr",
      identity: document.identity,
      style: structuredClone(document.style),
      registerLayout: structuredClone(register.layout),
      registerMedia: resolveRegisterMediaRecipe(register.mediaRecipe, document.style.axes.mediaMode),
      ...(options.layoutStructure ? { legacyLayout: structuredClone(options.layoutStructure) } : {}),
      artistry: structuredClone(document.artistry),
      distinctiveness: distinctiveness.assessment,
      catalog: catalog.lockfile(),
      nodes,
      ...(document.stage ? { stage: structuredClone(document.stage) } : {}),
      ...(choreography ? { choreography } : {}),
      sourceMap: ctx.sourceMap,
      ...(escapeFragment ? { escapeFragment } : {}),
    },
  };
}
