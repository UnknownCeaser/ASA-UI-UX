/**
 * R2ObjectStore — the production ObjectStore, backed by Cloudflare R2 through its S3-compatible API
 * (`@aws-sdk/client-s3`). `url()` returns a short-lived presigned GET (or a public-CDN URL when
 * `publicBaseUrl` is set). One S3Client is reused across calls.
 */
import type { R2Config } from "../config.js";
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "./types.js";
export declare class R2ObjectStore implements ObjectStore {
    private readonly client;
    private readonly bucket;
    private readonly publicBaseUrl?;
    constructor(cfg: R2Config);
    put(key: string, body: Buffer | string, opts?: PutOptions): Promise<void>;
    get(key: string): Promise<Buffer | null>;
    getText(key: string): Promise<string | null>;
    head(key: string): Promise<ObjectMeta | null>;
    delete(key: string): Promise<void>;
    list(prefix: string): Promise<string[]>;
    url(key: string, opts?: UrlOptions): Promise<string>;
}
//# sourceMappingURL=r2-store.d.ts.map