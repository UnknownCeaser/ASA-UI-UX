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
/** Build the discovery questions for a prompt (task-type first, then audience + the single key action). */
export declare function buildClarifyQuestions(prompt: string): ClarifyQuestion[];
/** Fold clarify answers into an enriched prompt the generate flow can use directly. */
export declare function applyClarifyAnswers(prompt: string, answers: Record<string, string>): string;
//# sourceMappingURL=clarify.d.ts.map