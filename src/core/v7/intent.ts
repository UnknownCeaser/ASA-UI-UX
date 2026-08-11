import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type { Diagnostic, PageKind, ValidationResult } from "./contracts.js";

export const SECTION_ROLES = [
  "navigation",
  "hero",
  "features",
  "conversion",
  "footer",
  "content",
  "data",
  "form",
  "detail",
] as const;

export type SectionRole = (typeof SECTION_ROLES)[number];

/**
 * The kinds of concrete artifact a brief can promise, each one something a governed component can
 * honestly render. Closed, so an unknown kind is a schema error rather than a silently ignored
 * section. See `briefDeliverables` below for what earns membership.
 */
export const DELIVERABLE_KINDS = ["tabular", "metrics", "chart", "live-status", "imagery", "spatial"] as const;
export type DeliverableKind = (typeof DELIVERABLE_KINDS)[number];

export interface IntentSection {
  id: string;
  role: SectionRole;
  purpose: string;
  required: boolean;
  /**
   * Present only on a section that exists because the brief promised a concrete artifact. Carrying
   * the kind rather than re-deriving it from `purpose` keeps the demand explicit for every consumer
   * — the seed picks a component from it, and the release audit checks it was actually built.
   *
   * Optional, so every plan written before this existed still validates.
   */
  deliverable?: { kind: DeliverableKind; phrase: string };
}

export interface IntentPlan {
  version: 1;
  pageKind: PageKind;
  product: string;
  audience: string;
  primaryGoal: string;
  primaryAction: { label: string; href: string };
  sections: IntentSection[];
  facts: string[];
  constraints: string[];
}

const Id = Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" });

export const IntentPlanSchema = Type.Object(
  {
    version: Type.Literal(1),
    pageKind: Type.Union([
      Type.Literal("marketing"), Type.Literal("editorial"), Type.Literal("product"),
      Type.Literal("dashboard"), Type.Literal("onboarding"), Type.Literal("auth"), Type.Literal("settings"),
    ]),
    product: Type.String({ minLength: 1, maxLength: 200 }),
    audience: Type.String({ minLength: 1, maxLength: 300 }),
    primaryGoal: Type.String({ minLength: 1, maxLength: 400 }),
    primaryAction: Type.Object(
      {
        label: Type.String({ minLength: 1, maxLength: 120 }),
        href: Type.String({ minLength: 1, maxLength: 2_048, pattern: "^(?:/|#|https://|mailto:|tel:)" }),
      },
      { additionalProperties: false },
    ),
    sections: Type.Array(
      Type.Object(
        {
          id: Id,
          role: Type.Union(SECTION_ROLES.map((role) => Type.Literal(role))),
          purpose: Type.String({ minLength: 1, maxLength: 500 }),
          required: Type.Boolean(),
          // Optional under `additionalProperties: false`: a required field here would invalidate
          // every plan persisted before it existed, since artifacts re-validate on read.
          deliverable: Type.Optional(Type.Object({
            kind: Type.Union(DELIVERABLE_KINDS.map((kind) => Type.Literal(kind))),
            phrase: Type.String({ minLength: 1, maxLength: 200 }),
          }, { additionalProperties: false })),
        },
        { additionalProperties: false },
      ),
      { minItems: 1, maxItems: 24 },
    ),
    facts: Type.Array(Type.String({ minLength: 1, maxLength: 500 }), { maxItems: 40 }),
    constraints: Type.Array(Type.String({ minLength: 1, maxLength: 500 }), { maxItems: 30 }),
  },
  { additionalProperties: false },
);

export function validateIntentPlan(input: unknown): ValidationResult<IntentPlan> {
  const diagnostics: Diagnostic[] = [...Value.Errors(IntentPlanSchema, input)].map((error) => ({
    code: "V7_SCHEMA_INVALID",
    severity: "error",
    owner: "author",
    path: error.path || "/",
    message: `IntentPlan: ${error.message}`,
  }));
  if (diagnostics.length > 0) return { ok: false, diagnostics };
  const plan = input as IntentPlan;
  const ids = new Set<string>();
  for (const section of plan.sections) {
    if (ids.has(section.id)) diagnostics.push({
      code: "V7_NODE_DUPLICATE_ID",
      severity: "error",
      owner: "author",
      path: "/sections",
      message: `Intent section id "${section.id}" is not unique.`,
    });
    ids.add(section.id);
  }
  return diagnostics.length ? { ok: false, diagnostics } : { ok: true, value: plan, diagnostics };
}

