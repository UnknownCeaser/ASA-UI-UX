/**
 * Diversity Manifesto Generator — v3 concept layer, Step 4 in the data flow.
 *
 * Runs a single LLM call that sees ALL variation vectors before any HTML agent
 * starts. Writes one identity line per variant so each agent knows what it's
 * being different from — the equivalent of a creative director briefing a team.
 *
 * Uses claude-haiku-4-5: manifesto generation is fast creative synthesis, not
 * deep design reasoning. Extended thinking is reserved for generate-brief.ts.
 */
import { completeSimple } from "@mariozechner/pi-ai";
import { getAsaModel } from "./model-config.js";
const SYSTEM_PROMPT = `You are a creative director reviewing a set of design briefs simultaneously.

Your job: write one line per variant that defines its design identity and what it is deliberately different from. The directions must be genuinely contrasting — not variations on the same idea.

Each line follows this format:
Variant N — [The Archetype Name]: [2-3 adjectives], [visual approach], [emotional register]

Examples of strong contrast:
Variant 1 — The Maximalist: loud, editorial, image-first, high emotion
Variant 2 — The Quiet Authority: typographic, restrained, zero decoration
Variant 3 — The Friendly SaaS: warm, approachable, card-heavy, social proof
Variant 4 — The Dark Horse: data-dense, technical, terminal aesthetic

Rules:
- Each variant must feel categorically different from every other
- No two variants can share the same primary visual strategy
- Output ONLY the variant lines — no headers, no explanation, no markdown`;
export async function generateManifesto(vectors, productCtx) {
    const model = getAsaModel("manifesto");
    const vectorSummaries = vectors
        .map((v, i) => `Variant ${i + 1}: ${v.style["Style Category"] ?? ""} / ${v.aestheticDirection} / ` +
        `motionIntensity=${v.dials.motionIntensity} designVariance=${v.dials.designVariance} visualDensity=${v.dials.visualDensity}`)
        .join("\n");
    const userPrompt = `Product: ${productCtx.productRow["Product Type"] ?? "Web App"}

Variant axes:
${vectorSummaries}

Write ${vectors.length} contrasting design identities — one per variant.`;
    const response = await completeSimple(model, {
        systemPrompt: SYSTEM_PROMPT,
        messages: [
            {
                role: "user",
                timestamp: Date.now(),
                content: [{ type: "text", text: userPrompt }],
            },
        ],
    });
    const raw = response.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("")
        .trim();
    // Parse into per-variant lines — one line per "Variant N —" pattern
    const lines = raw.split("\n").filter((l) => l.trim().length > 0);
    const variants = lines.length >= vectors.length
        ? lines.slice(0, vectors.length)
        : [...lines, ...Array(vectors.length - lines.length).fill("").map((_, i) => `Variant ${lines.length + i + 1} — Distinct direction`)];
    return { variants, raw };
}
//# sourceMappingURL=generate-manifesto.js.map