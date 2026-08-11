/**
 * JWT auth against any OIDC provider's JWKS (Clerk / Auth0 / Supabase Auth / Cloudflare Access). Verifies
 * the bearer token's signature + issuer/audience via `jose`'s remote JWKS (cached + auto-rotated), then
 * maps configured claims to the tenant + user. Provider-neutral: pick a provider, point AUTH_JWKS_URL /
 * AUTH_ISSUER / AUTH_AUDIENCE / AUTH_TENANT_CLAIM at it, no code change.
 */
import type { JWTVerifyGetKey } from "jose";
import type { JwtAuthConfig } from "../config.js";
import type { AuthContext, AuthRequest, AuthVerifier } from "./types.js";
export declare class JwtAuthVerifier implements AuthVerifier {
    private readonly cfg;
    private readonly jwks;
    /** `keyResolver` is injectable for tests (a local keypair); production uses the remote JWKS. */
    constructor(cfg: JwtAuthConfig, keyResolver?: JWTVerifyGetKey);
    verify(req: AuthRequest): Promise<AuthContext | null>;
}
//# sourceMappingURL=jwt-verifier.d.ts.map