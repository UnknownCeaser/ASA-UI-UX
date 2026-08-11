/**
 * Object-storage entry point. `getObjectStore()` resolves the configured backend (local-fs in dev, R2
 * in prod) once and caches it. Also re-exports the key-builder so callers name objects consistently.
 */
import type { ObjectStore } from "./types.js";
export type { ObjectStore, ObjectMeta, PutOptions, UrlOptions } from "./types.js";
export { LocalObjectStore, LOCAL_STORE_ROUTE } from "./local-store.js";
export { R2ObjectStore } from "./r2-store.js";
export * as keys from "./keys.js";
/** The process-wide ObjectStore for the configured backend. */
export declare function getObjectStore(): ObjectStore;
/** Test seam: drop the cached instance so the next `getObjectStore()` re-reads config. */
export declare function resetObjectStore(): void;
//# sourceMappingURL=index.d.ts.map