import { prepositionalSubject } from "./intent.js";
import type { PageDocument, PageIdentityRef, PageNode, PageStyleCommitment } from "./contracts.js";
import type { DeliverableKind, IntentPlan } from "./intent.js";
import { createDefaultArtistryIntent } from "./artistry.js";
import { ARCHETYPE_PROFILES, getArchetypeProfile } from "./profiles.js";
import { CANONICAL_REGISTER_BY_ARCHETYPE, registerEnumerates, resolveStyleCommitment } from "./registers.js";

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
  // tabloid's collage stacks stats_register and article_main in one page-grid cell; the statband
  // lives in the empty left column of the modular-essay header, so a full-width proof header collides.
  "tabloid-1977": { Navbar: "inline", Ticker: "status", MediaSection: "full-bleed", Hero: "poster", FeatureGrid: "geometric", StatBand: "stacked", CTA: "band", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "dense-index" },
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
  "incunabula": { Navbar: "centered-ornament", Hero: "split", FlowField: "incunabula-flow", FeatureGrid: "cards", CTA: "editorial", EditorialMasthead: "ceremonial-cover", StoryIndex: "framed-index", ArticleBody: "ceremonial-prose", Footer: "centered" },
  "concrete-poetry": { Navbar: "inline", FlowField: "concrete-calligram", Hero: "poster", FeatureGrid: "geometric", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "lab-demo": { Navbar: "dense-index", Ticker: "status", Hero: "data-led", FlowField: "lab-flow", DataLedger: "manifest", FeatureGrid: "ruled-list", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "editorial-luxury": { Navbar: "centered-ornament", Hero: "split", FlowField: "contour-luxury", MediaSection: "split", FeatureGrid: "cards", CTA: "editorial", EditorialMasthead: "ceremonial-cover", StoryIndex: "framed-index", ArticleBody: "ceremonial-prose", Footer: "centered" },
  "analog-decay": { Navbar: "inline", Hero: "split", SignalFrame: "analog-decay", MediaSection: "split", FeatureGrid: "cards", CTA: "band", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "digital-violence": { Navbar: "dense-index", Ticker: "marquee", SignalFrame: "digital-violence", Hero: "poster", StatBand: "monumental", FeatureGrid: "geometric", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
  "fashion-broken": { Navbar: "inline", Hero: "poster", SignalFrame: "fashion-fracture", Gallery: "collage", FeatureGrid: "cards", CTA: "editorial", EditorialMasthead: "modular-cover", StoryIndex: "ruled-index", ArticleBody: "modular-essay", Footer: "columns" },
  "terminal-haunt": { Navbar: "dense-index", Ticker: "status", Hero: "data-led", SignalFrame: "terminal-haunt", DataLedger: "terminal", FeatureGrid: "cards", CTA: "band", EditorialMasthead: "proof-cover", StoryIndex: "proof-ledger", ArticleBody: "proof-columns", Footer: "dense-index" },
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
 * Scaffold copy speaks in the archetype's voice. Before this, every register rendered the same
 * sentences for the same brief — "Primary signal", "Details", "Put X to work." — so two finished
 * pages read as one template however different they looked. The classifier folds the 24 free-text
 * profile voice tones into six scaffold families (first matching signal wins; `precise` is the
 * fallback and keeps the original copy), and the table is the single place scaffold strings live.
 */
type ScaffoldVoice = "ceremonial" | "editorial" | "warm" | "playful" | "operational" | "precise";

const SCAFFOLD_VOICE_SIGNALS: ReadonlyArray<[ScaffoldVoice, RegExp]> = [
  ["ceremonial", /inscriptional|solemn|archaic|ceremonial|cultivated/],
  ["editorial", /reported|publication|features-desk|literary|editioned|editorial/],
  ["warm", /warm|reassuring|communal|invitational|intimate/],
  ["playful", /playful|exuberant|whimsical|uncanny/],
  ["operational", /terse|clipped|operational|procedural|bureaucratic|quantified|compressed|mechanically|operator|intercepted/],
];

function scaffoldVoice(archetypeId: string): ScaffoldVoice {
  const tone = getArchetypeProfile(archetypeId)?.voice.tone ?? "";
  for (const [family, signal] of SCAFFOLD_VOICE_SIGNALS) if (signal.test(tone)) return family;
  return "precise";
}

/**
 * The archetype voice sets the script; the register's lexicon rewrites the lines it owns. Lexicon
 * slots are plain strings with `{product}` substitution, so registers.ts stays declarative while the
 * function-shaped scaffold slots keep their call sites unchanged.
 */
/**
 * Does this register index its lists? Same question the renderer asks, asked once more here because
 * the seed writes the numbers into PROPS — a badge, a chapter label, a "Section 03" category — and a
 * prop the author inherits is a default they will mostly keep. Gating only the renderer left three to
 * six positional figures on every non-enumerating marketing page.
 */
function seedEnumerates(registerId: string | undefined): boolean {
  if (registerId === undefined) return false;
  for (const profile of ARCHETYPE_PROFILES) {
    const layout = profile.registers.find((candidate) => candidate.id === registerId)?.layout;
    if (layout) return registerEnumerates(layout);
  }
  return false;
}

function resolveScaffold(archetypeId: string, registerId: string | undefined): ScaffoldCopy {
  const base = SCAFFOLD_COPY[scaffoldVoice(archetypeId)];
  const lexicon = registerId === undefined
    ? undefined
    : getArchetypeProfile(archetypeId)?.registers.find((candidate) => candidate.id === registerId)?.lexicon;
  if (!lexicon) return base;
  const fill = (template: string, product: string) => template.replaceAll("{product}", product);
  return {
    ...base,
    ...(lexicon.eyebrow !== undefined && { eyebrow: lexicon.eyebrow }),
    ...(lexicon.metricLabel !== undefined && { metricLabel: lexicon.metricLabel }),
    ...(lexicon.featuresHeading !== undefined && { featuresHeading: lexicon.featuresHeading }),
    ...(lexicon.mediaHeading && { mediaHeading: { ...base.mediaHeading, ...lexicon.mediaHeading } }),
    ...(lexicon.statsHeading && { statsHeading: { ...base.statsHeading, ...lexicon.statsHeading } }),
    ...(lexicon.ctaHeadline !== undefined && { ctaHeadline: (product: string) => fill(lexicon.ctaHeadline!, product) }),
    ...(lexicon.ctaBody !== undefined && { ctaBody: (product: string) => fill(lexicon.ctaBody!, product) }),
    ...(lexicon.footerHeading !== undefined && { footerHeading: lexicon.footerHeading }),
    ...(lexicon.navLabels && { navLabels: lexicon.navLabels }),
    ...(lexicon.mastheadCategory !== undefined && { mastheadCategory: lexicon.mastheadCategory }),
    ...(lexicon.storiesHeading !== undefined && { storiesHeading: lexicon.storiesHeading }),
    ...(lexicon.articleKicker !== undefined && { articleKicker: lexicon.articleKicker }),
    ...(lexicon.editionTagline !== undefined && { editionTagline: lexicon.editionTagline }),
    ...(lexicon.ledgerHeading !== undefined && { ledgerHeading: lexicon.ledgerHeading }),
    ...(lexicon.sceneHeading && {
      sceneHeading: {
        marketing: lexicon.sceneHeading.marketing !== undefined ? (product: string) => fill(lexicon.sceneHeading!.marketing!, product) : base.sceneHeading.marketing,
        editorial: lexicon.sceneHeading.editorial !== undefined ? (product: string) => fill(lexicon.sceneHeading!.editorial!, product) : base.sceneHeading.editorial,
      },
    }),
  };
}

interface ScaffoldCopy {
  sceneHint: string;
  eyebrow: string;
  metricLabel: string;
  featuresHeading: string;
  mediaHeading: Readonly<Record<"marketing" | "editorial", string>>;
  mediaCaption: (subject: string) => string;
  statsHeading: Readonly<Record<"marketing" | "editorial", string>>;
  ctaHeadline: (product: string) => string;
  ctaBody: (product: string) => string;
  footerHeading: string;
  /** Labels only — the hrefs are the two anchors the renderer actually emits (see seedNavLinks). */
  navLabels: readonly [string, string];
  /**
   * Card body when the brief fact is too short to say more than the title already does. Three frames
   * per voice, selected by slot index — one frame repeated across a page's cards and article sections
   * reads as a copy machine (the round-v3 reviewers quoted the repeated formula verbatim).
   */
  elaborations: readonly ((subject: string, audience: string) => string)[];
  byline: (publication: string) => string;
  mastheadCategory: string;
  storiesHeading: string;
  articleKicker: string;
  editionTagline: string;
  ledgerHeading: string;
  sceneHeading: Readonly<Record<"marketing" | "editorial", (product: string) => string>>;
}

const SCAFFOLD_COPY: Readonly<Record<ScaffoldVoice, ScaffoldCopy>> = {
  precise: {
    eyebrow: "Overview", metricLabel: "Primary signal", featuresHeading: "Details",
    mediaHeading: { marketing: "Field evidence", editorial: "Visual essay" },
    mediaCaption: (subject) => `A visual study of ${subject}.`,
    statsHeading: { marketing: "Signal index", editorial: "Edition index" },
    ctaHeadline: (product) => `Put ${product} to work.`, ctaBody: (product) => `Continue with ${product}.`,
    footerHeading: "Navigate", navLabels: ["System", "Start"], sceneHint: "Draw a new variation",
    // Never process/audit language: r4 reviewer A quoted "verified before publication" verbatim as
    // boilerplate, and "recorded as part of the working system" was the r1-r3 template tell.
    elaborations: [(subject) => `${subject}, explained where it matters.`, (subject) => `${subject}, kept current as it changes.`, (subject) => `${subject}, in one place.`],
    byline: (publication) => `The ${publication} desk`,
    mastheadCategory: "Current issue", storiesHeading: "Inside the issue", articleKicker: "Lead report", editionTagline: "Published as one edition.", ledgerHeading: "System manifest",
    sceneHeading: { marketing: (product) => `Inside ${product}`, editorial: (product) => `${product} in three movements` },
  },
  operational: {
    eyebrow: "Status", metricLabel: "Live reading", featuresHeading: "Specification",
    mediaHeading: { marketing: "Capture log", editorial: "Frame record" },
    mediaCaption: (subject) => `Captured on site: ${subject}.`,
    statsHeading: { marketing: "Readings", editorial: "Issue readings" },
    ctaHeadline: (product) => `Run ${product}.`, ctaBody: (product) => `Proceed with ${product}.`,
    footerHeading: "Index", navLabels: ["Spec", "Run"], sceneHint: "Regenerate",
    elaborations: [(subject) => `${subject}: tracked, logged, and reported.`, (subject) => `${subject} runs on a monitored schedule.`, (subject) => `${subject} is checked at every handoff.`],
    byline: (publication) => `${publication} operations desk`,
    mastheadCategory: "Current log", storiesHeading: "On the log", articleKicker: "Field report", editionTagline: "Recorded in service.", ledgerHeading: "Operations ledger",
    sceneHeading: { marketing: (product) => `${product} at work`, editorial: (product) => `${product} in three passes` },
  },
  editorial: {
    eyebrow: "The brief", metricLabel: "Lead item", featuresHeading: "The particulars",
    mediaHeading: { marketing: "In pictures", editorial: "Photo essay" },
    mediaCaption: (subject) => `A picture story about ${subject}.`,
    statsHeading: { marketing: "By the numbers", editorial: "By the numbers" },
    ctaHeadline: (product) => `Go further with ${product}.`, ctaBody: (product) => `The full story of ${product} continues here.`,
    footerHeading: "Sections", navLabels: ["Particulars", "Continue"], sceneHint: "Another take",
    elaborations: [(subject) => `${subject}, reported in full in this edition.`, (subject) => `${subject}, followed from the first account.`, (subject) => `${subject}, with the details that matter kept in.`],
    byline: (publication) => `From the ${publication} newsroom`,
    mastheadCategory: "This issue", storiesHeading: "In this issue", articleKicker: "The lead story", editionTagline: "Reported and edited in-house.", ledgerHeading: "The particulars",
    sceneHeading: { marketing: (product) => `${product} up close`, editorial: (product) => `${product} in three frames` },
  },
  ceremonial: {
    eyebrow: "Prologue", metricLabel: "First entry", featuresHeading: "Contents",
    mediaHeading: { marketing: "Plates", editorial: "Plates" },
    mediaCaption: (subject) => `A study in ${subject}.`,
    statsHeading: { marketing: "Figures", editorial: "Figures" },
    ctaHeadline: (product) => `Begin with ${product}.`, ctaBody: (product) => `${product} awaits.`,
    footerHeading: "Colophon", navLabels: ["Contents", "Begin"], sceneHint: "Turn a new leaf",
    elaborations: [(subject, audience) => `${subject}, set down for ${audience}.`, (subject) => `${subject}, entered into the record.`, (subject) => `${subject}, preserved in these pages.`],
    byline: (publication) => `Set down by ${publication}`,
    mastheadCategory: "The present volume", storiesHeading: "The index", articleKicker: "The principal entry", editionTagline: "Set down and sealed.", ledgerHeading: "The register",
    sceneHeading: { marketing: (product) => `${product}, presented`, editorial: (product) => `${product} in three plates` },
  },
  warm: {
    eyebrow: "Welcome", metricLabel: "Where to begin", featuresHeading: "What you get",
    mediaHeading: { marketing: "A closer look", editorial: "A closer look" },
    mediaCaption: (subject) => `A closer look at ${subject}.`,
    statsHeading: { marketing: "The numbers", editorial: "The numbers" },
    ctaHeadline: (product) => `Start with ${product}.`, ctaBody: (product) => `${product} is ready when you are.`,
    footerHeading: "Find your way", navLabels: ["What you get", "Get started"], sceneHint: "Try another view",
    elaborations: [(subject, audience) => `${subject}, explained clearly for ${audience}.`, (subject) => `${subject}, in plain terms.`, (subject) => `${subject} — here is how it works.`],
    byline: (publication) => `The ${publication} team`,
    mastheadCategory: "This edition", storiesHeading: "What's inside", articleKicker: "The main story", editionTagline: "Made with care.", ledgerHeading: "The essentials",
    sceneHeading: { marketing: (product) => `A look at ${product}`, editorial: (product) => `${product} in three views` },
  },
  playful: {
    eyebrow: "First look", metricLabel: "First up", featuresHeading: "The good parts",
    mediaHeading: { marketing: "Show and tell", editorial: "Show and tell" },
    mediaCaption: (subject) => `Here it is: ${subject}.`,
    statsHeading: { marketing: "Quick counts", editorial: "Quick counts" },
    ctaHeadline: (product) => `Take ${product} for a spin.`, ctaBody: (product) => `Jump in — ${product} is set up.`,
    footerHeading: "Go places", navLabels: ["The good parts", "Jump in"], sceneHint: "Spin again",
    elaborations: [(subject) => `${subject} — see for yourself.`, (subject) => `${subject}, no fine print.`, (subject) => `${subject} — go on, poke around.`],
    byline: (publication) => `Made by ${publication}`,
    mastheadCategory: "Fresh issue", storiesHeading: "What's in here", articleKicker: "Big story", editionTagline: "Printed with a grin.", ledgerHeading: "The rundown",
    sceneHeading: { marketing: (product) => `Meet ${product}`, editorial: (product) => `${product}, three ways` },
  },
};

/**
 * In-page anchors the renderer actually emits: FeatureGrid owns `#system` and CTA owns `#start`. The nav
 * and footer previously offered "Overview" pointing at `#overview`, which no component has ever emitted,
 * so every seeded page in every family shipped a dead link in two places. Three of four round-4 authors
 * found it independently and repaired it by hand; no gate looks at hrefs. Sharing one builder is what
 * keeps the two call sites from drifting apart again: only the labels speak in the archetype's voice.
 */
/**
 * Which section owns each anchor the seeded chrome offers. When a blueprint does not build that
 * section — `brief` seed mode drops the whole body — the link would point at an id the page never
 * renders, and the anchor gate correctly refuses the document before the author sees it.
 */
const SEED_LINK_OWNER: Readonly<Record<string, string>> = {
  "#system": "FeatureGrid",
  "#start": "CTA",
  "#issue": "EditorialMasthead",
  "#stories": "StoryIndex",
};

/**
 * Keeps only the chrome links this blueprint can actually land. If none survive, the chrome links to
 * the other half of itself — a placeholder the author replaces as soon as they compose a body, and
 * the only alternative to handing them a document that does not compile.
 */
function resolvableSeedLinks(
  links: ReadonlyArray<{ label: string; href: string }>,
  blueprint: readonly string[],
  fallbackHref: string,
): Array<{ label: string; href: string }> {
  const kept = links.filter((link) => {
    const owner = SEED_LINK_OWNER[link.href];
    return owner === undefined || blueprint.includes(owner);
  });
  return kept.length > 0 ? kept.map((link) => ({ ...link })) : [{ label: links[0]!.label, href: fallbackHref }];
}

function seedNavLinks(scaffold: ScaffoldCopy): Array<{ label: string; href: string }> {
  return [
    { label: scaffold.navLabels[0], href: "#system" },
    { label: scaffold.navLabels[1], href: "#start" },
  ];
}

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
};

const STAT_LABEL_STOPWORDS = /^(?:across|over|per|of|in|on|for|with|and|the|a|an|to|every|each)$/i;

/**
 * StatBand values must be real numbers from the brief — the catalog's own contract is "avoidWhen:
 * numbers would be invented", and the previous band rendered engine internals (section and fact
 * counts) as visitor-facing metrics. Digits and spelled compounds both count ("ten-year",
 * "twenty-four-hour turnaround", "22 artists"); the label is the following words. When the brief
 * carries fewer than the schema's two real numbers, the band is omitted rather than padded.
 */
function numericBriefStats(plan: IntentPlan): Array<{ value: string; label: string }> {
  const stats: Array<{ value: string; label: string }> = [];
  const seen = new Set<string>();
  for (const fact of [plan.primaryGoal, ...contentFacts(plan)]) {
    const tokens = fact.split(/\s+/).map((token) => token.replace(/[^\p{L}\p{N},.-]+/gu, ""));
    for (let index = 0; index < tokens.length; index++) {
      const parts = (tokens[index] ?? "").split("-").filter(Boolean);
      let value: number | undefined;
      let labelParts: string[] = [];
      for (const [partIndex, part] of parts.entries()) {
        const digits = /^\d[\d,]*$/.test(part) ? Number(part.replace(/,/g, "")) : undefined;
        const word = NUMBER_WORDS[part.toLocaleLowerCase()];
        if (digits !== undefined || word !== undefined) {
          value = (value ?? 0) + (digits ?? word ?? 0);
        } else {
          labelParts = parts.slice(partIndex);
          break;
        }
      }
      if (value === undefined || value <= 0) continue;
      for (let follow = index + 1; follow < tokens.length && labelParts.length < 3; follow++) {
        const next = tokens[follow] ?? "";
        if (!next || NUMBER_WORDS[next.toLocaleLowerCase()] !== undefined || /^\d/.test(next)) break;
        if (STAT_LABEL_STOPWORDS.test(next) && labelParts.length > 0) break;
        if (!STAT_LABEL_STOPWORDS.test(next)) labelParts.push(next);
      }
      const label = labelParts.join(" ").replace(/[.,]+$/, "");
      if (!label) continue;
      const key = label.toLocaleLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      stats.push({
        value: value < 100 ? String(value).padStart(2, "0") : value.toLocaleString("en-US"),
        label: `${label[0]!.toLocaleUpperCase()}${label.slice(1).toLocaleLowerCase()}`,
      });
    }
  }
  return stats;
}

function contentFacts(plan: IntentPlan): string[] {
  return plan.facts
    .map((fact) => fact.replace(/^and\s+/i, "").trim())
    .filter((fact) => fact && !AUTHORING_SCAFFOLD_COPY.test(fact));
}

function galleryCaptions(plan: IntentPlan): [string, string] {
  const primary = text(plan.primaryGoal, 300);
  const key = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const secondary = contentFacts(plan)
    .find((candidate) => key(candidate) !== key(primary))
    ?? `A supporting view for ${copyAudience(plan)}.`;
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
  const register = getArchetypeProfile(identity.archetypeId)?.registers
    .find((candidate) => candidate.id === style.registerId);
  const blueprint = register?.layout.sectionBlueprint[plan.pageKind as "marketing" | "editorial"] ?? [];
  if (!register) return blueprint;
  return withDeliverableSections(blueprint, plan, register);
}

/** Components that can carry a promised artifact, in the order a page should reach for them. */
const DELIVERABLE_CANDIDATES: Readonly<Record<DeliverableKind, readonly string[]>> = {
  tabular: ["DataLedger"],
  metrics: ["StatBand", "DataLedger"],
  chart: ["DataFigure", "DataLedger"],
  "live-status": ["TelemetryRail", "DataLedger"],
  imagery: ["Gallery", "MediaSection"],
  // Diagram is never seeded — a plan's geometry cannot be inferred from a brief, so a seeded one
  // could only fabricate it. A spatial promise is surfaced to the author and enforced at release
  // instead; see auditBriefDeliverables and the artifact obligation gate.
  spatial: [],
};

/**
 * Whether the supplement builder will actually produce a node for this component.
 *
 * Two of them can silently produce nothing, and a blueprint naming a component that never
 * materializes loses the section without a diagnostic — `orderByRegisterBlueprint` simply finds
 * nothing to order. StatBand needs two numbers in the brief (`numericBriefStats`), and
 * TelemetryRail exists for only 7 of 96 registers.
 */
function canMaterialize(component: string, plan: IntentPlan, registerId: string): boolean {
  if (component === "StatBand") return numericBriefStats(plan).length >= 2;
  if (component === "TelemetryRail") return createRegisterTelemetryRail(registerId) !== undefined;
  return true;
}

/**
 * A brief that promises an artifact gets a component that can hold one.
 *
 * Additive, never a replacement: the register's own blueprint is preserved in full, so signatures
 * survive and `blueprint-variety.test.ts`'s ratchet is untouched. Capped at two additions, because
 * r10's `responsiveCoherence` finding is the standing argument against growing the spine.
 *
 * This lives in the resolver rather than at a call site on purpose. `commitStyleChoice` — the
 * agent's REQUIRED first mutating call — rebuilds the page through `seedForStyle`, which passes no
 * blueprint. A projection applied where the session first builds its seed would be destroyed by the
 * very next operation, on every agent-authored page.
 */
function withDeliverableSections(
  blueprint: readonly string[],
  plan: IntentPlan,
  register: { id: string; recipes: Readonly<Record<string, unknown>> },
): readonly string[] {
  // Read off the plan, not re-derived from prose: the planner already decided what the page owes,
  // and a second classifier here could disagree with the first.
  const deliverables = plan.sections
    .map((section) => section.deliverable)
    .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);
  if (deliverables.length === 0) return blueprint;

  const additions: string[] = [];
  for (const deliverable of deliverables) {
    if (additions.length >= 2) break;
    const already = DELIVERABLE_CANDIDATES[deliverable.kind]
      .some((component) => blueprint.includes(component) || additions.includes(component));
    if (already) continue;
    const pick = DELIVERABLE_CANDIDATES[deliverable.kind]
      .find((component) => register.recipes[component] && canMaterialize(component, plan, register.id));
    if (pick) additions.push(pick);
  }
  if (additions.length === 0) return blueprint;

  // After the opening, before the index — never into the closing CTA/Footer tail, where evidence
  // reads as an afterthought and the register's own cadence breaks.
  const opening = ["Hero", "EditorialMasthead"];
  const lastOpening = blueprint.reduce((at, component, index) => (opening.includes(component) ? index : at), -1);
  const at = lastOpening >= 0 ? lastOpening + 1 : Math.min(1, blueprint.length);
  return [...blueprint.slice(0, at), ...additions, ...blueprint.slice(at)];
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
  const scaffold = resolveScaffold(identity.archetypeId, style.registerId);
  const pageKind = plan.pageKind as "marketing" | "editorial";
  const nodes: PageNode[] = [];
  if (requested.has("Ticker")) nodes.push({
    id: "ticker_register",
    component: "Ticker",
    componentVersion: 1,
    variant: style.axes.motion === "expressive" ? "marquee" : "status",
    props: {
      // The strip must not re-run the brand: the hero h1 and the masthead already own it, and both
      // the display-copy duplicate gate and round v3's reviewers flag the repeat. It carries the
      // brief instead.
      label: plan.pageKind === "editorial" ? "Edition index" : "Current status",
      items: plan.pageKind === "editorial"
        ? ["Edition 01", text(capSentence(phrase(plan.primaryGoal, 6)), 100)]
        : [text(capSentence(phrase(plan.primaryGoal, 6)), 100), text(plan.primaryAction.label, 100)],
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
    nodes.push(createRegisterSceneField(style.registerId, plan.pageKind as "marketing" | "editorial", plan, scaffold.sceneHint, scaffold.sceneHeading[plan.pageKind as "marketing" | "editorial"](text(plan.product, 120))));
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
      heading: scaffold.ledgerHeading,
      columns: ["Index", "Subject"],
      // The Audience metadata row is gone (envelope leak); a one-fact brief still owes the schema
      // two rows, so the subject itself closes the manifest instead of invented status columns.
      rows: [...new Map([plan.primaryGoal, ...contentFacts(plan), text(plan.product, 120)]
        .map((fact) => [fact.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), fact])).values()]
        .slice(0, 5)
        .map((fact, index) => [String(index + 1).padStart(2, "0"), text(capSentence(fact), 240)]),
    },
  });
  if (requested.has("MediaSection")) nodes.push({
    id: "media_register",
    component: "MediaSection",
    componentVersion: 1,
    variant: style.axes.mediaMode === "photographic" ? "full-bleed" : "split",
    props: { heading: scaffold.mediaHeading[pageKind], caption: text(scaffold.mediaCaption(phrase(prepositionalSubject(plan.primaryGoal, plan.product), 8).toLocaleLowerCase()), 500) },
  });
  if (requested.has("StatBand")) {
    const stats = numericBriefStats(plan).slice(0, 3);
    if (stats.length >= 2) nodes.push({
      id: "stats_register",
      component: "StatBand",
      componentVersion: 1,
      variant: style.axes.typographyContrast === "extreme" ? "monumental" : "inline",
      props: { heading: scaffold.statsHeading[pageKind], items: stats },
    });
  }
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
export function createRegisterSceneField(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan, hint = "Draw a new variation", heading?: string): PageNode {
  const enumerates = seedEnumerates(registerId);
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
      heading: text(heading ?? (pageKind === "editorial" ? `${plan.product} in three movements` : `Inside ${plan.product}`), 300),
      description: text(`Three views of ${sceneSubject(plan)}.`, 800),
      seed: sceneSeed(registerId, pageKind, `${plan.product}:${plan.primaryGoal}`),
      interactionHint: text(hint, 120),
      chapters: labels.map((label, index) => ({
        ...(enumerates ? { label: String(index + 1).padStart(2, "0") } : {}),
        title: text(`${label}: ${phrase(subjects[index]!, 6)}`, 180),
      })),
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
    sentenceCase(facts[0] ?? `The measure responds to one governed contour for ${copyAudience(plan)}`),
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

function featureTitle(value: string, index: number, avoid?: string): string {
  const clean = value
    .replace(/[.!?]+$/, "")
    .replace(/^(?:explain|present|show|publish|report|feature|focus on|balance|support|provide|understand|compare)\s+/i, "")
    .replace(/^(?:the|a|an)\s+/i, "")
    .replace(/^(?:and|then)\s+/i, "")
    .trim();
  if (!clean) return `Capability ${String(index + 1).padStart(2, "0")}`;
  const allWords = clean.split(/\s+/);
  // A 5-word slice of a longer phrase cuts mid-thought ("People and places shaping durable") — when
  // compression is needed, a short clean head beats a long broken one.
  const head = allWords.length > 5 ? trimTrailingConnectives(allWords.slice(0, 3)) : allWords;
  let words = head.join(" ");
  // A brief whose facts open with the product's own words compresses into the hero headline — the
  // display-copy duplicate gate refuses that page. Slide past the shared head instead.
  if (avoid !== undefined && copyKey(words) === copyKey(avoid)) {
    const rest = trimTrailingConnectives(allWords.slice(head.length, head.length + 3)).join(" ");
    if (!rest) return `Capability ${String(index + 1).padStart(2, "0")}`;
    words = rest;
  }
  return `${words[0]!.toUpperCase()}${words.slice(1)}`;
}

const TITLE_TAIL_CONNECTIVES = /^(?:a|an|and|as|at|by|for|from|in|of|on|or|the|to|with|shaping|across|over)$/i;

function trimTrailingConnectives(words: string[]): string[] {
  while (words.length > 1 && TITLE_TAIL_CONNECTIVES.test(words[words.length - 1]!)) words.pop();
  return words;
}

/** A brief fact rendered as visitor copy: capitalized, with a closing stop — never a bare fragment. */
function capSentence(value: string): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return clean;
  const stopped = /[.!?]$/.test(clean) ? clean : `${clean}.`;
  return `${stopped[0]!.toLocaleUpperCase()}${stopped.slice(1)}`;
}

/**
 * Card bodies must say more than their titles. When the fact is long, the title is a compression and
 * the full fact IS the body; when the fact is short, title and body collapse into the same words
 * ("Service tiers / Service tiers.") — the defect both blinded reviewers named on nearly every item.
 * In that case the body comes from the voice family's elaboration instead of an echo.
 */

/**
 * The fallback intent's marketing audience is "visitors evaluating <product>" — envelope metadata,
 * not a population. Any copy frame that speaks about the audience gets the natural form instead;
 * both v4 review boards flagged the raw phrase as a leak wherever it surfaced.
 */
function copyAudience(plan: IntentPlan): string {
  const match = plan.audience.match(/^visitors evaluating\s+(.+)$/i);
  return match ? `${match[1]} visitors` : plan.audience;
}

function copyKey(value: string): string {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/^(?:a|an|the) /, "").trim();
}

function elaborate(scaffold: ScaffoldCopy, slot: number, subject: string, audience: string): string {
  const frame = scaffold.elaborations[slot % scaffold.elaborations.length]!;
  return capSentence(frame(subject.replace(/[.!?]+$/, ""), audience));
}

function echoFree(fact: string, title: string, scaffold: ScaffoldCopy, audience: string, slot = 0): string {
  const sentence = capSentence(fact);
  // Titles are head-truncations of their fact, so equality alone misses the r4 echo pattern
  // ("Distributed systems — Understand distributed systems."): a body that merely CONTAINS its
  // title restates it. Containment elaborates instead, so the pair reads heading + support.
  if (!copyKey(sentence).includes(copyKey(title))) return sentence;
  return elaborate(scaffold, slot, sentence, audience);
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
  const enumerates = seedEnumerates(committedStyle.registerId);
  const scaffold = resolveScaffold(identity.archetypeId, committedStyle.registerId);
  // Section purposes are author instructions, never visitor copy: cards come from brief facts
  // alone, padded only to the FeatureGrid minimum so short prompts never ship instruction prose.
  const featureCopy = [...contentFacts(plan)];
  while (featureCopy.length < 2) featureCopy.push(featureCopy.length === 0 ? plan.primaryGoal : `Built for ${copyAudience(plan)}.`);
  const product = text(plan.product, 120);
  const blueprint = resolveSeedBlueprint(plan, identity, committedStyle, authoredBlueprint);
  const nodes: PageNode[] = [
      {
        id: "nav_main",
        component: "Navbar",
        componentVersion: 1,
        props: {
          brand: product,
          links: resolvableSeedLinks(seedNavLinks(scaffold), blueprint, "#footer_main"),
        },
      },
      {
        id: "hero_main",
        component: "Hero",
        componentVersion: 1,
        props: {
          eyebrow: scaffold.eyebrow,
          // The display line is the brand, not the brief: every round scored a verbatim-echoed goal
          // headline as template output. The goal survives as the deck, and the metric card carries a
          // real number from the brief when one exists instead of the "01" filler on every page.
          headline: product,
          body: text(capSentence(plan.primaryGoal), 500),
          primaryAction: plan.primaryAction,
          ...(numericBriefStats(plan)[0] ? { metric: numericBriefStats(plan)[0]! } : {}),
        },
      },
      {
        id: "features_main",
        component: "FeatureGrid",
        componentVersion: 1,
        props: {
          heading: scaffold.featuresHeading,
          items: featureCopy.slice(0, 3).map((fact, index) => {
            const title = featureTitle(fact, index, product);
            return {
              // NOT gated on enumeration, unlike the chapter label and the story category. The badge
              // occupies a declared grid track in a dozen archetype, variant and breakpoint rules with
              // per-register proportions (1fr 4fr 7fr, 3.5rem 2fr 3fr, ...); removing it drops the
              // heading into a 1fr-of-12 column, which the sweep caught as four text-measure slivers.
              // Retiring this number means rewriting those grids to explicit placement first.
              badge: String(index + 1).padStart(2, "0"),
              title,
              body: text(echoFree(fact, title, scaffold, copyAudience(plan), index), 500),
            };
          }),
        },
      },
      {
        id: "cta_main",
        component: "CTA",
        componentVersion: 1,
        props: {
          headline: scaffold.ctaHeadline(product),
          body: text(scaffold.ctaBody(product), 500),
          primaryAction: plan.primaryAction,
        },
      },
      {
        id: "footer_main",
        component: "Footer",
        componentVersion: 1,
        props: {
          brand: product,
          columns: [{ heading: scaffold.footerHeading, links: resolvableSeedLinks(seedNavLinks(scaffold), blueprint, "#nav_main") }],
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
  const enumerates = seedEnumerates(committedStyle.registerId);
  const scaffold = resolveScaffold(identity.archetypeId, committedStyle.registerId);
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
        : `Evidence and perspectives for ${copyAudience(plan)}.`,
  );
  const nodes: PageNode[] = [
    {
      id: "nav_main",
      component: "Navbar",
      componentVersion: 1,
      props: {
        brand: publication,
        links: resolvableSeedLinks([{ label: "Issue", href: "#issue" }, { label: "Stories", href: "#stories" }], blueprint, "#footer_main"),
      },
    },
    {
      id: "masthead_main",
      component: "EditorialMasthead",
      componentVersion: 1,
      props: {
        publication,
        issue: "Edition 01",
        category: scaffold.mastheadCategory,
        headline: theme,
        deck: text(`An editorial collection for ${copyAudience(plan)}.`, 2_000),
        byline: text(scaffold.byline(publication), 200),
      },
    },
    {
      id: "stories_main",
      component: "StoryIndex",
      componentVersion: 1,
      props: {
        heading: scaffold.storiesHeading,
        intro: text(`Reports, notes, and evidence tracing ${themePhrase}.`, 1_200),
        items: storyPurposes.slice(0, 6).map((purpose, index) => {
          const title = featureTitle(purpose, index);
          return {
            ...(enumerates ? { category: `Section ${String(index + 1).padStart(2, "0")}` } : {}),
            title,
            summary: text(echoFree(purpose, title, scaffold, copyAudience(plan), index), 1_200),
            href: `#story-${String(index + 1).padStart(2, "0")}`,
          };
        }),
      },
    },
    {
      id: "article_main",
      component: "ArticleBody",
      componentVersion: 1,
      props: {
        kicker: scaffold.articleKicker,
        heading: `Inside ${themePhrase}.`,
        lede: text(`A considered report for ${copyAudience(plan)}.`, 2_000),
        sections: [
          {
            heading: "The context",
            paragraphs: [text(facts.map(capSentence).join(" ") || capSentence(plan.primaryGoal), 4_000)],
          },
          ...facts.slice(0, 3).map((fact, index) => {
            // One honest paragraph per fact. Both v4 reviewers read any generated support
            // sentence as a copy machine ("X — verified before publication." against a brand
            // name); the seed states the brief and leaves prose to the authoring agent.
            return {
              heading: featureTitle(fact, index),
              paragraphs: [text(echoFree(fact, featureTitle(fact, index), scaffold, copyAudience(plan), index), 4_000)],
            };
          }),
          {
            heading: "What follows",
            paragraphs: [text(`The edition continues with evidence, lived context, and perspectives for ${copyAudience(plan)}.`, 4_000)],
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
        statement: scaffold.editionTagline,
        columns: [{ heading: "Edition", links: resolvableSeedLinks([{ label: "Issue", href: "#issue" }, { label: "Stories", href: "#stories" }], blueprint, "#nav_main") }],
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
