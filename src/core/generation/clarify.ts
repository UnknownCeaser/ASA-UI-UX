/**
 * V6 — a lightweight clarify-intent pre-flight (Open Design's GenUI "ask task-type first" pattern). ASA
 * generates straight from the raw prompt; a short discovery step sharpens an ambiguous brief before the
 * expensive fan-out. Pure + no-LLM: returns structured questions the webview asks, then folds the answers
 * back into the prompt before POST /generate. Skips a question the prompt already answers.
 */

export interface ClarifyQuestion {
  id: string;
  question: string;
  /** Optional choice list — a structured GenUI form field; absent = free text. */
  options?: string[];
}

const PRODUCT_TYPES = [
  "Landing Page",
  "SaaS Web App",
  "Dashboard/Analytics",
  "Portfolio",
  "Blog/Content",
  "E-commerce Store",
  "Developer Tool",
  "AI Tool Interface",
  "Gaming",
  "Other",
];

/** True if the prompt already names a product-type (so we don't ask what we already know). */
function namesProductType(prompt: string): boolean {
  return /\b(landing page|dashboard|analytics|portfolio|blog|shop|store|e-?commerce|game|gaming|saas|web app|developer tool|docs?)\b/i.test(prompt);
}

/** Build the discovery questions for a prompt (task-type first, then audience + the single key action). */
export function buildClarifyQuestions(prompt: string): ClarifyQuestion[] {
  const qs: ClarifyQuestion[] = [];
  if (!namesProductType(prompt)) {
    qs.push({ id: "productType", question: "What are you making?", options: PRODUCT_TYPES });
  }
  qs.push({ id: "audience", question: "Who is the primary audience?" });
  qs.push({ id: "primaryAction", question: "What is the single most important action a visitor should take?" });
  return qs;
}

/** Fold clarify answers into an enriched prompt the generate flow can use directly. */
export function applyClarifyAnswers(prompt: string, answers: Record<string, string>): string {
  const extra: string[] = [];
  if (answers["productType"]) extra.push(`Product type: ${answers["productType"]}.`);
  if (answers["audience"]) extra.push(`Audience: ${answers["audience"]}.`);
  if (answers["primaryAction"]) extra.push(`Primary action: ${answers["primaryAction"]}.`);
  return extra.length ? `${prompt}\n\n${extra.join(" ")}` : prompt;
}
