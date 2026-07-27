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

import { readFile } from "node:fs/promises";
import { getObjectStore } from "../../storage/index.js";
import { designHtml as designHtmlKey } from "../../storage/keys.js";
import { currentTenant } from "../../tenancy/context.js";
import { getDesignObjectKey, setDesignObjectKey } from "../../db/client.js";

const HTML_CONTENT_TYPE = "text/html; charset=utf-8";

/** The deterministic object key for a design's HTML (ambient tenant unless one is passed). */
export function htmlKeyFor(id: string, tenantId: string = currentTenant()): string {
  return designHtmlKey(tenantId, id);
}

/**
 * Write a design's HTML to object storage and return its key. Used by the CREATE paths, which then
 * pass the key to `saveDesign({ objectKey })` (the row doesn't exist yet, so no DB update here).
 */
export async function putDesignHtml(id: string, html: string, tenantId: string = currentTenant()): Promise<string> {
  const key = htmlKeyFor(id, tenantId);
  await getObjectStore().put(key, html, { contentType: HTML_CONTENT_TYPE });
  return key;
}

/**
 * Overwrite an EXISTING design's HTML in object storage and record the `object_key` pointer (refine /
 * style-drop / sync paths). Object storage is the source of truth; callers that keep a local disk
 * mirror (for path-based tools) write it separately.
 */
export async function overwriteDesignHtml(id: string, html: string, tenantId: string = currentTenant()): Promise<void> {
  const key = await putDesignHtml(id, html, tenantId);
  await setDesignObjectKey(id, key);
}

/**
 * Load a design's HTML: object storage (by the row's stored key, else the deterministic key) → the
 * on-disk `filepath` fallback. Returns null only when both sources are empty.
 */
export async function loadDesignHtml(id: string, filepathFallback?: string): Promise<string | null> {
  const store = getObjectStore();
  const key = (await getDesignObjectKey(id)) ?? htmlKeyFor(id);
  const fromStore = await store.getText(key).catch(() => null);
  if (fromStore !== null) return fromStore;

  if (filepathFallback) return readFile(filepathFallback, "utf8").catch(() => null);
  return null;
}
