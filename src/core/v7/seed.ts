import { prepositionalSubject } from "./intent.js";
import type { PageDocument, PageIdentityRef, PageNode, PageStyleCommitment } from "./contracts.js";
import type { IntentPlan } from "./intent.js";
import { createDefaultArtistryIntent } from "./artistry.js";
import { getArchetypeProfile } from "./profiles.js";
import { CANONICAL_REGISTER_BY_ARCHETYPE, resolveStyleCommitment } from "./registers.js";

function defaultStyle(identity: PageIdentityRef): PageStyleCommitment {
  const profile = getArchetypeProfile(identity.archetypeId);
  const registerId = CANONICAL_REGISTER_BY_ARCHETYPE[identity.archetypeId];
  const register = profile?.registers.find((candidate) => candidate.id === registerId) ?? profile?.registers[0];
  if (!register) throw new Error(`No governed v7 register exists for ${identity.archetypeId}.`);
  return resolveStyleCommitment(register);
}

const AUTHORING_SCAFFOLD_COPY = /\b(?:issue contents?|table of contents|complete (?:lead )?article|present the article|identify the publication|establish the story|close with provenance)\b/i;

/**
 * Register commitments choose a concrete component grammar as well as an ordered
 * section blueprint. Keeping these choices in the seed makes the authored tree,
 * compiler fingerprint, and rendered composition agree; CSS is not asked to
 * disguise one shared skeleton as several registers.
 */
