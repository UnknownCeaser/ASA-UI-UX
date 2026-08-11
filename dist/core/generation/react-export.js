/**
 * React/Next.js Export — Phase 4
 *
 * Converts a generated HTML/Tailwind file into a React component or Next.js page
 * via a secondary LLM call using the appropriate stack guidelines CSV.
 *
 * This is a separate "export" step, not a generation step — it runs on demand
 * after the user explicitly requests a React export from the webview.
 */
import { completeSimple, getModel, } from "@earendil-works/pi-ai/compat";
import { loadStackGuidelines } from "../csv-parser.js";
export async function exportToReact(htmlContent, framework = "react") {
    const [reactGuidelines, nextjsGuidelines, shadcnGuidelines] = await Promise.all([
        loadStackGuidelines("react"),
        framework === "nextjs" ? loadStackGuidelines("nextjs") : Promise.resolve(""),
        loadStackGuidelines("shadcn"),
    ]);
    const stackSection = framework === "nextjs"
        ? `## Next.js App Router Guidelines\n${nextjsGuidelines}\n\n## shadcn/ui Guidelines\n${shadcnGuidelines}`
        : `## React Guidelines\n${reactGuidelines}\n\n## shadcn/ui Guidelines\n${shadcnGuidelines}`;
    const systemPrompt = `You are an expert React developer. Convert the provided HTML/Tailwind design into a production-ready ${framework === "nextjs" ? "Next.js App Router page component" : "React functional component"}.

${stackSection}

## Conversion Rules
1. Output ONLY the ${framework === "nextjs" ? "TypeScript page component" : "TypeScript React component"} — no explanation.
2. Replace Tailwind CDN with className strings (Tailwind is assumed installed).
3. Replace inline <style> with Tailwind classes where possible.
4. Import and use shadcn/ui components where they fit (Button, Card, Input, etc.).
5. Keep all design tokens and visual fidelity from the original.
6. ${framework === "nextjs" ? "Add 'use client' directive only if interactivity requires it." : "Export as default."}
7. Use TypeScript with explicit prop types.
8. Make image/icon placeholders clear (use placeholder URLs or Phosphor icons).`;
    const userPrompt = `Convert this HTML design to a ${framework === "nextjs" ? "Next.js page" : "React component"}:

\`\`\`html
${htmlContent.slice(0, 12000)}
\`\`\``;
    const model = getModel("anthropic", "claude-sonnet-4-6");
    const response = await completeSimple(model, {
        systemPrompt,
        messages: [
            {
                role: "user",
                timestamp: Date.now(),
                content: [{ type: "text", text: userPrompt }],
            },
        ],
    });
    return response.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("")
        .trim();
}
//# sourceMappingURL=react-export.js.map