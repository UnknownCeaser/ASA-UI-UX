/**
 * Dev / single-tenant auth. Never rejects: it trusts optional `x-asa-tenant` / `x-asa-user` request
 * headers (handy for exercising multi-tenancy locally) and otherwise resolves the default tenant — so
 * the app runs exactly as before a real provider is wired (ASA_AUTH_MODE=jwt). NOT for production with
 * untrusted clients (the headers are unauthenticated).
 */

import { DEFAULT_TENANT } from "../storage/keys.js";
import type { AuthContext, AuthRequest, AuthVerifier } from "./types.js";

export class StubAuthVerifier implements AuthVerifier {
  async verify(req: AuthRequest): Promise<AuthContext | null> {
    const tenantId = req.header("x-asa-tenant") ?? DEFAULT_TENANT;
    const userId = req.header("x-asa-user") ?? "anonymous";
    return { tenantId, userId };
  }
}