function inferPageKind(prompt: string): PageKind {
  if (/\b(dashboard|admin|analytics|console|back[ -]?office)\b/i.test(prompt)) return "dashboard";
  if (/\b(settings|preferences|configuration)\b/i.test(prompt)) return "settings";
  if (/\b(sign[ -]?in|log[ -]?in|authentication|register|sign[ -]?up)\b/i.test(prompt)) return "auth";
  if (/\b(onboarding|setup wizard|getting started flow)\b/i.test(prompt)) return "onboarding";
  if (/\b(article|magazine|editorial|publication|story)\b/i.test(prompt)) return "editorial";
  if (/\b(product detail|product page|catalog item|storefront)\b/i.test(prompt)) return "product";
  return "marketing";
}

const REQUEST_PREFIX = /^(?:(?:please\s+)?(?:create|build|design|generate|make|publish)\s+)?(?:an?\s+)?(?:(?:marketing|product|editorial)\s+)?(?:site|website|page|magazine|publication|journal)\s+for\s+/i;
/**
 * Last-resort subject extraction. REQUEST_PREFIX enumerates the request nouns we know
 * ("… site/magazine/journal for X"), but a real prompt says "publish an editorial REVIEW for X" or
 * "build a STOREFRONT for X" just as often. Without this fallback the prefix simply fails to match,
 * `product` becomes the entire prompt, and every downstream field degrades to "Explore <whole prompt>"
 * — silently, and only visible as a 19-word headline that the display-copy gate then refuses.
 */
const GENERIC_REQUEST_PREFIX = /^(?:please\s+)?(?:create|build|design|generate|make|publish|write|launch)\b[^,]{0,60}?\sfor\s+/i;

const SUBJECT_BREAK = /^(.*?)(?=,|\s+(?:with|that|which|focused\s+on|featuring|presenting|publishing|explaining|showing|reporting|balancing)\b|[.!?]|$)/i;

/** Verbs that begin an ACTION phrase. `briefTopics` already splits on these, so a topic very often
 *  starts with one — and "A visual study of understand distributed systems" is the result. */
const LEADING_VERB = /^(?:understand|compare|start|publish|present|explain|show|report|feature|balance|focus|offer|provide|support|connect|explore|discover|build|create|manage|track|learn|find|get|see|read|browse|book|rent|order|join)\b/i;

/**
 * Returns a phrase that reads correctly after a preposition ("a study OF x", "a composition FOR x").
 * An action phrase cannot occupy that slot, so the caller's subject is used instead. Both reviewers
 * in the copy round flagged the ungrammatical form, and it is visible in shipped captures.
 */
export function prepositionalSubject(goal: string, fallbackSubject: string): string {
  const clean = goal.replace(/[.!?]+$/, "").trim();
  if (!clean) return fallbackSubject;
  return LEADING_VERB.test(clean) ? fallbackSubject : clean;
}

/** Word-clamp, local to this module: seed.ts owns its own copy and imports from here, not the reverse. */
function clampWords(value: string, maxWords: number): string {
  const words = value.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  return words.length <= maxWords ? value.trim() : words.slice(0, maxWords).join(" ");
}

function sentence(value: string): string {
  const clean = value.replace(/\s+/g, " ").replace(/^[,;:\s]+|[,;:\s]+$/g, "").trim();
  if (!clean) return "";
  return `${clean[0]!.toUpperCase()}${clean.slice(1).replace(/[.!?]+$/, "")}.`;
}

function titleCaseGeneric(value: string): string {
  const clean = value.replace(/^(?:an?|the)\s+/i, "").trim();
  if (/[A-Z]/.test(clean)) return clean;
  return clean.replace(/\b\w/g, (character) => character.toUpperCase());
}

function fallbackProduct(prompt: string): { product: string; remainder: string } {
  let withoutRequest = prompt.replace(REQUEST_PREFIX, "").trim();
  if (withoutRequest === prompt.trim()) withoutRequest = prompt.replace(GENERIC_REQUEST_PREFIX, "").trim();
  if (withoutRequest === prompt.trim()) {
    const concise = prompt
      .replace(/^(?:an?|the)\s+/i, "")
      .replace(/\b(?:marketing\s+)?(?:site|website|page)\b.*$/i, "")
      .trim();
    return { product: titleCaseGeneric(concise || "Untitled product"), remainder: "" };
  }
  const subject = withoutRequest.match(SUBJECT_BREAK)?.[1]?.trim() || withoutRequest;
  return {
    product: titleCaseGeneric(subject),
    remainder: withoutRequest.slice(subject.length).replace(/^[,\s]+/, "").replace(/[.!?]+$/, "").trim(),
  };
}

