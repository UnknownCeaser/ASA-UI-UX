/**
 * ASA V5 — layout fingerprinting (the measurement half of the template strategy).
 *
 * The composition agent invents a fresh layout every run. To know WHICH layouts to hand-author as
 * templates (and, later, which to auto-harvest), we need to see which structures recur. This computes a
 * coarse STRUCTURAL signature of an agent-produced page — robust to content + palette (those change every
 * run), sensitive to layout (section count, grid/flex usage, column text, rotation/layering, media kind).
 *
 * Two structurally-similar pages → the same `fingerprint`; grepping the emitted `[asa-layout]` log lines
 * across many jobs and counting fingerprints reveals the recurring layouts worth templatizing. This is
 * also the novelty detector a future harvest pipeline would reuse ("a layout we don't have").
 *
 * Heuristic + dependency-free (regex over the HTML string) — it is a signal, not a parser.
 */
export interface LayoutSignature {
    /** Short stable hash of the bucketed structure — the grouping key. */
    fingerprint: string;
    sections: number;
    articles: number;
    headings: number;
    images: number;
    svgs: number;
    /** `grid-template-columns` occurrences — a proxy for distinct grids. */
    grids: number;
    /** `display:flex` occurrences. */
    flexes: number;
    /** Multi-column running text (broadsheet). */
    columnText: boolean;
    /** CSS rotation present (collage / fractured / diagonal). */
    rotated: boolean;
    /** Absolutely-positioned layers (overlay / collage). */
    absolutes: number;
    /** A <canvas> is present (three.js / generative hero). */
    canvas: boolean;
}
/** Compute the structural signature of a page. Pure. */
export declare function layoutFingerprint(html: string): LayoutSignature;
/**
 * Emit one `[asa-layout]` line per agent-composed page. Grep + count `fp=` across runs → the recurring
 * layouts to templatize. Kept as a log (like the cost meter) rather than an SSE event — it's operator
 * telemetry, not user-facing.
 */
export declare function logLayoutFingerprint(html: string, archetypeId: string): LayoutSignature;
//# sourceMappingURL=layout-fingerprint.d.ts.map