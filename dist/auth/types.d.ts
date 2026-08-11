/**
 * Auth seam — provider-agnostic. An `AuthVerifier` turns a request's credentials into an `AuthContext`
 * (who + which tenant). The rest of the app depends only on this interface, so the concrete provider
 * (a dev stub, or JWT-against-any-OIDC-JWKS) is swapped by config without touching call sites.
 */
/** The authenticated principal for a request — the tenant everything is scoped to, plus the user. */
export interface AuthContext {
    /** The isolation boundary: object keys are prefixed and rows are scoped by this. */
    tenantId: string;
    /** The acting user (for attribution / quotas). */
    userId: string;
    /** Raw verified token claims (jwt mode) for downstream use; absent for the stub. */
    claims?: Record<string, unknown>;
}
/** A request's credentials, decoupled from Express so verifiers stay unit-testable. */
export interface AuthRequest {
    /** The token from `Authorization: Bearer <token>`, if present. */
    bearer: string | undefined;
    /** Read a request header by (lowercased) name. */
    header(name: string): string | undefined;
}
export interface AuthVerifier {
    /** Resolve the request to an AuthContext, or null when unauthenticated / the token is invalid. */
    verify(req: AuthRequest): Promise<AuthContext | null>;
}
//# sourceMappingURL=types.d.ts.map