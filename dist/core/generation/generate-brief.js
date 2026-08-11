/**
 * Design Brief Generator — v3 concept layer, Step 5 in the data flow.
 *
 * Generates one DesignBrief per variant using extended thinking (10k token budget).
 * The brief is where creative decisions happen — concept, hierarchy, the one
 * unforgettable visual choice. The HTML agent's job is faithful execution.
 *
 * Brief schema combines:
 *   - ScreenCoder planning agent structure (Region: section inventory, spatial flow)
 *   - SpecifyUI SPEC layers (Style: palette/typography, Layout: hierarchy/reading order)
 *   - ASA Concept layer (point of view, unforgettable decision — not in either paper)
 *
 * Runs in parallel across all variants via Promise.allSettled in pipeline.ts.
 * Uses claude-sonnet-4-6 — extended thinking requires Sonnet+.
 */
import { completeSimple } from "@mariozechner/pi-ai";
import { getAsaModel } from "./model-config.js";
const SYSTEM_PROMPT = `You are a senior design director writing a creative brief for a UI design. You are NOT generating code. You are making design decisions that a developer will execute.

Your brief must answer five questions with specificity and creative conviction:

1. CONCEPT NAME — One memorable phrase that names this design's identity. Not the style name from a library. Something like "Terminal Luxe", "The Warm Grid", "Editorial Glass", "Quiet Authority", "Data Cathedral".

2. REGION — The layout structure: what sections exist, in what order, and how they flow spatially. Name the sections. Describe how the eye moves from one to the next. Specify what component inventory is in each section (nav, hero type, feature presentation, social proof, CTA, footer).

3. STYLE — The visual identity decisions: which specific colors from the palette are used where, which fonts at which weights, which effects (glass, shadow, gradient, texture, none). Be specific — not "use the accent color" but "acid yellow accent only on the primary CTA, nowhere else".

4. LAYOUT — The hierarchy argument: what does the eye find first, second, third? What layout decision makes this design read differently from a template? What spatial relationship is unusual?

5. CONCEPT — The point of view: what is the single visual decision a senior designer would notice and remember? What obvious layout pattern is deliberately broken and why? What is the brand personality translated into one specific unusual choice?

Output valid JSON only — no markdown, no explanation:
{
  "conceptName": "string",
  "region": "string",
  "style": "string",
  "layout": "string",
  "concept": "string"
}`;
export async function generateBrief(vector, manifesto, variantIndex, productCtx, inspirationCtx) {
    const model = getAsaModel("brief");
    // Sibling lines — everything except this variant's own line
    const siblingLines = manifesto.variants
        .filter((_, i) => i !== variantIndex)
        .join("\n");
    const userPrompt = `Write a design brief for Variant ${variantIndex + 1}.

PRODUCT: ${productCtx.productRow["Product Type"] ?? "Web App"}

THIS VARIANT'S IDENTITY:
${manifesto.variants[variantIndex] ?? `Variant ${variantIndex + 1} — Distinct direction`}

THE OTHER VARIANTS (yours must feel categorically different from all of these):
${siblingLines}

DESIGN SYSTEM ASSIGNED TO THIS VARIANT:
Style: ${vector.style["Style Category"] ?? ""} — ${vector.style["Type"] ?? ""}
Direction: ${vector.style["AI Prompt Keywords"] ?? ""}
Colors: Primary ${vector.color["Primary"] ?? ""} / Background ${vector.color["Background"] ?? ""} / Accent ${vector.color["Accent"] ?? ""}
Typography: ${vector.typography["Heading Font"] ?? ""} + ${vector.typography["Body Font"] ?? ""} (${vector.typography["Mood/Style Keywords"] ?? ""})
Layout pattern: ${vector.layout["Pattern Name"] ?? ""} — sections: ${vector.layout["Section Order"] ?? ""}
Aesthetic direction: ${vector.aestheticDirection}
Motion intensity: ${vector.dials.motionIntensity}/10, Visual density: ${vector.dials.visualDensity}/10, Design variance: ${vector.dials.designVariance}/10

Write the brief. Output JSON only.`;
    const response = await completeSimple(model, {
        systemPrompt: SYSTEM_PROMPT,
        messages: [
            {
                role: "user",
                timestamp: Date.now(),
                content: [{ type: "text", text: userPrompt }],
            },
        ],
        // Extended thinking — reasoning budget for the Concept field
        thinking: { type: "enabled", budget_tokens: 10000 },
    });
    const raw = response.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("")
        .trim();
    // Strip markdown fences if model wraps despite instructions
    const cleaned = raw.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
    try {
        const parsed = JSON.parse(cleaned);
        return {
            conceptName: parsed.conceptName ?? `Variant ${variantIndex + 1}`,
            region: parsed.region ?? "",
            style: parsed.style ?? "",
            layout: parsed.layout ?? "",
            concept: parsed.concept ?? "",
        };
    }
    catch {
        // Malformed JSON — return a minimal brief so HTML generation still runs
        console.warn(`[asa] brief ${variantIndex}: JSON parse failed — using identity line as concept`);
        return {
            conceptName: `Variant ${variantIndex + 1}`,
            region: vector.layout["Section Order"] ?? "",
            style: `${vector.style["Style Category"]} / ${vector.color["Primary"]}`,
            layout: vector.layout["Pattern Name"] ?? "",
            concept: manifesto.variants[variantIndex] ?? "",
        };
    }
}
//# sourceMappingURL=generate-brief.js.map