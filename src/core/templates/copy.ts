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

import { completeSimple, type Tool } from "@earendil-works/pi-ai/compat";
import { type Static, Type } from "@sinclair/typebox";
import { getAsaApiKey, getAsaModel } from "../generation/model-config.js";
import type { JobCostMeter } from "../generation/cost-meter.js";
import type { DesignSystem } from "../design-system/types.js";
import type { Archetype } from "../archetypes/types.js";
import type { TemplateContent } from "./types.js";

const copySchema = Type.Object({
  brandName: Type.String({ minLength: 1, description: "A short, memorable product/brand name (1-3 words) fitting the prompt." }),
  eyebrow: Type.String({ description: "A 2-4 word uppercase kicker above the headline." }),
  headline: Type.String({ minLength: 1, description: "The hero headline — punchy, ≤ 8 words, no trailing period." }),
  subhead: Type.String({ description: "One supporting sentence under the headline (≤ 20 words)." }),
  ctaPrimary: Type.String({ description: "Primary button label (1-3 words), e.g. 'Start free'." }),
  ctaSecondary: Type.String({ description: "Secondary button label (1-3 words), e.g. 'See how'." }),
  features: Type.Array(
    Type.Object({
      title: Type.String({ minLength: 1, description: "A 2-4 word feature title." }),
      body: Type.String({ minLength: 1, description: "One sentence describing the feature (≤ 18 words)." }),
    }),
    { minItems: 3, maxItems: 3, description: "Exactly three feature cells." },
  ),
});

const copyTool: Tool<typeof copySchema> = {
  name: "write_page_copy",
  description: "Write the copy slots for a landing page. Call exactly once with all fields filled.",
  parameters: copySchema,
};

/** True when the LLM copy pass is enabled (default: off → deterministic, $0 copy). */
export function templateCopyLlmEnabled(): boolean {
  return process.env["ASA_TEMPLATE_COPY_LLM"] === "true";
}

/**
 * Fill the template copy slots with one cheap call. Returns a partial content object to merge over the
 * deterministic base. Never throws — returns {} on any failure so the caller falls back to derived copy.
 */
export async function generateTemplateCopy(
  prompt: string,
  ds: DesignSystem,
  archetype: Archetype,
  meter?: JobCostMeter,
): Promise<Partial<TemplateContent>> {
  const model = getAsaModel("archetype-select");
  const apiKey = getAsaApiKey("archetype-select");

  try {
    const response = await completeSimple(
      model,
      {
        systemPrompt:
          "You are a sharp product copywriter. Write concise, specific landing-page copy in the voice of the given creative direction. No clichés, no lorem, no emoji. Call write_page_copy exactly once.",
        messages: [
          {
            role: "user",
            timestamp: Date.now(),
            content: [
              {
                type: "text",
                text: `PROMPT: ${prompt}\n\nCREATIVE DIRECTION: ${archetype.name} — ${archetype.description}\nVoice: ${archetype.colorMood} / ${archetype.typographyStance}.\n\nWrite the page copy via write_page_copy.`,
              },
            ],
          },
        ],
        tools: [copyTool],
      },
      { maxTokens: 1024, ...(apiKey ? { apiKey } : {}) },
    );

    meter?.recordUsage("template-copy", model.id, response.usage);

    const call = response.content.find((c) => c.type === "toolCall" && c.name === copyTool.name);
    if (!call || call.type !== "toolCall") return {};
    const a = call.arguments as Static<typeof copySchema>;
    return {
      brandName: a.brandName.trim(),
      eyebrow: a.eyebrow.trim(),
      headline: a.headline.trim(),
      subhead: a.subhead.trim(),
      ctaPrimary: a.ctaPrimary.trim(),
      ctaSecondary: a.ctaSecondary.trim(),
      features: a.features.map((f) => ({ title: f.title.trim(), body: f.body.trim() })),
    };
  } catch (err) {
    console.warn(`[asa] template copy pass failed (using deterministic copy): ${String(err)}`);
    return {};
  }
}