const REGISTER_COMPONENT_VARIANTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "illuminated-manuscript": { Navbar: "centered-ornament", Hero: "symmetric", FeatureGrid: "ornamental", MediaSection: "inset", CTA: "boxed", EditorialMasthead: "ceremonial-cover", StoryIndex: "framed-index", ArticleBody: "ceremonial-prose", Footer: "centered" },
  "ink-cavern": { Navbar: "inline", Hero: "split", FeatureGrid: "cards", MediaSection: "split", StatBand: "stacked", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "heroic-cartography": { Navbar: "inline", Hero: "poster", FeatureGrid: "geometric", MediaSection: "inset", DataLedger: "manifest", CTA: "band", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "candy-shop-maximal": { Navbar: "inline", Ticker: "marquee", Hero: "poster", Gallery: "collage", FeatureGrid: "geometric", StatBand: "monumental", CTA: "boxed", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "riso-print-restrained": { Navbar: "inline", Ticker: "status", Hero: "split", MediaSection: "split", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "columns" },
  "corporate-punk": { Navbar: "dense-index", Hero: "data-led", DataLedger: "pricing", StatBand: "stacked", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "toybox-rounded": { Navbar: "inline", Ticker: "status", Hero: "split", Gallery: "strip", FeatureGrid: "cards", CTA: "boxed", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "gray-lady": { Navbar: "dense-index", Hero: "data-led", MediaSection: "split", FeatureGrid: "ruled-list", DataLedger: "manifest", CTA: "editorial", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "yellow-press": { Navbar: "centered-ornament", Ticker: "marquee", Hero: "poster", MediaSection: "full-bleed", StatBand: "monumental", FeatureGrid: "geometric", CTA: "band", EditorialMasthead: "ceremonial-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "tabloid-1977": { Navbar: "inline", Ticker: "status", MediaSection: "full-bleed", Hero: "poster", FeatureGrid: "geometric", StatBand: "stacked", CTA: "band", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "proof-columns", Footer: "dense-index" },
  "contemporary-zine": { Navbar: "inline", Ticker: "status", Gallery: "collage", Hero: "split", FeatureGrid: "ruled-list", MediaSection: "inset", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "mainframe-green": { Navbar: "dense-index", TelemetryRail: "terminal", Hero: "data-led", DataLedger: "terminal", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "amber-workstation": { Navbar: "dense-index", Ticker: "status", TelemetryRail: "terminal", DataLedger: "terminal", Hero: "split", StatBand: "stacked", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "ansi-bbs": { Navbar: "inline", Ticker: "marquee", TelemetryRail: "terminal", Gallery: "grid", Hero: "data-led", FeatureGrid: "geometric", CTA: "band", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "terminal-refusal": { Navbar: "inline", Hero: "split", FeatureGrid: "ruled-list", DataLedger: "terminal", CTA: "editorial", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "museum-void": { Navbar: "inline", Hero: "split", SceneField: "museum-void", FeatureGrid: "ruled-list", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "arcade-neon": { Navbar: "dense-index", Ticker: "marquee", Hero: "poster", SceneField: "arcade-neon", StatBand: "monumental", FeatureGrid: "geometric", CTA: "band", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "dense-index" },
  "atmospheric-cinematic": { Navbar: "inline", Hero: "split", SceneField: "atmospheric-cinematic", MediaSection: "full-bleed", FeatureGrid: "cards", CTA: "editorial", EditorialMasthead: "ceremonial-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "wireframe-schematic": { Navbar: "dense-index", Hero: "data-led", SceneField: "wireframe-schematic", DataLedger: "timetable", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "plotter-classical": { Navbar: "centered-ornament", Hero: "split", SceneField: "plotter-field", Gallery: "strip", FeatureGrid: "ruled-list", CTA: "editorial", EditorialMasthead: "ceremonial-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "centered" },
  "shader-maximal": { Navbar: "inline", Ticker: "marquee", Hero: "poster", SceneField: "shader-field", StatBand: "monumental", FeatureGrid: "geometric", CTA: "band", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "particle-swarm": { Navbar: "inline", Hero: "split", SceneField: "particle-swarm", Gallery: "grid", FeatureGrid: "cards", CTA: "boxed", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "data-austere": { Navbar: "dense-index", Hero: "data-led", SceneField: "data-field", DataLedger: "manifest", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "incunabula": { Navbar: "centered-ornament", Hero: "split", FlowField: "incunabula-flow", FeatureGrid: "ruled-list", CTA: "editorial", EditorialMasthead: "ceremonial-cover", StoryIndex: "framed-index", ArticleBody: "ceremonial-prose", Footer: "centered" },
  "concrete-poetry": { Navbar: "inline", FlowField: "concrete-calligram", Hero: "poster", FeatureGrid: "geometric", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "lab-demo": { Navbar: "dense-index", Ticker: "status", Hero: "data-led", FlowField: "lab-flow", DataLedger: "manifest", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "editorial-luxury": { Navbar: "centered-ornament", Hero: "split", FlowField: "contour-luxury", MediaSection: "split", FeatureGrid: "cards", CTA: "editorial", EditorialMasthead: "ceremonial-cover", StoryIndex: "framed-index", ArticleBody: "ceremonial-prose", Footer: "centered" },
  "analog-decay": { Navbar: "inline", Hero: "split", SignalFrame: "analog-decay", MediaSection: "split", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "digital-violence": { Navbar: "dense-index", Ticker: "marquee", SignalFrame: "digital-violence", Hero: "poster", StatBand: "monumental", FeatureGrid: "geometric", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "fashion-broken": { Navbar: "inline", Hero: "poster", SignalFrame: "fashion-fracture", Gallery: "collage", FeatureGrid: "cards", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "terminal-haunt": { Navbar: "dense-index", Ticker: "status", Hero: "data-led", SignalFrame: "terminal-haunt", DataLedger: "terminal", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "abyssal-aquarium": { Navbar: "inline", Hero: "split", DioramaStage: "abyssal-aqua", FeatureGrid: "ruled-list", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "victorian-terrarium": { Navbar: "centered-ornament", Hero: "split", DioramaStage: "victorian-terrarium", Gallery: "strip", FeatureGrid: "cards", CTA: "boxed", EditorialMasthead: "ceremonial-cover", StoryIndex: "framed-index", ArticleBody: "ceremonial-prose", Footer: "centered" },
  "museum-habitat": { Navbar: "dense-index", DioramaStage: "museum-habitat", Hero: "data-led", DataLedger: "manifest", FeatureGrid: "ruled-list", CTA: "editorial", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "toy-diorama": { Navbar: "inline", Ticker: "marquee", Hero: "poster", DioramaStage: "toy-diorama", Gallery: "collage", FeatureGrid: "geometric", CTA: "boxed", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "patent-office-austere": { Navbar: "dense-index", InstrumentPanel: "patent-office", Hero: "data-led", DataLedger: "manifest", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "engine-room-brute": { Navbar: "dense-index", Ticker: "status", Hero: "poster", InstrumentPanel: "engine-room", StatBand: "stacked", FeatureGrid: "geometric", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "salon-opulent": { Navbar: "centered-ornament", Hero: "symmetric", InstrumentPanel: "salon-opulent", Gallery: "strip", FeatureGrid: "ornamental", CTA: "boxed", EditorialMasthead: "ceremonial-cover", StoryIndex: "framed-index", ArticleBody: "ceremonial-prose", Footer: "centered" },
  "mercury-atelier": { Navbar: "centered-ornament", Hero: "poster", SceneField: "liquid-chrome", Gallery: "strip", FeatureGrid: "cards", CTA: "boxed", EditorialMasthead: "ceremonial-cover", StoryIndex: "framed-index", ArticleBody: "ceremonial-prose", Footer: "centered" },
  "chrome-foundry": { Navbar: "dense-index", Ticker: "status", Hero: "data-led", SceneField: "liquid-chrome", DataLedger: "manifest", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "parallax-atrium": { Navbar: "inline", Hero: "split", SceneField: "depth-planes", MediaSection: "inset", FeatureGrid: "cards", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "fog-observatory": { Navbar: "dense-index", Hero: "data-led", SceneField: "depth-planes", DataLedger: "timetable", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "aetheric-weird": { Navbar: "inline", Ticker: "marquee", Hero: "split", InstrumentPanel: "aetheric-weird", DataLedger: "terminal", FeatureGrid: "cards", CTA:"editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
};

function commitRegisterComponentVariants(nodes: PageNode[], style: PageStyleCommitment): PageNode[] {
  const variants = REGISTER_COMPONENT_VARIANTS[style.registerId];
  if (!variants) return nodes;
  return nodes.map((node) => {
    const variant = variants[node.component];
    return variant ? { ...node, variant } : node;
  });
}

/**
 * In-page anchors the renderer actually emits: FeatureGrid owns `#system` and CTA owns `#start`. The nav
 * and footer previously offered "Overview" pointing at `#overview`, which no component has ever emitted,
 * so every seeded page in every family shipped a dead link in two places. Three of four round-4 authors
 * found it independently and repaired it by hand; no gate looks at hrefs. Sharing one list is what keeps
 * the two call sites from drifting apart again.
 */
const SEED_NAV_LINKS: ReadonlyArray<{ label: string; href: string }> = [
  { label: "System", href: "#system" },
  { label: "Start", href: "#start" },
];

function contentFacts(plan: IntentPlan): string[] {
  return plan.facts
    .map((fact) => fact.replace(/^and\s+/i, "").trim())
    .filter((fact) => fact && !AUTHORING_SCAFFOLD_COPY.test(fact));
}

function galleryCaptions(plan: IntentPlan): [string, string] {
  const primary = text(plan.primaryGoal, 300);
  const key = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const secondary = [...contentFacts(plan), ...plan.sections.map((section) => section.purpose)]
    .find((candidate) => key(candidate) !== key(primary))
    ?? `A supporting view for ${plan.audience}.`;
  return [primary, text(secondary, 300)];
}

/**
 * The section sequence a page is built from. The register's own blueprint is the DEFAULT — a suggestion
 * carried forward so nothing regresses — but an authored blueprint overrides it entirely. That is the
 * point: five blinded rounds pinned residual genericity on a section skeleton no agent could change,
 * and measurement showed 94 of 96 registers shipping one order of one universal five-section spine.
 */
export function resolveSeedBlueprint(
  plan: IntentPlan,
  identity: PageIdentityRef,
  style: PageStyleCommitment,
  authored?: readonly string[],
): readonly string[] {
  if (authored && authored.length > 0) return authored;
  return getArchetypeProfile(identity.archetypeId)?.registers
    .find((candidate) => candidate.id === style.registerId)
    ?.layout.sectionBlueprint[plan.pageKind as "marketing" | "editorial"] ?? [];
}

function orderByRegisterBlueprint(
  baseNodes: PageNode[],
  supplementNodes: PageNode[],
  plan: IntentPlan,
  identity: PageIdentityRef,
  style: PageStyleCommitment,
  blueprint: readonly string[],
): PageNode[] {
  // Strictly blueprint-driven: a section exists because the blueprint asked for it, and the blueprint's
  // order IS the page order. Previously this only REORDERED a fixed base set, which is the mechanical
  // reason 94 of 96 registers shipped the same Navbar/Hero/FeatureGrid/CTA/Footer spine — the blueprint
  // could interleave garnish but never remove a section. Behaviour is unchanged for every shipped
  // register, because all 96 already name each of their kind's universal components.
  const pending = [...baseNodes, ...supplementNodes];
  const ordered: PageNode[] = [];
  for (const component of blueprint) {
    const index = pending.findIndex((node) => node.component === component);
    if (index >= 0) ordered.push(...pending.splice(index, 1));
  }
  return liftRegisterFields(ordered, plan, identity, style);
}

/**
 * Lifts a register's declared proportional pairings into governed `Field` nodes. The register owns
 * its own asymmetry, so two families sharing a section blueprint no longer share a spine — which was
 * the residual "template-shaped bones" finding on every family board.
 *
 * Fail-open by construction: a pairing whose components are not both present is skipped and the page
 * keeps its flat spine. A seed must always compile.
 */
function liftRegisterFields(
  nodes: PageNode[],
  plan: IntentPlan,
  identity: PageIdentityRef,
  style: PageStyleCommitment,
): PageNode[] {
  const register = getArchetypeProfile(identity.archetypeId)?.registers
    .find((candidate) => candidate.id === style.registerId);
  const fields = register?.layout.sectionFields?.[plan.pageKind as "marketing" | "editorial"] ?? [];
  let result = nodes;
  for (const [fieldIndex, field] of fields.entries()) {
    if (field.components.length !== field.spans.length || field.components.length < 2) continue;
    const picked = field.components.map((component) => result.find((node) => node.component === component));
    if (picked.some((node) => !node)) continue;
    // The field takes the position of the EARLIEST section it absorbs, counted among the sections
    // that survive — computing an index before removal and applying it after would shift the spine.
    const earliest = Math.min(...picked.map((node) => result.indexOf(node!)));
    const remaining = result.filter((node) => !picked.includes(node));
    const insertAt = result.slice(0, earliest).filter((node) => !picked.includes(node)).length;
    result = [
      ...remaining.slice(0, insertAt),
      {
        id: `field_${fieldIndex + 1}_register`,
        component: "Field",
        componentVersion: 1,
        variant: field.variant ?? "flush",
        props: { spans: [...field.spans], gap: "lg", align: "stretch" },
        slots: { children: picked as PageNode[] },
      },
      ...remaining.slice(insertAt),
    ];
  }
  return result;
}

function registerSupplementNodes(plan: IntentPlan, identity: PageIdentityRef, style: PageStyleCommitment, blueprint: readonly string[]): PageNode[] {
  const requested = new Set(blueprint);
  const nodes: PageNode[] = [];
  if (requested.has("Ticker")) nodes.push({
    id: "ticker_register",
    component: "Ticker",
    componentVersion: 1,
    variant: style.axes.motion === "expressive" ? "marquee" : "status",
    props: {
      label: plan.pageKind === "editorial" ? "Edition index" : "Current status",
      items: plan.pageKind === "editorial"
        ? [text(plan.product, 120), "Edition 01", "Field reports"]
        : [text(plan.product, 120), "System online", text(plan.primaryAction.label, 100)],
    },
  });
  if (requested.has("TelemetryRail")) {
    const telemetry = createRegisterTelemetryRail(style.registerId);
    if (telemetry) nodes.push(telemetry);
  }
  if (requested.has("DataFigure")) {
    nodes.push(createRegisterDataFigure(style.registerId, plan.pageKind as "marketing" | "editorial", plan.primaryGoal));
  }
  if (requested.has("SceneField")) {
    nodes.push(createRegisterSceneField(style.registerId, plan.pageKind as "marketing" | "editorial", plan));
  }
  if (requested.has("FlowField")) {
    nodes.push(createRegisterFlowField(style.registerId, plan.pageKind as "marketing" | "editorial", plan));
  }
  if (requested.has("SignalFrame")) {
    nodes.push(createRegisterSignalFrame(style.registerId, plan.pageKind as "marketing" | "editorial", plan));
  }
  if (requested.has("DioramaStage")) {
    nodes.push(createRegisterDioramaStage(style.registerId, plan.pageKind as "marketing" | "editorial", plan));
  }
  if (requested.has("InstrumentPanel")) {
    nodes.push(createRegisterInstrumentPanel(style.registerId, plan.pageKind as "marketing" | "editorial", plan));
  }
  if (requested.has("DataLedger")) nodes.push({
    id: "ledger_register",
    component: "DataLedger",
    componentVersion: 1,
    variant: identity.archetypeId === "terminal-interactive" || style.registerId === "terminal" ? "terminal" : "manifest",
    props: {
      heading: "System manifest",
      columns: ["Index", "Subject", "Status"],
      rows: [...new Map([plan.primaryGoal, ...contentFacts(plan), `Audience: ${plan.audience}`]
        .map((fact) => [fact.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), fact])).values()]
        .slice(0, 5)
        .map((fact, index) => [String(index + 1).padStart(2, "0"), text(fact, 240), "Documented"]),
    },
  });
  if (requested.has("MediaSection")) nodes.push({
    id: "media_register",
    component: "MediaSection",
    componentVersion: 1,
    variant: style.axes.mediaMode === "photographic" ? "full-bleed" : "split",
    props: { heading: plan.pageKind === "editorial" ? "Visual essay" : "Field evidence", caption: text(`A visual study of ${phrase(prepositionalSubject(plan.primaryGoal, plan.product), 8).toLocaleLowerCase()}.`, 500) },
  });
  if (requested.has("StatBand")) nodes.push({
    id: "stats_register",
    component: "StatBand",
    componentVersion: 1,
    variant: style.axes.typographyContrast === "extreme" ? "monumental" : "inline",
    props: { heading: plan.pageKind === "editorial" ? "Edition index" : "Signal index", items: [
      { value: String(Math.max(1, plan.sections.length)).padStart(2, "0"), label: plan.pageKind === "editorial" ? "Reports" : "Signals" },
      { value: String(Math.max(1, contentFacts(plan).length)).padStart(2, "0"), label: plan.pageKind === "editorial" ? "Perspectives" : "Comparisons" },
      { value: "01", label: plan.pageKind === "editorial" ? "Edition" : "Starting point" },
    ] },
  });
  if (requested.has("Gallery")) {
    const [primaryCaption, secondaryCaption] = galleryCaptions(plan);
    nodes.push({
      id: "gallery_register",
      component: "Gallery",
      componentVersion: 1,
      variant: style.axes.asymmetry === "pronounced" ? "collage" : "grid",
      props: { heading: "Selected fields" },
      slots: { items: [
        { id: "gallery_field_01", component: "MediaSection", componentVersion: 1, props: { caption: primaryCaption } },
        { id: "gallery_field_02", component: "MediaSection", componentVersion: 1, props: { caption: secondaryCaption } },
      ] },
    });
  }
  return nodes;
}

/** A deterministic governed supplement used by seeds and generation-time identity projections. */
export function createRegisterTelemetryRail(registerId: string): PageNode | undefined {
  const variants = {
    "milspec-avionics": { variant: "avionics", label: "Flight telemetry", readouts: [["Azimuth", "031.4", "deg"], ["Altitude", "4,280", "m"], ["Range", "18.2", "km"], ["Link", "Stable", ""]] },
    "street-neon": { variant: "neon", label: "Street signal", readouts: [["Channel", "07", ""], ["Grid", "Live", ""], ["Pulse", "128", "bpm"], ["Link", "Open", ""]] },
    "corporate-black-ice": { variant: "ice", label: "Trust telemetry", readouts: [["Zone", "04", ""], ["Link", "Stable", ""], ["Mode", "Observe", ""], ["State", "Verified", ""]] },
    "retro-terminal": { variant: "terminal", label: "Boot telemetry", readouts: [["Memory", "64", "K"], ["Channel", "A", ""], ["State", "Ready", ""], ["Cursor", "Active", ""]] },
    "mainframe-green": { variant: "terminal", label: "Host session", readouts: [["Host", "01", ""], ["Queue", "Ready", ""], ["Mode", "Read", ""], ["Cursor", "Active", ""]] },
    "amber-workstation": { variant: "terminal", label: "Operator desk", readouts: [["Station", "04", ""], ["Records", "Open", ""], ["Mode", "Edit", ""], ["Link", "Local", ""]] },
    "ansi-bbs": { variant: "terminal", label: "Board status", readouts: [["Node", "07", ""], ["Users", "12", ""], ["Channel", "Open", ""], ["Sysop", "Online", ""]] },
  } as const;
  const telemetry = variants[registerId as keyof typeof variants];
  if (!telemetry) return undefined;
  return {
    id: "telemetry_register",
    component: "TelemetryRail",
    componentVersion: 1,
    variant: telemetry.variant,
    props: { label: telemetry.label, readouts: telemetry.readouts.map(([label, value, unit]) => ({ label, value, ...(unit ? { unit } : {}) })) },
  };
}

/** A deterministic sourced figure for register seeds and semantic identity projections. */
export function createRegisterDataFigure(registerId: string, pageKind: "marketing" | "editorial", primaryGoal: string): PageNode {
  const variants: Record<string, string> = {
    "broadsheet-1982": "annotated-line",
    "terminal-desk": "small-multiples",
    "scrollytelling-essay": "scrolly",
    "swiss-annual-report": "annual-report",
  };
  return {
    id: "datafigure_register",
    component: "DataFigure",
    componentVersion: 1,
    variant: variants[registerId] ?? "annotated-line",
    props: {
      heading: pageKind === "editorial" ? "The evidence, in sequence" : "A measurable change",
      // No product name is in scope here, so an action-phrase goal simply drops the object rather
      // than producing "a demonstration of understand distributed systems".
      summary: text(((): string => {
        const object = prepositionalSubject(primaryGoal, "");
        return object ? `A normalized local demonstration of ${phrase(object, 10).toLocaleLowerCase()}.` : "A normalized local demonstration.";
      })(), 500),
      unit: "normalized index",
      series: [
        { label: "Baseline", value: 34, displayValue: "34" },
        { label: "Signal 01", value: 51, displayValue: "51" },
        { label: "Signal 02", value: 68, displayValue: "68", annotation: "Largest measured change" },
        { label: "Current", value: 76, displayValue: "76" },
      ],
      source: "ASA deterministic local fixture",
      methodology: "Illustrative normalized values used only to validate governed chart semantics and layout; not a visitor claim.",
    },
  };
}

function sceneSeed(registerId: string, pageKind: "marketing" | "editorial", subject: string): string {
  const input = `${registerId}:${pageKind}:${subject}`;
  let value = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return `ASA-${(value >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;
}

/**
 * The scene's subject, for use after a preposition. Walks the brief for the first genuine noun phrase —
 * `prepositionalSubject` returns nothing for an action phrase, which is what stops "three views of
 * understand distributed systems". The product name is the last resort rather than the first, because
 * the heading already carries it and the pair would otherwise read as one sentence said twice. It keeps
 * its capitals; a common noun phrase is lowercased to sit mid-sentence.
 */
function sceneSubject(plan: IntentPlan): string {
  for (const candidate of [plan.primaryGoal, ...contentFacts(plan), plan.audience]) {
    const kept = prepositionalSubject(candidate ?? "", "");
    if (kept) return phrase(kept, 14).toLocaleLowerCase();
  }
  return phrase(plan.product, 14);
}

/** A reproducible scene intent. The document owns semantic parameters, never runtime code. */
export function createRegisterSceneField(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode {
  const variants: Readonly<Record<string, string>> = {
    "museum-void": "museum-void",
    "arcade-neon": "arcade-neon",
    "atmospheric-cinematic": "atmospheric-cinematic",
    "wireframe-schematic": "wireframe-schematic",
    "plotter-classical": "plotter-field",
    "shader-maximal": "shader-field",
    "particle-swarm": "particle-swarm",
    "data-austere": "data-field",
    "mercury-atelier": "liquid-chrome",
    "chrome-foundry": "liquid-chrome",
    "parallax-atrium": "depth-planes",
    "fog-observatory": "depth-planes",
  };
  const facts = contentFacts(plan);
  const labels = pageKind === "editorial" ? ["Opening", "Evidence", "Return"] : ["Origin", "Field", "Threshold"];
  // `primaryGoal` is usually derived FROM facts[0], so a naive [goal, facts[0], facts[1]] repeats the
  // same title under two different chapter labels — "Origin: X" and "Field: X". Both blinded reviewers
  // of the authored round flagged it, and three of four pages were failed for it. Prefer distinct
  // subjects, falling back only when the brief genuinely yields too few.
  const subjects = ((): string[] => {
    const pool = [plan.primaryGoal, ...facts, plan.audience, plan.product];
    const seen = new Set<string>();
    const chosen: string[] = [];
    for (const candidate of pool) {
      const key = phrase(candidate ?? "", 6).trim().toLocaleLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      chosen.push(candidate!);
      if (chosen.length === 3) break;
    }
    while (chosen.length < 3) chosen.push(plan.product);
    return chosen;
  })();
  return {
    id: "scene_register",
    component: "SceneField",
    componentVersion: 1,
    variant: variants[registerId] ?? "museum-void",
    props: {
      // The scene used to introduce itself as a rendering artifact — "a deterministic local composition
      // ... complete without network access or motion" — and named its own seed in a visible chip. It is
      // the one block every page in a family shares verbatim, so it taught each author that engine
      // provenance is page copy, and round 3's reviewer failed all four pages for the result. Product
      // copy only; `V7_CONTENT_HARNESS_LEAK` now refuses the old register.
      heading: text(pageKind === "editorial" ? `${plan.product} in three movements` : `Inside ${plan.product}`, 300),
      description: text(`Three views of ${sceneSubject(plan)}.`, 800),
      seed: sceneSeed(registerId, pageKind, `${plan.product}:${plan.primaryGoal}`),
      interactionHint: "Draw a new variation",
      chapters: labels.map((label, index) => ({ label: String(index + 1).padStart(2, "0"), title: text(`${label}: ${phrase(subjects[index]!, 6)}`, 180) })),
    },
  };
}

/** A semantic contour-aware passage. Runtime may adjust its bounded shape, never its words. */
export function createRegisterFlowField(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode {
  const variants: Readonly<Record<string, string>> = {
    incunabula: "incunabula-flow",
    "concrete-poetry": "concrete-calligram",
    "lab-demo": "lab-flow",
    "editorial-luxury": "contour-luxury",
  };
  const facts = contentFacts(plan);
  const body = [
    sentenceCase(plan.primaryGoal),
    sentenceCase(facts[0] ?? `The measure responds to one governed contour for ${plan.audience}`),
    sentenceCase(facts[1] ?? "Every word remains selectable, ordered, and complete as the field changes"),
    pageKind === "editorial" ? "The paragraph knows where you are. Set in one face. Poured, not placed." : "The text follows the field, then settles into a durable reading state.",
  ].join(" ");
  return {
    id: "flow_register",
    component: "FlowField",
    componentVersion: 1,
    variant: variants[registerId] ?? "incunabula-flow",
    props: {
      heading: pageKind === "editorial" ? "A paragraph with a memory" : "Poured, not placed",
      text: text(body, 2_400),
      shapeLabel: registerId === "incunabula" ? "Initial A" : registerId === "lab-demo" ? "Contour / live measure" : "Contour 01",
      annotation: pageKind === "editorial" ? "One face · responsive measure · settled state" : "Semantic text · governed contour",
      interactionHint: "Settle or release the local contour",
    },
  };
}

/** A bounded signal failure whose readable content remains intact semantic DOM. */
export function createRegisterSignalFrame(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode {
  const variants: Readonly<Record<string, string>> = {
    "analog-decay": "analog-decay",
    "digital-violence": "digital-violence",
    "fashion-broken": "fashion-fracture",
    "terminal-haunt": "terminal-haunt",
  };
  const id = sceneSeed(registerId, pageKind, `${plan.product}:${plan.primaryGoal}`).replace("ASA-", "0x");
  return {
    id: "signal_register",
    component: "SignalFrame",
    componentVersion: 1,
    variant: variants[registerId] ?? "analog-decay",
    props: {
      headline: pageKind === "editorial" ? "The signal remembers the break" : "Signal lost. Good.",
      message: text(`An intact transmission for ${phrase(plan.primaryGoal, 14).toLocaleLowerCase()} remains readable beneath one controlled failure.`, 900),
      signalId: id,
      fragments: pageKind === "editorial" ? ["FRAME / HOLD", "CHROMA +03", "ARCHIVE 01"] : ["SYNC / HOLD", "CHANNEL 07", "FRAME 008"],
      interactionHint: "Reseat this local signal without changing its content",
    },
  };
}

/** A contained habitat whose depth remains deterministic and complete without motion. */
export function createRegisterDioramaStage(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode {
  const variants: Readonly<Record<string, string>> = {
    "abyssal-aquarium": "abyssal-aqua",
    "victorian-terrarium": "victorian-terrarium",
    "museum-habitat": "museum-habitat",
    "toy-diorama": "toy-diorama",
  };
  const specimens = {
    "abyssal-aquarium": {
      marketing: { commonName: "Moon jelly", scientificName: "Aurelia aurita" },
      editorial: { commonName: "Glass octopus", scientificName: "Vitreledonella richardi" },
    },
    "victorian-terrarium": {
      marketing: { commonName: "Maidenhair fern", scientificName: "Adiantum raddianum" },
      editorial: { commonName: "Button fern", scientificName: "Pellaea rotundifolia" },
    },
    "museum-habitat": {
      marketing: { commonName: "Red fox", scientificName: "Vulpes vulpes" },
      editorial: { commonName: "European hare", scientificName: "Lepus europaeus" },
    },
    "toy-diorama": {
      marketing: { commonName: "Paper whale", scientificName: "Balaena chartacea" },
      editorial: { commonName: "Clockwork bird", scientificName: "Avis mechanica" },
    },
  } as const;
  const specimen = specimens[registerId as keyof typeof specimens]?.[pageKind]
    ?? specimens["abyssal-aquarium"][pageKind];
  return {
    id: "diorama_register",
    component: "DioramaStage",
    componentVersion: 1,
    variant: variants[registerId] ?? "abyssal-aqua",
    props: {
      heading: pageKind === "editorial" ? "A world held behind glass" : "Enter the living cabinet",
      description: text(`A labelled three-plane habitat for ${phrase(plan.primaryGoal, 14).toLocaleLowerCase()}, complete as a still tableau.`, 900),
      habitatId: sceneSeed(registerId, pageKind, plan.product).replace("ASA-", "HAB-"),
      specimen,
      depthLabels: registerId === "abyssal-aquarium"
        ? ["Glass line", "Midwater drift", "Abyssal horizon"]
        : registerId === "victorian-terrarium"
          ? ["Condensation", "Living canopy", "Moss floor"]
          : registerId === "museum-habitat"
            ? ["Brass label", "Mounted specimen", "Painted horizon"]
            : ["Cardboard proscenium", "Paper inhabitant", "Painted backdrop"],
      interactionHint: "A gentle local response; the complete habitat does not require motion",
    },
  };
}

/** A materially legible machine face; every dial is bound to an adjacent text value. */
export function createRegisterInstrumentPanel(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode {
  const variants: Readonly<Record<string, string>> = {
    "patent-office-austere": "patent-office",
    "engine-room-brute": "engine-room",
    "salon-opulent": "salon-opulent",
    "aetheric-weird": "aetheric-weird",
  };
  const gaugeSets: Readonly<Record<string, Array<{ label: string; value: string; unit: string; position: number }>>> = {
    "patent-office-austere": [{ label: "Governor ratio", value: "3.2", unit: "rev", position: 42 }, { label: "Feed pressure", value: "64", unit: "psi", position: 64 }, { label: "Patent state", value: "Filed", unit: "state", position: 78 }],
    "engine-room-brute": [{ label: "Boiler pressure", value: "82", unit: "psi", position: 68 }, { label: "Furnace heat", value: "740", unit: "°C", position: 76 }, { label: "Shaft speed", value: "118", unit: "rpm", position: 58 }],
    "salon-opulent": [{ label: "Cabinet charge", value: "92", unit: "%", position: 82 }, { label: "Salon pressure", value: "31", unit: "psi", position: 38 }, { label: "Bell reserve", value: "7", unit: "ch", position: 56 }],
    "aetheric-weird": [{ label: "Aether flux", value: "4.7", unit: "Mx", position: 44 }, { label: "Lunar bias", value: "−12", unit: "arc", position: 28 }, { label: "Impossible state", value: "Open", unit: "state", position: 88 }],
  };
  const aethericGauges = pageKind === "editorial"
    ? [{ label: "Archive flux", value: "4.7", unit: "Mx", position: 44 }, { label: "Reading bias", value: "−12", unit: "arc", position: 28 }, { label: "Edition state", value: "Open", unit: "state", position: 88 }]
    : [{ label: "Signal flux", value: "4.7", unit: "Mx", position: 44 }, { label: "Trace bias", value: "−12", unit: "arc", position: 28 }, { label: "Incident state", value: "Open", unit: "state", position: 88 }];
  return {
    id: "instrument_register",
    component: "InstrumentPanel",
    componentVersion: 1,
    variant: variants[registerId] ?? "patent-office",
    props: {
      heading: pageKind === "editorial" ? "Notes on an ingenious apparatus" : "A machine you can read",
      systemId: sceneSeed(registerId, pageKind, plan.product).replace("ASA-", "SYS-"),
      description: text(`A connected instrument system for ${phrase(plan.primaryGoal, 14).toLocaleLowerCase()}, with every measured state exposed in text.`, 700),
      gauges: registerId === "aetheric-weird" ? aethericGauges : gaugeSets[registerId] ?? gaugeSets["patent-office-austere"],
      mechanismLabels: registerId === "engine-room-brute"
        ? ["Copper feed", "Flywheel train", "Pressure governor"]
        : registerId === "salon-opulent"
          ? ["Walnut cabinet", "Gilt governor", "Bellows route"]
          : registerId === "aetheric-weird"
            ? pageKind === "editorial"
              ? ["Verdigris archive", "Reading lens", "Edition governor"]
              : ["Verdigris manifold", "Trace lens", "Alert governor"]
            : ["Feed conduit", "Governor train", "Output shaft"],
      interactionHint: "Engage the governed mechanism without obscuring its readings",
    },
  };
}

function text(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function featureTitle(value: string, index: number): string {
  const clean = value
    .replace(/[.!?]+$/, "")
    .replace(/^(?:explain|present|show|publish|report|feature|focus on|balance|support|provide|understand|compare)\s+/i, "")
    .replace(/^(?:the|a|an)\s+/i, "")
    .replace(/^(?:and|then)\s+/i, "")
    .trim();
  if (!clean) return `Capability ${String(index + 1).padStart(2, "0")}`;
  const words = clean.split(/\s+/).slice(0, 5).join(" ");
  return `${words[0]!.toUpperCase()}${words.slice(1)}`;
}

function phrase(value: string, maxWords: number): string {
  const clean = value.replace(/[.!?]+$/, "").replace(/\s+/g, " ").trim();
  return clean.split(" ").slice(0, maxWords).join(" ");
}

function sentenceCase(value: string): string {
  const clean = phrase(value, 12);
  return clean ? `${clean[0]!.toUpperCase()}${clean.slice(1)}.` : "A considered edition.";
}

function editorialTheme(plan: IntentPlan): string {
  const selected = plan.facts.find((fact) => !/\b(?:issue contents?|lead article|table of contents|complete article)\b/i.test(fact)) ?? plan.primaryGoal;
  return sentenceCase(selected);
}

/** A valid marketing scaffold that the authoring agent can refine using only transactional tools. */
export function createMarketingSeedDocument(plan: IntentPlan, identity: PageIdentityRef, committedStyle = defaultStyle(identity), authoredBlueprint?: readonly string[]): PageDocument {
  if (plan.pageKind !== "marketing") throw new Error(`Marketing seed received a ${plan.pageKind} plan.`);
  const featurePurposes = [
    ...plan.facts,
    ...plan.sections
    .filter((section) => ["features", "content", "detail"].includes(section.role))
    .map((section) => section.purpose),
  ];
  while (featurePurposes.length < 3) featurePurposes.push(plan.primaryGoal);
  const product = text(plan.product, 120);
  const blueprint = resolveSeedBlueprint(plan, identity, committedStyle, authoredBlueprint);
  const nodes: PageNode[] = [
      {
        id: "nav_main",
        component: "Navbar",
        componentVersion: 1,
        props: {
          brand: product,
          links: SEED_NAV_LINKS,
        },
      },
      {
        id: "hero_main",
        component: "Hero",
        componentVersion: 1,
        props: {
          eyebrow: "OVERVIEW",
          headline: sentenceCase(plan.primaryGoal),
          body: text(`For ${plan.audience}.`, 500),
          primaryAction: plan.primaryAction,
          metric: { value: "01", label: "Primary signal" },
        },
      },
      {
        id: "features_main",
        component: "FeatureGrid",
        componentVersion: 1,
        props: {
          heading: "Details",
          items: featurePurposes.slice(0, 3).map((purpose, index) => ({
            badge: String(index + 1).padStart(2, "0"),
            title: featureTitle(purpose, index),
            body: text(purpose, 500),
          })),
        },
      },
      {
        id: "cta_main",
        component: "CTA",
        componentVersion: 1,
        props: {
          headline: `Put ${product} to work.`,
          body: text(`Continue with ${product}.`, 500),
          primaryAction: plan.primaryAction,
        },
      },
      {
        id: "footer_main",
        component: "Footer",
        componentVersion: 1,
        props: {
          brand: product,
          columns: [{ heading: "Navigate", links: SEED_NAV_LINKS }],
          legal: `© ${product}.`,
        },
      },
    ];
  const orderedNodes = commitRegisterComponentVariants(
    orderByRegisterBlueprint(
      nodes,
      registerSupplementNodes(plan, identity, committedStyle, blueprint),
      plan, identity, committedStyle, blueprint,
    ),
    committedStyle,
  );
  return {
    schemaVersion: 3,
    id: `page_${identity.designSystemId.replace(/[^A-Za-z0-9_-]/g, "_")}`,
    kind: "marketing",
    identity,
    route: "/",
    title: product,
    style: committedStyle,
    artistry: createDefaultArtistryIntent(identity.archetypeId, orderedNodes, committedStyle.registerId),
    nodes: orderedNodes,
  };
}

/** A valid publication scaffold with an index and complete governed lead-article body. */
export function createEditorialSeedDocument(plan: IntentPlan, identity: PageIdentityRef, committedStyle = defaultStyle(identity), authoredBlueprint?: readonly string[]): PageDocument {
  if (plan.pageKind !== "editorial") throw new Error(`Editorial seed received a ${plan.pageKind} plan.`);
  const publication = text(plan.product, 120);
  const blueprint = resolveSeedBlueprint(plan, identity, committedStyle, authoredBlueprint);
  const theme = editorialTheme(plan);
  const themePhrase = phrase(theme, 8).toLocaleLowerCase();
  const facts = contentFacts(plan);
  const storyPurposes = [...facts];
  while (storyPurposes.length < 3) storyPurposes.push(
    storyPurposes.length === 0
      ? plan.primaryGoal
      : storyPurposes.length === 1
        ? `The people and places shaping ${themePhrase}.`
        : `Evidence and perspectives for ${plan.audience}.`,
  );
  const nodes: PageNode[] = [
    {
      id: "nav_main",
      component: "Navbar",
      componentVersion: 1,
      props: {
        brand: publication,
        links: [{ label: "Issue", href: "#issue" }, { label: "Stories", href: "#stories" }],
      },
    },
    {
      id: "masthead_main",
      component: "EditorialMasthead",
      componentVersion: 1,
      props: {
        publication,
        issue: "Edition 01",
        category: "Current issue",
        headline: theme,
        deck: text(`An editorial collection for ${plan.audience}.`, 2_000),
        byline: "ASA Editorial Desk",
      },
    },
    {
      id: "stories_main",
      component: "StoryIndex",
      componentVersion: 1,
      props: {
        heading: "Inside the issue",
        intro: text(`Reports, notes, and evidence tracing ${themePhrase}.`, 1_200),
        items: storyPurposes.slice(0, 6).map((purpose, index) => ({
          category: `Section ${String(index + 1).padStart(2, "0")}`,
          title: featureTitle(purpose, index),
          summary: text(purpose, 1_200),
          href: `#story-${String(index + 1).padStart(2, "0")}`,
        })),
      },
    },
    {
      id: "article_main",
      component: "ArticleBody",
      componentVersion: 1,
      props: {
        kicker: "Lead report",
        heading: `Inside ${themePhrase}.`,
        lede: text(`A considered report for ${plan.audience}.`, 2_000),
        sections: [
          {
            heading: "The context",
            paragraphs: [text(facts.join(" ") || plan.primaryGoal, 4_000)],
          },
          {
            heading: "What follows",
            paragraphs: [text(`The edition continues with evidence, lived context, and perspectives for ${plan.audience}.`, 4_000)],
          },
        ],
        closingNote: `Filed in ${publication}, Edition 01.`,
      },
    },
    {
      id: "footer_main",
      component: "Footer",
      componentVersion: 1,
      props: {
        brand: publication,
        statement: "A governed editorial edition.",
        columns: [{ heading: "Edition", links: [{ label: "Issue", href: "#issue" }, { label: "Stories", href: "#stories" }] }],
        legal: `© ${publication}.`,
      },
    },
  ];
  const orderedNodes = commitRegisterComponentVariants(
    orderByRegisterBlueprint(
      nodes,
      registerSupplementNodes(plan, identity, committedStyle, blueprint),
      plan, identity, committedStyle, blueprint,
    ),
    committedStyle,
  );
  return {
    schemaVersion: 3,
    id: `page_${identity.designSystemId.replace(/[^A-Za-z0-9_-]/g, "_")}`,
    kind: "editorial",
    identity,
    route: "/",
    title: publication,
    style: committedStyle,
    artistry: createDefaultArtistryIntent(identity.archetypeId, orderedNodes, committedStyle.registerId),
    nodes: orderedNodes,
  };
}

/** Select the governed scaffold for a currently supported v7 page family. */
export function createPageSeedDocument(plan: IntentPlan, identity: PageIdentityRef, style?: PageStyleCommitment, authoredBlueprint?: readonly string[]): PageDocument {
  if (plan.pageKind === "marketing") return createMarketingSeedDocument(plan, identity, style ?? defaultStyle(identity), authoredBlueprint);
  if (plan.pageKind === "editorial") return createEditorialSeedDocument(plan, identity, style ?? defaultStyle(identity), authoredBlueprint);
  throw new Error(`No governed v7 seed exists for ${plan.pageKind}.`);
}
