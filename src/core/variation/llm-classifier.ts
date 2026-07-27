/**
 * LLM Classifier — uses the configured archetype-select model to understand the
 * user prompt and generate domain-specific search queries for each CSV in the
 * inspiration engine.
 *
 * Uses pi-ai's tool-call surface so the provider returns a schema-validated
 * argument object instead of free-form text we'd have to JSON.parse. Falls back
 * to the keyword classifier if the call fails or no tool call is emitted.
 */

import { completeSimple, registerBuiltInApiProviders, type Tool } from "@earendil-works/pi-ai/compat";
import { type Static, Type } from "@sinclair/typebox";
import { getAsaApiKey, getAsaModel } from "../generation/model-config.js";

registerBuiltInApiProviders();

// ─── Schema (single source of truth for both runtime + TS type) ──────────────

const classificationSchema = Type.Object({
  productType: Type.Union(
    [
      Type.Literal("SaaS Web App"),
      Type.Literal("Mobile App (Travel)"),
      Type.Literal("Mobile App (E-commerce)"),
      Type.Literal("Mobile App (Health/Fitness)"),
      Type.Literal("Mobile App (Finance)"),
      Type.Literal("Mobile App (Social)"),
      Type.Literal("Dashboard/Analytics"),
      Type.Literal("Landing Page"),
      Type.Literal("Portfolio"),
      Type.Literal("Blog/Content"),
      Type.Literal("E-commerce Store"),
      Type.Literal("Developer Tool"),
      Type.Literal("AI Tool Interface"),
      Type.Literal("Gaming"),
      Type.Literal("Other"),
    ],
    { description: "Matched product type label." },
  ),
  platform: Type.Union(
    [Type.Literal("mobile"), Type.Literal("web"), Type.Literal("desktop"), Type.Literal("cross-platform")],
    { description: "Primary platform — drives UX query generation." },
  ),
  styleConstraints: Type.Array(Type.String(), {
    description: "Style keywords explicit or implicit in the prompt (e.g. 'dark theme', 'glassmorphism', or 'luxury' → 'premium dark minimal').",
  }),
  searchQueries: Type.Object(
    {
      style: Type.String({
        description: "2-5 UI style keywords matching the prompt's aesthetic (e.g. 'glassmorphism dark minimal'). Include theme keywords if mentioned.",
      }),
      color: Type.String({
        description: "2-5 color/mood keywords (e.g. 'travel sky blue adventure warm').",
      }),
      typography: Type.String({
        description: "2-5 font mood keywords (e.g. 'modern clean premium sans-serif').",
      }),
      landing: Type.String({
        description: "2-5 layout geometry + section keywords — think spatially. Consider: bento grid, masonry, horizontal scroll, split screen, full-bleed hero, immersive, storytelling, portfolio grid, comparison table, minimal single column, scroll-triggered. Match the visual character (luxury travel → immersive full-bleed horizontal scroll; SaaS → bento grid showcase feature-rich).",
      }),
      ux: Type.String({
        description: "2-5 UX pattern keywords relevant to the PLATFORM and product type — use UX terminology (navigation, onboarding, forms, touch targets, gestures, accessibility), NOT product-domain words.",
      }),
      icons: Type.String({
        description: "2-5 icon usage keywords (e.g. 'travel navigation map booking').",
      }),
      googleFonts: Type.String({
        description: "1-2 Google Font names or font styles that match the design aesthetic (e.g. 'Inter Poppins').",
      }),
    },
    { description: "Tailored BM25 queries per search domain." },
  ),
});

export type LLMClassification = Static<typeof classificationSchema>;

const classifyTool: Tool<typeof classificationSchema> = {
  name: "classify_design_prompt",
  description:
    "Classify a UI/UX design prompt into a product type, platform, style constraints, and per-domain BM25 search queries. Call this exactly once with the structured classification.",
  parameters: classificationSchema,
};

// ─── Main classifier ──────────────────────────────────────────────────────────

export async function classifyWithLLM(prompt: string): Promise<LLMClassification | null> {
  try {
    const model = getAsaModel("archetype-select");
    const apiKey = getAsaApiKey("archetype-select");

    const response = await completeSimple(
      model,
      {
        systemPrompt:
          "You classify UI/UX design prompts. Call the classify_design_prompt tool exactly once with the structured classification. Do not respond with prose.",
        messages: [
          {
            role: "user",
            timestamp: Date.now(),
            content: [{ type: "text", text: `Design prompt: "${prompt}"` }],
          },
        ],
        tools: [classifyTool],
      },
      apiKey ? { apiKey } : undefined,
    );

    const toolCall = response.content.find((c) => c.type === "toolCall" && c.name === classifyTool.name);
    if (!toolCall || toolCall.type !== "toolCall") {
      console.warn("[asa] LLM classifier returned no tool call — falling back to keyword classifier");
      return null;
    }

    return toolCall.arguments as LLMClassification;
  } catch (err) {
    console.warn(`[asa] LLM classifier failed, falling back to keyword classifier: ${String(err)}`);
    return null;
  }
}
