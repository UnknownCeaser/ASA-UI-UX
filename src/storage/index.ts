/**
 * Object-storage entry point. `getObjectStore()` resolves the configured backend (local-fs in dev, R2
 * in prod) once and caches it. Also re-exports the key-builder so callers name objects consistently.
 */

import { storageConfig } from "../config.js";
import { LocalObjectStore } from "./local-store.js";
import { R2ObjectStore } from "./r2-store.js";
import type { ObjectStore } from "./types.js";

export type { ObjectStore, ObjectMeta, PutOptions, UrlOptions } from "./types.js";
export { LocalObjectStore, LOCAL_STORE_ROUTE } from "./local-store.js";
export { R2ObjectStore } from "./r2-store.js";
export * as keys from "./keys.js";

let cached: ObjectStore | undefined;

/** The process-wide ObjectStore for the configured backend. */
export function getObjectStore(): ObjectStore {
  if (cached) return cached;
  const cfg = storageConfig();
  cached = cfg.backend === "r2" ? new R2ObjectStore(cfg.r2!) : new LocalObjectStore(cfg.localRoot);
  return cached;
}

/** Test seam: drop the cached instance so the next `getObjectStore()` re-reads config. */
export function resetObjectStore(): void {
  cached = undefined;
}
