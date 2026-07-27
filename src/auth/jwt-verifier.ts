/**
 * JWT auth against any OIDC provider's JWKS (Clerk / Auth0 / Supabase Auth / Cloudflare Access). Verifies
 * the bearer token's signature + issuer/audience via `jose`'s remote JWKS (cached + auto-rotated), then
 * maps configured claims to the tenant + user. Provider-neutral: pick a provider, point AUTH_JWKS_URL /
 * AUTH_ISSUER / AUTH_AUDIENCE / AUTH_TENANT_CLAIM at it, no code change.
 */

import { createRemoteJWKSet, jwtVerify } from "jose";
import type { JWTVerifyGetKey } from "jose";
import type { JwtAuthConfig } from "../config.js";
import type { AuthContext, AuthRequest, AuthVerifier } from "./types.js";

export class JwtAuthVerifier implements AuthVerifier {
  private readonly jwks: JWTVerifyGetKey;

  /** `keyResolver` is injectable for tests (a local keypair); production uses the remote JWKS. */
  constructor(private readonly cfg: JwtAuthConfig, keyResolver?: JWTVerifyGetKey) {
    this.jwks = keyResolver ?? createRemoteJWKSet(new URL(cfg.jwksUrl));
  }

  async verify(req: AuthRequest): Promise<AuthContext | null> {
    if (!req.bearer) return null;
    try {
      const { payload } = await jwtVerify(req.bearer, this.jwks, {
        ...(this.cfg.issuer ? { issuer: this.cfg.issuer } : {}),
        ...(this.cfg.audience ? { audience: this.cfg.audience } : {}),
      });
      const sub = typeof payload.sub === "string" ? payload.sub : "";
      if (!sub) return null; // no subject → can't identify the principal
      // Only trust a PLAIN STRING claim value (never String()-coerce an object/number — that can forge an
      // id). User = the userClaim, else `sub`. Tenant = the org/workspace claim, else `user:<sub>` — the
      // `user:` prefix NAMESPACES the user-as-tenant fallback so it can't collide with an org-issued id.
      const strClaim = (name: string): string | undefined => {
        let value: unknown = payload;
        for (const segment of name.split(".")) {
          if (
            !segment ||
            value === null ||
            typeof value !== "object" ||
            Array.isArray(value) ||
            !Object.prototype.hasOwnProperty.call(value, segment)
          ) return undefined;
          value = (value as Record<string, unknown>)[segment];
        }
        return typeof value === "string" && value.length > 0 ? value : undefined;
      };
      const userId = strClaim(this.cfg.userClaim) ?? sub;
      const tenantId = strClaim(this.cfg.tenantClaim) ?? `user:${sub}`;
      return { tenantId, userId, claims: payload as Record<string, unknown> };
    } catch {
      return null; // bad signature / expired / wrong iss·aud → unauthenticated
    }
  }
}
