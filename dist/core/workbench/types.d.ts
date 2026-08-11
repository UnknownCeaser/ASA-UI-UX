/**
 * ASA V5 — Workbench domain types.
 *
 * A vibe is a cheap, throwaway DIRECTION. Clicking into one COMMITS an identity:
 * the archetype resolves into a concrete DesignSystem and a persistent workbench
 * opens, scoped to it. A WorkbenchSystem is that committed identity together with
 * its pages and bench-generated assets — the unit the session manager holds in
 * memory and rehydrates from the DB on a cache miss (so a click-in survives a
 * server restart).
 */
import type { DesignSystem } from "../design-system/types.js";
/** Poster-now / render-later lifecycle of a bench asset. */
export type AssetStatus = "poster" | "rendering" | "ready" | "error";
/** Which bench engine produced an asset (mirrors AssetSource.tool). */
export type AssetTool = "sanji" | "picasso" | "scopper" | "ascii";
export interface WorkbenchPage {
    id: string;
    systemId: string;
    /** Ordering within the system; page 0 is the seed page (the vibe HTML). */
    idx: number;
    title: string | null;
    html: string;
    /** OpenPencil node id (Phase 4) — null until the page is opened on the canvas. */
    docRef: string | null;
    /** Active immutable V7 revision. Null preserves legacy HTML-only pages. */
    activeV7RunId: string | null;
    createdAt: Date;
}
/** Immutable, server-authoritative page history used by MCP and internal adapters. */
export interface WorkbenchPageRevision {
    runId: string;
    systemId: string;
    pageId: string;
    parentRunId: string | null;
    document: import("../v7/contracts.js").PageDocument;
    renderedHtml: string;
    documentDigest: string;
    renderedDigest: string;
    provenance: Record<string, unknown>;
    clientIdentity: {
        name: string;
        version?: string;
    };
    createdAt: Date;
}
export interface AssetRecord {
    id: string;
    systemId: string;
    /** 'logo' | 'hero' | 'illustration:0' … one row per slot. */
    slot: string;
    tool: AssetTool;
    status: AssetStatus;
    /** The editable bench IR (regenerable/re-themeable) — null while rendering. */
    source: string | null;
    /** Served sidecar URL of the baked output (e.g. /vibes/<systemId>/logo.svg). */
    renderedPath: string | null;
    /** Token dot-paths the asset consumed — drives "what to re-project on a token edit". */
    tokensConsumed: string[] | null;
    error: string | null;
    updatedAt: Date;
}
/** A committed identity + its pages + assets — what a workbench session holds. */
export interface WorkbenchSystem {
    id: string;
    /** The vibe (designs row) this was committed from; null once that row is gone. */
    vibeId: string | null;
    prompt: string;
    archetypeId: string;
    /** The single source of truth — its tokens drive both page CSS and every asset. */
    ds: DesignSystem;
    pages: WorkbenchPage[];
    assets: AssetRecord[];
    createdAt: Date;
}
//# sourceMappingURL=types.d.ts.map