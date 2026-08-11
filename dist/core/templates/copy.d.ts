/**
 * ASA V5 — the optional CHEAP copy pass for template renders.
 *
 * A template render is $0.00 with deriveTemplateContent (deterministic, generic copy). When
 * ASA_TEMPLATE_COPY_LLM=true, this fills the SAME slots with one cheap call instead — the model writes
 * a handful of strings (headline, subhead, 3 features), never HTML/CSS, so it costs ~an order of
 * magnitude less than the multi-turn composition agent. It runs on the archetype-select tier (the
 * cheapest configured model) and records into the job cost meter under the "template-copy" role.
 *
 * Never throws: on any failure the caller keeps the deterministic content, so a template vibe always
 * renders.
 */
import type { JobCostMeter } from "../generation/cost-meter.js";
import type { DesignSystem } from "../design-system/types.js";
import type { Archetype } from "../archetypes/types.js";
import type { TemplateContent } from "./types.js";
/** True when the LLM copy pass is enabled (default: off → deterministic, $0 copy). */
export declare function templateCopyLlmEnabled(): boolean;
/**
 * Fill the template copy slots with one cheap call. Returns a partial content object to merge over the
 * deterministic base. Never throws — returns {} on any failure so the caller falls back to derived copy.
 */
export declare function generateTemplateCopy(prompt: string, ds: DesignSystem, archetype: Archetype, meter?: JobCostMeter): Promise<Partial<TemplateContent>>;
//# sourceMappingURL=copy.d.ts.map