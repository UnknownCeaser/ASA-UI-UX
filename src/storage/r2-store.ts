/**
 * R2ObjectStore — the production ObjectStore, backed by Cloudflare R2 through its S3-compatible API
 * (`@aws-sdk/client-s3`). `url()` returns a short-lived presigned GET (or a public-CDN URL when
 * `publicBaseUrl` is set). One S3Client is reused across calls.
 */

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { R2Config } from "../config.js";
import { assertSafeKey } from "./types.js";
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "./types.js";

/** True when an S3 error means "object not found" (NoSuchKey / NotFound / 404). */
function isNotFound(err: unknown): boolean {
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e?.name === "NoSuchKey" || e?.name === "NotFound" || e?.$metadata?.httpStatusCode === 404;
}

export class R2ObjectStore implements ObjectStore {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl?: string;

  constructor(cfg: R2Config) {
    this.bucket = cfg.bucket;
    if (cfg.publicBaseUrl) this.publicBaseUrl = cfg.publicBaseUrl.replace(/\/+$/, "");
    this.client = new S3Client({
      endpoint: cfg.endpoint,
      region: cfg.region,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
      forcePathStyle: true, // R2 + a custom endpoint is happiest path-style
    });
  }

  async put(key: string, body: Buffer | string, opts?: PutOptions): Promise<void> {
    assertSafeKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: typeof body === "string" ? Buffer.from(body, "utf8") : body,
        ...(opts?.contentType ? { ContentType: opts.contentType } : {}),
        ...(opts?.cacheControl ? { CacheControl: opts.cacheControl } : {}),
      }),
    );
  }

  async get(key: string): Promise<Buffer | null> {
    assertSafeKey(key);
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      const bytes = await res.Body!.transformToByteArray();
      return Buffer.from(bytes);
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  async getText(key: string): Promise<string | null> {
    const buf = await this.get(key);
    return buf === null ? null : buf.toString("utf8");
  }

  async head(key: string): Promise<ObjectMeta | null> {
    assertSafeKey(key);
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return {
        size: res.ContentLength ?? 0,
        ...(res.ContentType ? { contentType: res.ContentType } : {}),
      };
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    assertSafeKey(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async list(prefix: string): Promise<string[]> {
    const out: string[] = [];
    let token: string | undefined;
    do {
      const res = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ...(token ? { ContinuationToken: token } : {}),
        }),
      );
      for (const o of res.Contents ?? []) if (o.Key) out.push(o.Key);
      token = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (token);
    return out.sort();
  }

  async url(key: string, opts?: UrlOptions): Promise<string> {
    assertSafeKey(key);
    if (this.publicBaseUrl) return `${this.publicBaseUrl}/${key}`;
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: opts?.ttlSeconds ?? 300,
    });
  }
}
