/**
 * Design-HTML blob persistence (scale-out seam).
 *
 * The design's HTML bytes are the primary generated artifact. Their durable home is object storage (R2
 * in prod, local-fs in dev) keyed by `tenants/{t}/designs/{id}.html`; Postgres keeps only the
 * `object_key` pointer. The former `html` TEXT column (a transition mirror) has been dropped, so reads
 * are object-store (by the row's key) → the on-disk `filepath` fallback only.
 *
 * All HTML read/write in the app funnels through here (and the DB accessors it wraps), which is why the
 * scattered `readFile(filepath)` seams collapse to one policy.
 */
/** The deterministic object key for a design's HTML (ambient tenant unless one is passed). */
export declare function htmlKeyFor(id: string, tenantId?: string): string;
/**
 * Write a design's HTML to object storage and return its key. Used by the CREATE paths, which then
 * pass the key to `saveDesign({ objectKey })` (the row doesn't exist yet, so no DB update here).
 */
export declare function putDesignHtml(id: string, html: string, tenantId?: string): Promise<string>;
/**
 * Overwrite an EXISTING design's HTML in object storage and record the `object_key` pointer (refine /
 * style-drop / sync paths). Object storage is the source of truth; callers that keep a local disk
 * mirror (for path-based tools) write it separately.
 */
export declare function overwriteDesignHtml(id: string, html: string, tenantId?: string): Promise<void>;
/**
 * Load a design's HTML: object storage (by the row's stored key, else the deterministic key) → the
 * on-disk `filepath` fallback. Returns null only when both sources are empty.
 */
export declare function loadDesignHtml(id: string, filepathFallback?: string): Promise<string | null>;
//# sourceMappingURL=design-blob.d.ts.map