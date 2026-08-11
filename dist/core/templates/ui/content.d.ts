/**
 * Deterministic UI content fabrication — the zero-LLM slot filler for UI templates.
 *
 * A UI render needs plausible DOMAIN data (nav labels, table columns, rows, form groups), not
 * marketing copy. A small keyword→domain table maps the prompt to a schema ("food" → Orders with
 * dish/courier columns); everything else (row values, deltas, dates) is fabricated from a seeded
 * PRNG hashed off the prompt, so the same prompt always renders the same surface. A cheap copy
 * pass can replace this wholesale — the contract is just UIContent.
 */
import type { DesignSystem } from "../../design-system/types.js";
import type { UIContent } from "./types.js";
export declare function deriveUIContent(prompt: string, ds: DesignSystem): UIContent;
//# sourceMappingURL=content.d.ts.map