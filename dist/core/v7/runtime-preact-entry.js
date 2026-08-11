import { hydrateV7PageFromDocument } from "./runtime-preact.js";
const result = hydrateV7PageFromDocument();
if (!result.ok) {
    console.error("[asa:v7] hydration failed", result.diagnostics);
}
//# sourceMappingURL=runtime-preact-entry.js.map