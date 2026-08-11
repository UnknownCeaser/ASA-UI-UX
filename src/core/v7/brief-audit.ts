/**
 * Brief audits — two checks that live where the brief lives, upstream of any author.
 *
 * Round 10 exposed both gaps. First, an unsatisfiable assignment: the fog-observatory register
 * structurally forbade photographic media while its brief was a photo archive, so the author did
 * the only legal thing and the board correctly failed the outcome — a defect committed at pairing
 * time, before anyone authored a word. Second, silent omission: briefs promised twenty-two
 * artists, dates, a win record, and the pages recycled three facts while stating none of it;
 * reviewers were the first line that noticed.
 *
 * `auditBriefRegisterFit` refuses the first class when a cell is constructed. `auditBriefContentCoverage`
 * closes the second: every concrete token the brief commits to — numbers, number-words, named
 * entities — must appear in the page's copy or be addressed by the document's content inventory
 * (stated or declined). Copy presence satisfies directly: coverage is the goal and the inventory
 * is the instrument, so a page that pays a fact without declaring it owes nothing further.
 */
import type { PageDocument } from "./contracts.js";
import type { DeliverableKind, IntentPlan } from "./intent.js";
import type { PageNode } from "./contracts.js";
import { artifactShortfall } from "./compiler.js";

export interface BriefFitFinding {
  registerId: string;
  need: string;
  evidence: string;
}

/** The discovered incompatibility class: a brief about photography paired with a register that
 *  cannot legally bind a photograph. Extend only with classes a board has actually surfaced.
 *  Accepts a register seed (`media`) or a composed register (`mediaRecipe.allowedModes`).
 *
 *  The detector was a list of the literal phrases one earlier board happened to say, so round 6 slipped
 *  "a reading-room photo series" past it onto chrome-foundry, which admits no photographic media: the
 *  author's only legal page was abstract plates, and all four of that cell's labels failed it for
 *  having no library imagery at all. The bare noun is what briefs actually use, so the bare noun is
 *  what this matches. */
export function auditBriefRegisterFit(
  brief: string,
  register: { id: string; media?: readonly string[]; mediaRecipe?: { allowedModes: readonly string[] } },
): BriefFitFinding[] {
  const findings: BriefFitFinding[] = [];
  const admitted = register.media ?? register.mediaRecipe?.allowedModes ?? [];
  const photographic = brief.match(/\bphotograph\w*|\bphotos?\b|\bfilm stills?\b/i);
  if (photographic && !admitted.includes("photographic")) {
    findings.push({
      registerId: register.id,
      need: "photographic",
      evidence: `the brief says "${photographic[0]}" but register ${register.id} admits only [${admitted.join(", ")}] — the author's only legal page cannot show what the brief is about`,
    });
  }
  return findings;
}

export interface BriefCoverageFinding {
  token: string;
  kind: "number" | "name";
}

const NUMBER_WORD =
  /\b(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|ten|two|three|four|five|six|seven|eight|nine|hundred|thousand)\b/gi;

function collectDocumentText(document: PageDocument): string {
  const parts: string[] = [];
  const walk = (value: unknown): void => {
    if (typeof value === "string") parts.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  for (const node of document.nodes) walk(node);
  for (const obligation of document.content?.obligations ?? []) {
    parts.push(obligation.fact, ...obligation.mustInclude);
    if ("declined" in obligation.coverage) parts.push(obligation.coverage.declined);
  }
  return parts.join(" ").toLowerCase();
}

const WORD_DIGITS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
};

/** "twenty-two" ↔ 22, "four" ↔ 4 — a page may pay a worded fact in digits ("04 partners"). */
function digitEquivalent(word: string): number | undefined {
  const [tens, ones] = word.toLowerCase().split("-");
  const base = WORD_DIGITS[tens!];
  if (base === undefined) return undefined;
  return ones ? base + (WORD_DIGITS[ones] ?? 0) : base;
}

export function auditBriefContentCoverage(brief: string, document: PageDocument): BriefCoverageFinding[] {
  const haystack = collectDocumentText(document);
  const findings: BriefCoverageFinding[] = [];
  const seen = new Set<string>();
  const require = (token: string, kind: BriefCoverageFinding["kind"]): void => {
    const key = token.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    if (haystack.includes(key)) return;
    if (kind === "number") {
      const digits = digitEquivalent(key) ?? Number(key.replace(/[,%]/g, ""));
      if (Number.isFinite(digits) && new RegExp(`(?<![\\d.])0*${digits}(?![\\d.])`).test(haystack.replace(/,/g, ""))) return;
    }
    findings.push({ token, kind });
  };
  for (const match of brief.matchAll(/\d[\d,.%]*/g)) require(match[0], "number");
  for (const match of brief.matchAll(NUMBER_WORD)) require(match[0], "number");
  // Named entities: capitalized runs (allowing "&" joins) that are not merely sentence-initial
  // words — "Create a marketing site for Corrick & Bell" owes "Corrick & Bell", not "Create".
  for (const match of brief.matchAll(/\b[A-Z][A-Za-z]+(?:\s+(?:&\s+)?[A-Z][A-Za-z]+)*\b/g)) {
    const sentenceInitial = match.index === 0 || /[.!?]\s+$/.test(brief.slice(0, match.index));
    if (sentenceInitial && !match[0].includes(" ")) continue;
    require(match[0], "name");
  }
  return findings;
}

export interface BriefDeliverableFinding {
  /** The brief's own words for what it promised, so the author reads the promise, not a paraphrase. */
  phrase: string;
  kind: DeliverableKind;
  /** Why the promise is not yet met — either nothing claims it, or what claims it is not the thing. */
  reason: "undeclared" | "unbuilt";
}

