/**
 * Dev / single-tenant auth. Never rejects: it trusts optional `x-asa-tenant` / `x-asa-user` request
 * headers (handy for exercising multi-tenancy locally) and otherwise resolves the default tenant — so
 * the app runs exactly as before a real provider is wired (ASA_AUTH_MODE=jwt). NOT for production with
 * untrusted clients (the headers are unauthenticated).
 */
import type { AuthContext, AuthRequest, AuthVerifier } from "./types.js";
export declare class StubAuthVerifier implements AuthVerifier {
    verify(req: AuthRequest): Promise<AuthContext | null>;
}
//# sourceMappingURL=stub-verifier.d.ts.map