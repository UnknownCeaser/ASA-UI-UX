/**
 * BenchClient — the seam between ASA and the Davinci's Bench asset generators (Sanji, later Picasso /
 * Scopper / ascii). ASA projects the design system into a per-tool brief (design-system/projections/*)
 * and hands it to a BenchClient; the client returns the bespoke asset as both a rendered output (SVG)
 * and an editable SOURCE (the bench IR) that can be re-themed / regenerated later.
 *
 * The V5 implementation spawns the bench CLI in-process (inprocess.ts). A future BenchHttpClient
 * (M-Ingress POST /v1/nodes/:id/call) drops in behind THIS interface with no caller changes — the
 * transport decision lives here, not in the pipeline.
 */
export {};
//# sourceMappingURL=client.js.map