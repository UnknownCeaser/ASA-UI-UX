/**
 * Auth seam — provider-agnostic. An `AuthVerifier` turns a request's credentials into an `AuthContext`
 * (who + which tenant). The rest of the app depends only on this interface, so the concrete provider
 * (a dev stub, or JWT-against-any-OIDC-JWKS) is swapped by config without touching call sites.
 */
export {};
//# sourceMappingURL=types.js.map