function briefTopics(remainder: string): string[] {
  if (!remainder) return [];
  const normalized = remainder
    .replace(/^(?:an?\s+[^,]{1,80}?\s+)?(?:that\s+helps?\s+[^,]{1,50}?\s+)?(?=(?:understand|compare|start|publish|present|explain|show|report|feature|balance|focus|offer|provide|support|connect)\b)/i, "")
    .replace(/^(?:with|featuring|presenting|publishing|explaining|showing|reporting|balancing|focused\s+on|that\s+helps?)\s+/i, "");
  return normalized
    // A comma between digits is a thousands separator, not a clause boundary. Splitting on it turned
    // "a public collection of 40,000 coastal survey photographs" into the fact "A public collection of
    // 40." plus an orphan "000 coastal survey photographs" — which then became the page's headline. Six
    // rounds missed it because every brief in the corpus happened to contain no number above 999.
    .split(/,(?!\d{3}(?!\d))\s*|\s+and\s+/i)
    .map((part) => part.replace(/^(?:with|its|their)\s+/i, "").trim())
    .filter((part) => part.length >= 3)
    .slice(0, 8)
    .map(sentence);
}

/**
 * What the brief promises the page will SHOW, as opposed to what it says.
 *
 * Round 10's dominant defect was pages that name a deliverable instead of building it — "no floor
 * map, no route map, no live-status display despite those being the explicit deliverables". Part of
 * the cause is upstream of any authoring decision: `SECTION_SETS` is a constant per page kind, so a
 * marketing brief demanding a live lending table got navigation/hero/features/conversion/footer and
 * the promise had nowhere to land. Its content survived only as `facts` — prose in, prose out.
 *
 * Deliberately narrow. A phrase earns a section only when a governed component could honestly render
 * it: bare `reports`, `stories`, `essays` and `findings` are excluded on purpose, because they are
 * prose deliverables and a DataLedger would misrepresent them. Recall is meant to be improved by
 * measurement, not by widening this list on intuition — `brief-deliverables.test.ts` pins the corpus
 * behaviour, including the two prompts the browser snapshots are built from.
 */

export interface BriefDeliverable {
  id: string;
  /** The brief's own words, so downstream surfaces can quote the promise rather than paraphrase it. */
  phrase: string;
  kind: DeliverableKind;
}

/** First match wins, so more specific phrasings must precede the general ones they contain. */
const DELIVERABLE_LEXICON: ReadonlyArray<readonly [RegExp, DeliverableKind]> = [
  [/\b(?:live(?:\s+service)?\s+status|service\s+status|status\s+board|real[-\s]?time\s+\w+|departures?\s+and\s+arrivals?)\b/i, "live-status"],
  [/\b(?:floor\s*(?:map|plan)s?|floorplans?|site\s+plans?|seating\s+plans?|route\s+(?:maps?|guides?)|wayfinding|routes?)\b/i, "spatial"],
  [/\b(?:maps?)\b/i, "spatial"],
  [/\b(?:timetables?|schedules?|availability|inventor(?:y|ies)|catalogues?|catalogs?|kit\s+lists?|run\s+sizes?|paper\s+stocks?|specifications?|specs?|turnaround\s+times?|price\s+lists?|prices|pricing|service\s+tiers?|season\s+ticket\s+options?|fixtures?|rosters?|directory)\b/i, "tabular"],
  // Hyphens are not optional decoration here: r10's own Common Hours brief writes "lending-data",
  // which a whitespace-only pattern misses, sending the exact cell this work exists for down the
  // wrong branch.
  [/\b(?:lending[-\s]?data|borrowing[-\s]?(?:data|figures)|recovery\s+rates?|statistics|metrics|figures)\b/i, "metrics"],
  // No "one year of X" here on purpose. It reads as a chart but is usually the SUBJECT of a study the
  // metrics rule already caught — on r10's Common Hours brief it made one promise classify twice.
  // Chart fires only on explicit chart language.
  [/\b(?:charts?|graphs?|plotted|trends?\s+over\s+time)\b/i, "chart"],
  [/\b(?:galler(?:y|ies)|photo\s+essays?|photographs?|lookbooks?|portfolios?)\b/i, "imagery"],
];

