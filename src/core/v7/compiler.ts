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
import { assessDisplayFit, V7_DISPLAY_FIT } from "./display-fit.js";

interface CompileContext {
  catalog: ComponentCatalog;
  /** The identity's column field — the denominator every Field span is validated against. */
  columns: number;
  profile: ArchetypeProfile;
  register: ArchetypeRegister;
  diagnostics: Diagnostic[];
  sourceMap: Record<string, string>;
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
  if (node.component === "Hero") add("headline", node.props.headline, 14);
  else if (node.component === "CTA") add("headline", node.props.headline, 14);
  else if (node.component === "EditorialMasthead") add("headline", node.props.headline, 14);
  else if (node.component === "ArticleBody") add("heading", node.props.heading, 16);
  else if (node.component === "FeatureGrid" || node.component === "StoryIndex") add("heading", node.props.heading, 10);
  else if (node.component === "Ticker" && Array.isArray(node.props.items)) {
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

function compileProps(node: PageNode, definition: ComponentDefinition, path: string, ctx: CompileContext): Record<string, unknown> | undefined {
  const props = { ...definition.defaults, ...node.props };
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
    }
    return;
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

  const recipe = ctx.register.recipes[node.component] ?? ctx.profile.recipes[node.component];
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

  ctx.sourceMap[node.id] = path;
  if (!props || ctx.diagnostics.some((item) => item.nodeId === node.id && item.severity === "error")) return undefined;

  return {
    id: node.id,
    component: node.component,
    componentVersion: definition.version,
    variant,
    recipe,
    props,
    bindings: node.bindings ?? {},
    ...(node.placement && node.placement !== "flow" ? { placement: node.placement } : {}),
    slots: compiledSlots,
  };
}

export interface CompileOptions {
  catalog?: ComponentCatalog;
  artistryCapabilities?: ArtistryCapabilityCatalog;
  /** Explicitly for isolated catalog/workshop renders; product compilation is enforce by default. */
  distinctivenessGate?: "enforce" | "report";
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
    ? distinctiveness.diagnostics.map((item) => item.code === "V7_ARTISTRY_ESCAPE_UNAPPROVED"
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
  return {
    ok: true,
    diagnostics: ctx.diagnostics,
    page: {
      compilerVersion: 1,
      documentId: document.id,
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
      sourceMap: ctx.sourceMap,
      ...(escapeFragment ? { escapeFragment } : {}),
    },
  };
}
