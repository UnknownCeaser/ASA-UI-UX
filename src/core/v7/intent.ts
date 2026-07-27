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

export interface IntentSection {
  id: string;
  role: SectionRole;
  purpose: string;
  required: boolean;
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
    sections: SECTION_SETS[pageKind].map(([role, purpose], index) => ({
      id: `section_${String(index + 1).padStart(2, "0")}_${role}`,
      role,
      purpose,
      required: true,
    })),
    facts: topics,
    constraints: ["Do not invent product facts that are absent from the brief."],
  };
}
