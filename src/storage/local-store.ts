/**
 * LocalObjectStore — a filesystem-backed ObjectStore for local dev (and the docker-compose stack). Keys
 * become files under a root dir; `url()` returns a dev route path the API serves. Prod uses R2 instead
 * (see r2-store.ts). Kept behaviourally identical to R2 so tests run against both.
 */

import { mkdir, readFile, writeFile, rm, stat, readdir } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { assertSafeKey, contentTypeForKey } from "./types.js";
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "./types.js";

/** The API route prefix under which local-store objects are served in dev (wired in Phase 1). */
export const LOCAL_STORE_ROUTE = "/__store";

export class LocalObjectStore implements ObjectStore {
  constructor(private readonly root: string) {}

  /** Resolve a key to an absolute path, GUARANTEEING it stays within the root (traversal-safe). */
  private pathFor(key: string): string {
    assertSafeKey(key);
    const abs = resolve(this.root, key);
    if (abs !== this.root && !abs.startsWith(this.root + sep)) {
      throw new Error(`resolved path escapes store root: ${JSON.stringify(key)}`);
    }
    return abs;
  }

  async put(key: string, body: Buffer | string, _opts?: PutOptions): Promise<void> {
    const path = this.pathFor(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.pathFor(key));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  async getText(key: string): Promise<string | null> {
    const buf = await this.get(key);
    return buf === null ? null : buf.toString("utf8");
  }

  async head(key: string): Promise<ObjectMeta | null> {
    try {
      const s = await stat(this.pathFor(key));
      const contentType = contentTypeForKey(key);
      return { size: s.size, ...(contentType ? { contentType } : {}) };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true }); // force → no error when absent
  }

  async list(prefix: string): Promise<string[]> {
    // Walk under the prefix dir; return keys (root-relative, forward-slashed) at or below it.
    const base = prefix === "" ? this.root : this.pathFor(prefix);
    const out: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return; // prefix matches nothing
        throw err;
      }
      for (const e of entries) {
        const abs = join(dir, e.name);
        if (e.isDirectory()) await walk(abs);
        else out.push(abs.slice(this.root.length + 1).split(sep).join("/"));
      }
    };
    // A prefix can name a file directly, or a directory to walk.
    const s = await stat(base).catch(() => null);
    if (s?.isFile()) return [prefix];
    await walk(base);
    return out.sort();
  }

  async url(key: string, _opts?: UrlOptions): Promise<string> {
    assertSafeKey(key);
    return `${LOCAL_STORE_ROUTE}/${key}`;
  }
}
