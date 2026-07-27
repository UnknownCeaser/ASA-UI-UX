/**
 * Auth entry point — resolves the configured verifier and the Express middleware that attaches an
 * AuthContext to each request. Cached per process.
 */

import type { RequestHandler } from "express";
import { authConfig } from "../config.js";
import { DEFAULT_TENANT } from "../storage/keys.js";
import { runInTenant } from "../tenancy/context.js";
import { StubAuthVerifier } from "./stub-verifier.js";
import { JwtAuthVerifier } from "./jwt-verifier.js";
import type { AuthContext, AuthVerifier } from "./types.js";

export type { AuthContext, AuthVerifier, AuthRequest } from "./types.js";

let cached: AuthVerifier | undefined;

/** The process-wide auth verifier for the configured mode. */
export function getAuthVerifier(): AuthVerifier {
  if (cached) return cached;
  const cfg = authConfig();
  cached = cfg.mode === "jwt" ? new JwtAuthVerifier(cfg.jwt!) : new StubAuthVerifier();
  return cached;
}

/** Test seam: drop the cached verifier so the next getAuthVerifier() re-reads config. */
export function resetAuthVerifier(): void {
  cached = undefined;
}

/** Pull the bearer token out of an `Authorization: Bearer <token>` header. */
function bearerOf(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  return m ? m[1] : undefined;
}

/**
 * Express middleware: verify the request and attach `req.auth`. When the token is missing/invalid it
 * either rejects (401, if `required`) or falls through as the DEFAULT tenant (transition mode — legacy
 * data lives under DEFAULT_TENANT and unauthenticated requests still reach it). Health/readiness probes
 * should be mounted BEFORE this.
 */
export function authMiddleware(isPublic?: (path: string) => boolean): RequestHandler {
  const verifier = getAuthVerifier();
  const { mode, required } = authConfig();
  // JWT mode ALWAYS fails closed on a missing/invalid token — an unverified request must never fall
  // through to the default tenant. The default-tenant fallback is reserved for `stub` mode (single-tenant
  // dev), and only when a token isn't required.
  const failClosed = mode === "jwt" || required;
  return (req, res, next) => {
    if (isPublic?.(req.path)) {
      next();
      return;
    }
    const authReq = {
      bearer: bearerOf(req.header("authorization")),
      header: (name: string) => req.header(name) ?? undefined,
    };
    verifier
      .verify(authReq)
      .then((ctx) => {
        if (!ctx) {
          if (failClosed) {
            res.status(401).json({ error: "authentication required" });
            return;
          }
          req.auth = { tenantId: DEFAULT_TENANT, userId: "anonymous" };
        } else {
          req.auth = ctx;
        }
        // Establish the ambient tenant for the whole downstream handler chain — the DB layer + object-key
        // builders read it so every query + key is tenant-scoped without threading a param everywhere.
        runInTenant({ tenantId: req.auth.tenantId, userId: req.auth.userId }, () => next());
      })
      .catch((err) => {
        console.error("[asa] auth verify error:", err);
        res.status(500).json({ error: "authentication error" });
      });
  };
}

/** The request's AuthContext (auth middleware runs before every scoped route, so this is always set on
 *  them). Falls back to the default tenant defensively if a route is reached without the middleware. */
export function tenantOf(req: { auth?: AuthContext }): AuthContext {
  return req.auth ?? { tenantId: DEFAULT_TENANT, userId: "anonymous" };
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