/**
 * What the brief promised to SHOW, and whether the document actually shows it.
 *
 * This is the reporting half of the artifact obligation. The compiler enforces at release, but a
 * release failure arrives too late to teach: `scripts/v7-subagent-authoring.ts` feeds authors only
 * rejection text between attempts, so anything absent from that channel is invisible to the next
 * cycle — which is exactly how round 10's omissions survived two clean replays.
 *
 * A declined obligation produces no finding. Declining with a reason a reviewer can weigh is a
 * legitimate answer to a promise the brief did not supply the material for; pretending otherwise
 * would push authors to fabricate, which is worse than the defect being fixed.
 */
export function auditBriefDeliverables(plan: IntentPlan, document: PageDocument): BriefDeliverableFinding[] {
  const promised = plan.sections
    .map((section) => section.deliverable)
    .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);
  if (promised.length === 0) return [];

  const nodesById = new Map<string, PageNode>();
  const index = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      nodesById.set(node.id, node);
      for (const children of Object.values(node.slots ?? {})) index(children);
    }
  };
  index(document.nodes);

  const obligations = document.content?.obligations ?? [];
  const findings: BriefDeliverableFinding[] = [];
  for (const deliverable of promised) {
    // Token match, not substring: r10's own brief writes "lending-data" where an author writes
    // "lending data", and a hyphen must not decide whether a promise counts as claimed.
    const phraseTokens = deliverable.phrase.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const claims = obligations.filter((obligation) => {
      if (obligation.kind !== "artifact") return false;
      const haystack = `${obligation.fact} ${obligation.mustInclude.join(" ")}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      return phraseTokens.every((token) => haystack.includes(token));
    });
    if (claims.length === 0) {
      findings.push({ phrase: deliverable.phrase, kind: deliverable.kind, reason: "undeclared" });
      continue;
    }
    if (claims.some((obligation) => "declined" in obligation.coverage)) continue;
    // Built means built: reuse the compiler's own payload bar rather than a second opinion about it.
    const satisfied = claims.some((obligation) => {
      const nodeId = "nodeId" in obligation.coverage ? obligation.coverage.nodeId : undefined;
      const node = nodeId ? nodesById.get(nodeId) : undefined;
      return node !== undefined && artifactShortfall(node) === undefined;
    });
    if (!satisfied) findings.push({ phrase: deliverable.phrase, kind: deliverable.kind, reason: "unbuilt" });
  }
  return findings;
}

export interface BriefProvenanceFinding {
  obligationId: string;
  nodeId: string;
  /** Numeric specifics in the covering node that trace to nothing in the brief. */
  tokens: readonly string[];
  /** `claimed-brief` is the serious one: the document asserts traceability and the numbers refute it. */
  reason: "claimed-brief" | "undeclared";
}

/** Numeric specifics worth tracing: two or more significant digits, or currency/percent shapes.
 *  Single digits and zero-padded ordinals ("01", "02") are scaffold numbering, not claims. */
function numericSpecifics(value: unknown, into: string[]): void {
  if (typeof value === "string") {
    for (const match of value.matchAll(/\d[\d,.%]*/g)) {
      const digits = match[0].replace(/\D/g, "");
      if (digits.length >= 2 && !/^0\d$/.test(match[0])) into.push(match[0]);
    }
  } else if (Array.isArray(value)) for (const item of value) numericSpecifics(item, into);
  else if (typeof value === "number") { if (String(value).replace(/\D/g, "").length >= 2) into.push(String(value)); }
  else if (value && typeof value === "object") for (const item of Object.values(value)) numericSpecifics(item, into);
}

/**
 * The direction `auditBriefContentCoverage` never looked: page → brief.
 *
 * Coverage asks whether the brief's tokens reached the page. Nothing asked whether the page's
 * numbers came FROM the brief — and r11 showed what grows in that gap: a lending study of invented
 * monthly loan counts, fares priced from nowhere, praised by a blinded reviewer as "real". The
 * artifact payload floor demands substance; briefs rarely supply it; without this audit the only
 * resolution is quiet invention presented as fact.
 *
 * Declared-illustrative nodes are exempt — FPO data is the comp tradition and the declaration is the
 * honesty. What this audit refuses is the third state: numbers that trace to nothing, presented
 * under no declaration at all, or worse under a `brief` claim they refute.
 */
export function auditBriefProvenance(brief: string, document: PageDocument): BriefProvenanceFinding[] {
  const haystack = brief.toLowerCase().replace(/,/g, "");
  const traced = (token: string): boolean => {
    if (brief.toLowerCase().includes(token.toLowerCase())) return true;
    const digits = Number(token.replace(/[,%]/g, ""));
    return Number.isFinite(digits) && new RegExp(`(?<![\\d.])0*${digits}(?![\\d.])`).test(haystack);
  };

  const nodesById = new Map<string, PageNode>();
  const index = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      nodesById.set(node.id, node);
      for (const children of Object.values(node.slots ?? {})) index(children);
    }
  };
  index(document.nodes);

  const findings: BriefProvenanceFinding[] = [];
  for (const obligation of document.content?.obligations ?? []) {
    if (obligation.kind !== "artifact" || !("nodeId" in obligation.coverage)) continue;
    if (obligation.provenance === "illustrative") continue;
    const node = nodesById.get(obligation.coverage.nodeId);
    if (!node) continue;
    const tokens: string[] = [];
    numericSpecifics(node.props, tokens);
    const untraced = [...new Set(tokens.filter((token) => !traced(token)))];
    if (untraced.length === 0) continue;
    findings.push({
      obligationId: obligation.id,
      nodeId: node.id,
      tokens: untraced,
      reason: obligation.provenance === "brief" ? "claimed-brief" : "undeclared",
    });
  }
  return findings;
}
