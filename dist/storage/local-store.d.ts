/**
 * LocalObjectStore — a filesystem-backed ObjectStore for local dev (and the docker-compose stack). Keys
 * become files under a root dir; `url()` returns a dev route path the API serves. Prod uses R2 instead
 * (see r2-store.ts). Kept behaviourally identical to R2 so tests run against both.
 */
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "./types.js";
/** The API route prefix under which local-store objects are served in dev (wired in Phase 1). */
export declare const LOCAL_STORE_ROUTE = "/__store";
export declare class LocalObjectStore implements ObjectStore {
    private readonly root;
    constructor(root: string);
    /** Resolve a key to an absolute path, GUARANTEEING it stays within the root (traversal-safe). */
    private pathFor;
    put(key: string, body: Buffer | string, _opts?: PutOptions): Promise<void>;
    get(key: string): Promise<Buffer | null>;
    getText(key: string): Promise<string | null>;
    head(key: string): Promise<ObjectMeta | null>;
    delete(key: string): Promise<void>;
    list(prefix: string): Promise<string[]>;
    url(key: string, _opts?: UrlOptions): Promise<string>;
}
//# sourceMappingURL=local-store.d.ts.map