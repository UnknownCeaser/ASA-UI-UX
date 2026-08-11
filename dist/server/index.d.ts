/**
 * ASA Backend Server — Express + SSE
 *
 * Exposes:
 *   POST /generate          → triggers generation batch, returns jobId
 *   GET  /stream/:jobId     → SSE stream for real-time design events
 *   GET  /designs           → list all saved designs
 *   GET  /designs/:id       → get single design record
 *   GET  /design-file/:id   → serve HTML file content for a design
 *   POST /boards            → create a board
 *   GET  /boards            → list boards
 *   POST /style-drop/:id    → absorb a design's style into a preset (creates preset)
 *   GET  /style-presets     → list style presets
 *   POST /fork/:id          → re-generate a design with a new prompt
 *   POST /style-drop/:id    → absorb a design's style into a preset
 *   GET  /health            → health check (includes Penpot status)
 */
declare const app: import("express-serve-static-core").Express;
export { app };
//# sourceMappingURL=index.d.ts.map