/** Evidence kinds are argued on the page's data axis; imagery is inspected on its detail axis. */
const DELIVERABLE_ROLE: Readonly<Record<DeliverableKind, SectionRole>> = {
  tabular: "data",
  metrics: "data",
  chart: "data",
  "live-status": "data",
  spatial: "data",
  imagery: "detail",
};

/**
 * The deliverables slate's master switch — r13's precondition, per the r9 doctrine that a knowledge
 * channel has to be removable to be measurable. `ASA_V7_DELIVERABLES=off` restores the pre-slate
 * engine as an experimental control arm; anything else (including unset) is the shipped engine.
 *
 * One gate, here at the classifier, silences the whole treatment chain by construction: no
 * deliverable sections from `sectionsFor`, so no seed splice (`withDeliverableSections` reads the
 * plan), no deliverable findings from `auditBriefDeliverables` (same), nothing for the replay
 * rejection channel to teach. The two channels the plan does not carry — blueprint→retrieval
 * visibility and the seed-honesty prompt rule — check this switch at their own sites in
 * `authoring-session.ts`. Deliberately NOT switched, because they are shared instrument rather than
 * treatment: the `Diagram` catalog entry, artifact-obligation capability and payload floors, the
 * provenance audit, the 28-call budget, and every renderer/capture/compile gate.
 *
 * `typeof process` guard: this module is part of the browser runtime bundle, where `process` may not
 * exist — the switch is a harness affordance and the browser always gets the shipped engine.
 */
export function deliverablesSlateEnabled(): boolean {
  return typeof process === "undefined" || process.env["ASA_V7_DELIVERABLES"] !== "off";
}

export function briefDeliverables(prompt: string): readonly BriefDeliverable[] {
  if (!deliverablesSlateEnabled()) return [];
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const found: BriefDeliverable[] = [];
  const claimed = new Set<DeliverableKind>();
  for (const [pattern, kind] of DELIVERABLE_LEXICON) {
    if (claimed.has(kind)) continue;
    const hit = clean.match(pattern)?.[0];
    if (!hit) continue;
    claimed.add(kind);
    found.push({ id: `deliverable_${found.length + 1}_${kind.replace("-", "_")}`, phrase: hit.toLowerCase(), kind });
  }
  // Two is the cap the seed splice also honours: a page owing five artifacts is a brief problem, and
  // growing the spine without bound is what r10's responsiveCoherence finding warns against.
  return found.slice(0, 2);
}

function actionFromBrief(prompt: string, pageKind: PageKind): { label: string; href: string } {
  const choices: Array<[RegExp, string]> = [
    [/technical trial|start a trial|free trial/i, "Start technical trial"],
    [/membership/i, "Become a member"],
    [/direct reservations?|book(?:ing)?/i, "Reserve directly"],
    [/fellowship applications?/i, "Apply for fellowship"],
    [/sales enquir(?:y|ies)|contact sales/i, "Contact sales"],
    [/project enquir(?:y|ies)/i, "Start a project enquiry"],
    [/ways? to participate|participation/i, "Participate"],
    [/ticket sales?|tickets/i, "Buy tickets"],
    [/donation options?|donate/i, "Donate"],
    [/preorders?|pre-order/i, "Preorder"],
    [/shopping calls? to action|shop(?:ping)?/i, "Shop the collection"],
  ];
  return {
    label: choices.find(([pattern]) => pattern.test(prompt))?.[1] ?? (pageKind === "auth" ? "Continue" : "Explore"),
    href: "#start",
  };
}

