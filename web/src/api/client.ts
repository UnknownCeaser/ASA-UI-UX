/**
 * Tiny fetch wrapper.
 *
 * Dev: vite.config.ts proxies backend paths to localhost:3721 so callers
 * use root-relative URLs ("/designs", "/health"). Prod: we still use
 * root-relative URLs assuming a reverse proxy or co-hosting; override
 * with VITE_ASA_SERVER_URL if you need an absolute base.
 */

import { getAccessToken } from "@/auth/token";

const ABSOLUTE = import.meta.env.VITE_ASA_SERVER_URL || "";

export function asaUrl(path: string): string {
  return ABSOLUTE ? `${ABSOLUTE.replace(/\/$/, "")}${path}` : path;
}

/**
 * URL for UNTRUSTED design/vibe/page HTML loaded into an iframe (Phase 4d origin isolation). When
 * VITE_DESIGNS_ORIGIN is set (prod), these are served from a dedicated sandbox origin (designs.<host>)
 * so their JS can't reach the app origin's session; unset (dev) it falls back to the same origin as the
 * rest of the API. Only iframe-loaded untrusted HTML uses this — data/JSON calls stay on asaUrl().
 */
const DESIGNS_ORIGIN = (import.meta.env.VITE_DESIGNS_ORIGIN || "").replace(/\/$/, "");

export function designUrl(path: string): string {
  return DESIGNS_ORIGIN ? `${DESIGNS_ORIGIN}${path}` : asaUrl(path);
}

export class ApiError extends Error {
  status: number;
  body?: unknown;
  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export async function asaFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(asaUrl(path), { ...init, headers });
}

export async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await asaFetch(path, init);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(`${path} → HTTP ${res.status}`, res.status, body);
  }
  return res.json() as Promise<T>;
}

export async function postJson<T>(path: string, body?: unknown): Promise<T> {
  return getJson<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function patchJson<T>(path: string, body?: unknown): Promise<T> {
  return getJson<T>(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function del(path: string): Promise<void> {
  const res = await asaFetch(path, { method: "DELETE" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(`${path} → HTTP ${res.status}`, res.status, body);
  }
}
