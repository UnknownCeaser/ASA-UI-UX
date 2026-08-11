/**
 * React/Next.js Export — Phase 4
 *
 * Converts a generated HTML/Tailwind file into a React component or Next.js page
 * via a secondary LLM call using the appropriate stack guidelines CSV.
 *
 * This is a separate "export" step, not a generation step — it runs on demand
 * after the user explicitly requests a React export from the webview.
 */
export declare function exportToReact(htmlContent: string, framework?: "react" | "nextjs"): Promise<string>;
//# sourceMappingURL=react-export.d.ts.map