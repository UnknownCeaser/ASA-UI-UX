/**
 * WorkbenchStore — the persistence seam for the workbench.
 *
 * The session manager (session.ts) is a cache OVER this interface; it never
 * touches SQL. That keeps the "survives restart" rehydration logic unit-testable
 * against an in-memory fake (session.test.ts) while production runs the pg impl
 * below. A future store could front a different DB or a remote service with no
 * change to the manager.
 */
import type { DesignSystem } from "../design-system/types.js";
import type { AssetRecord, AssetStatus, AssetTool, WorkbenchPage, WorkbenchSystem } from "./types.js";
export interface NewSystem {
    /** Optional explicit id (else the DB mints one). */
    id?: string;
    vibeId: string | null;
    prompt: string;
    archetypeId: string;
    ds: DesignSystem;
}
export interface NewPage {
    idx: number;
    title?: string | null;
    html: string;
    docRef?: string | null;
}
export interface AssetUpsert {
    slot: string;
    tool: AssetTool;
    status: AssetStatus;
    source?: string | null;
    renderedPath?: string | null;
    tokensConsumed?: string[] | null;
    error?: string | null;
}
/** Lightweight committed-system summary (for pickers — e.g. the Style-Dropper source list). */
export interface SystemSummary {
    id: string;
    prompt: string;
    archetypeId: string;
    createdAt: Date;
}
export interface WorkbenchStore {
    /** Persist a freshly committed identity (no pages/assets yet). */
    createSystem(s: NewSystem): Promise<WorkbenchSystem>;
    /** Rehydrate a full system (ds + pages + assets) or null if unknown. */
    loadSystem(id: string): Promise<WorkbenchSystem | null>;
    /** Most-recent committed systems (summaries only) — for source pickers. */
    listSystems(limit?: number): Promise<SystemSummary[]>;
    /** Overwrite the stored DesignSystem (e.g. after an asset source lands in ds.assets). */
    saveDs(systemId: string, ds: DesignSystem): Promise<void>;
    /** Append a page. */
    addPage(systemId: string, page: NewPage): Promise<WorkbenchPage>;
    /** Overwrite a page's HTML (re-theme propagation). */
    updatePageHtml(systemId: string, pageId: string, html: string): Promise<void>;
    /** Record the OpenPencil node id a page was opened as on the canvas. */
    setPageDocRef(systemId: string, pageId: string, docRef: string): Promise<void>;
    /** Insert-or-update the asset for (system, slot); returns the persisted row. */
    upsertAsset(systemId: string, asset: AssetUpsert): Promise<AssetRecord>;
}
/**
 * Capability read of a page's raw HTML by its (systemId, pageId) UUID pair — NOT tenant-scoped, mirroring
 * the design-HTML capability reads. Used only by the untrusted-HTML serving route (GET …/pages/:id/file),
 * which is public + iframe-loaded + served from the designs origin, so it has no tenant context. The
 * unguessable id pair is the capability; the bytes are sandboxed on the designs origin regardless.
 */
export declare function loadWorkbenchPageHtml(systemId: string, pageId: string): Promise<string | null>;
export declare function createDbWorkbenchStore(): WorkbenchStore;
//# sourceMappingURL=store.d.ts.map