function audienceFromBrief(prompt: string, product: string): string {
  const helped = prompt.match(/\bhelps?\s+([^,.]{3,90}?)\s+(?:understand|compare|start|manage|publish|present|explain|show|report|integrate)\b/i)?.[1];
  if (helped) return helped.replace(/^(?:the|a|an)\s+/i, "").trim();
  const explicit = [...prompt.matchAll(/\bfor\s+([^,.]{3,90})/gi)]
    .map((match) => match[1]!.replace(/^(?:the|a|an)\s+/i, "").trim())
    .find((value) => !new RegExp(`^${product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i").test(value) &&
      !/^(?:a\s+)?(?:marketing|product|editorial)?\s*(?:site|website|page)\b/i.test(value));
  return explicit || `visitors evaluating ${product}`;
}

const SECTION_SETS: Record<PageKind, Array<[SectionRole, string]>> = {
  marketing: [
    ["navigation", "Orient visitors and expose the primary action."],
    ["hero", "State the proposition and the clearest next step."],
    ["features", "Explain the strongest differentiated capabilities."],
    ["conversion", "Close the narrative with one focused action."],
    ["footer", "Provide secondary navigation and provenance."],
  ],
  editorial: [["navigation", "Identify the publication."], ["hero", "Establish the story."], ["content", "Present the article."], ["footer", "Close with provenance."]],
  product: [["navigation", "Orient shoppers."], ["hero", "Present the product and purchase action."], ["features", "Explain product details."], ["conversion", "Provide purchase action."], ["footer", "Provide store navigation."]],
  dashboard: [["navigation", "Expose application areas."], ["data", "Show current status and actionable data."], ["detail", "Support inspection." ]],
  onboarding: [["navigation", "Show progress and escape routes."], ["form", "Collect the minimum setup information."], ["conversion", "Advance setup."]],
  auth: [["hero", "Establish trust and product identity."], ["form", "Collect credentials safely."]],
  settings: [["navigation", "Expose settings categories."], ["form", "Edit governed preferences."], ["conversion", "Save changes clearly."]],
};

/**
 * The page kind's standing spine, plus a section for anything the brief promised to show that the
 * spine has no room for.
 *
 * `SECTION_SETS` stays exactly as it was — it is the floor, and a brief that promises nothing
 * concrete produces byte-identical sections to before. The append only fires when the brief names an
 * artifact AND no existing section already carries that role, so a dashboard (which already has
 * `data`) is untouched.
 */
function sectionsFor(pageKind: PageKind, prompt: string): IntentSection[] {
  const sections: IntentSection[] = SECTION_SETS[pageKind].map(([role, purpose], index) => ({
    id: `section_${String(index + 1).padStart(2, "0")}_${role}`,
    role,
    purpose,
    required: true,
  }));
  for (const deliverable of briefDeliverables(prompt)) {
    const role = DELIVERABLE_ROLE[deliverable.kind];
    // A page kind that already argues on this axis needs nothing added — a dashboard has `data` by
    // construction. But two promises sharing an axis are still two promises: Foldspace owes a floor
    // map AND a schedule, and collapsing them by role silently drops one before anything can check
    // it was built.
    if (sections.some((section) => section.role === role && !section.deliverable)) continue;
    sections.push({
      id: `section_${String(sections.length + 1).padStart(2, "0")}_${role}`,
      role,
      // The brief's own words, so the author reads the promise rather than a paraphrase of it.
      purpose: `Show the ${deliverable.phrase} the brief promises, as the artifact itself rather than a description of it.`,
      required: true,
      deliverable: { kind: deliverable.kind, phrase: deliverable.phrase },
    });
  }
  return sections;
}

/** Deterministic, zero-cost plan used as a fallback and as the seed for a later model-authored plan. */
export function createFallbackIntentPlan(prompt: string): IntentPlan {
  const clean = prompt.replace(/\s+/g, " ").trim().slice(0, 500) || "Untitled product";
  const pageKind = inferPageKind(clean);
  const { product, remainder } = fallbackProduct(clean);
  const topics = briefTopics(remainder);
  const primaryAction = actionFromBrief(clean, pageKind);
  const editorialTopic = topics.find((topic) => !/\b(?:issue contents?|lead article|table of contents|complete article)\b/i.test(topic));
  const proposition = (pageKind === "editorial" ? editorialTopic : topics[0])?.replace(/[.]$/, "") || `Explore ${product}`;
  const audience = pageKind === "editorial" ? `readers of ${product}` : audienceFromBrief(clean, product);
  return {
    version: 1,
    pageKind,
    product: product.slice(0, 200),
    audience: audience.slice(0, 300),
    // Clamped to the display-copy budget the compiler enforces for headline roles. An over-length
    // proposition used to fail the whole page at compile time rather than degrade gracefully.
    primaryGoal: sentence(clampWords(proposition, 8)).slice(0, 400),
    primaryAction,
    sections: sectionsFor(pageKind, clean),
    facts: topics,
    constraints: ["Do not invent product facts that are absent from the brief."],
  };
}
