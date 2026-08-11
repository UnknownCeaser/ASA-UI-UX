/**
 * Auth entry point — resolves the configured verifier and the Express middleware that attaches an
 * AuthContext to each request. Cached per process.
 */
import type { RequestHandler } from "express";
import type { AuthContext, AuthVerifier } from "./types.js";
export type { AuthContext, AuthVerifier, AuthRequest } from "./types.js";
/** The process-wide auth verifier for the configured mode. */
export declare function getAuthVerifier(): AuthVerifier;
/** Test seam: drop the cached verifier so the next getAuthVerifier() re-reads config. */
export declare function resetAuthVerifier(): void;
/**
 * Express middleware: verify the request and attach `req.auth`. When the token is missing/invalid it
 * either rejects (401, if `required`) or falls through as the DEFAULT tenant (transition mode — legacy
 * data lives under DEFAULT_TENANT and unauthenticated requests still reach it). Health/readiness probes
 * should be mounted BEFORE this.
 */
export declare function authMiddleware(isPublic?: (path: string) => boolean): RequestHandler;
/** The request's AuthContext (auth middleware runs before every scoped route, so this is always set on
 *  them). Falls back to the default tenant defensively if a route is reached without the middleware. */
export declare function tenantOf(req: {
    auth?: AuthContext;
}): AuthContext;
declare global {
    namespace Express {
        interface Request {
            auth?: AuthContext;
        }
    }
}
//# sourceMappingURL=index.d.ts.map