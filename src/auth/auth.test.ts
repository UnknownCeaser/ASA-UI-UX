import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT, type JWTVerifyGetKey } from "jose";
import { StubAuthVerifier } from "./stub-verifier.js";
import { JwtAuthVerifier } from "./jwt-verifier.js";
import type { JwtAuthConfig } from "../config.js";

function reqWith(headers: Record<string, string> = {}, bearer?: string) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { bearer, header: (name: string) => lower[name.toLowerCase()] };
}

// ── stub ──────────────────────────────────────────────────────────────────────
test("stub: defaults to the default tenant / anonymous", async () => {
  const ctx = await new StubAuthVerifier().verify(reqWith());
  assert.deepEqual(ctx, { tenantId: "default", userId: "anonymous" });
});

test("stub: honours x-asa-tenant / x-asa-user headers (local multi-tenancy)", async () => {
  const ctx = await new StubAuthVerifier().verify(reqWith({ "x-asa-tenant": "acme", "x-asa-user": "u1" }));
  assert.deepEqual(ctx, { tenantId: "acme", userId: "u1" });
});

// ── jwt (local keypair, injected resolver) ──────────────────────────────────────
const CFG: JwtAuthConfig = {
  jwksUrl: "https://example.test/.well-known/jwks.json",
  issuer: "https://issuer.test",
  audience: "asa",
  tenantClaim: "org_id",
  userClaim: "sub",
};

async function signed(claims: Record<string, unknown>, key: CryptoKey, opts?: { iss?: string; aud?: string; expired?: boolean }) {
  const jwt = new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256" })
    .setSubject(typeof claims["sub"] === "string" ? (claims["sub"] as string) : "user-1")
    .setIssuer(opts?.iss ?? CFG.issuer!)
    .setAudience(opts?.aud ?? CFG.audience!)
    .setIssuedAt();
  jwt.setExpirationTime(opts?.expired ? "-1h" : "1h");
  return jwt.sign(key);
}

test("jwt: verifies a good token and maps org_id → tenant, sub → user", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const resolver: JWTVerifyGetKey = async () => publicKey;
  const verifier = new JwtAuthVerifier(CFG, resolver);
  const token = await signed({ sub: "user-1", org_id: "acme" }, privateKey);
  const ctx = await verifier.verify(reqWith({}, token));
  assert.equal(ctx?.tenantId, "acme");
  assert.equal(ctx?.userId, "user-1");
});

test("jwt: maps a nested Clerk v2 o.id organization claim", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const verifier = new JwtAuthVerifier({ ...CFG, tenantClaim: "o.id" }, async () => publicKey);
  const token = await signed({ sub: "user-1", o: { id: "org_clerk", rol: "admin" } }, privateKey);
  const ctx = await verifier.verify(reqWith({}, token));
  assert.equal(ctx?.tenantId, "org_clerk");
  assert.equal(ctx?.userId, "user-1");
});

test("jwt: no org claim → tenant falls back to a NAMESPACED user id (can't collide with an org id)", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const verifier = new JwtAuthVerifier(CFG, async () => publicKey);
  const token = await signed({ sub: "solo-user" }, privateKey);
  const ctx = await verifier.verify(reqWith({}, token));
  assert.equal(ctx?.tenantId, "user:solo-user", "namespaced so a user can't impersonate org 'solo-user'");
  assert.equal(ctx?.userId, "solo-user");
});

test("jwt: a non-string tenant claim is NOT coerced into an id (forgery guard)", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const verifier = new JwtAuthVerifier(CFG, async () => publicKey);
  const token = await signed({ sub: "u", org_id: 99999 as unknown as string }, privateKey);
  const ctx = await verifier.verify(reqWith({}, token));
  assert.equal(ctx?.tenantId, "user:u", "numeric claim ignored → namespaced fallback, not '99999'");
});

test("jwt: missing bearer → null", async () => {
  const { publicKey } = await generateKeyPair("RS256");
  const ctx = await new JwtAuthVerifier(CFG, async () => publicKey).verify(reqWith());
  assert.equal(ctx, null);
});

test("jwt: wrong issuer / audience → null (rejected)", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const verifier = new JwtAuthVerifier(CFG, async () => publicKey);
  const badIss = await signed({ sub: "u", org_id: "acme" }, privateKey, { iss: "https://evil.test" });
  assert.equal(await verifier.verify(reqWith({}, badIss)), null);
  const badAud = await signed({ sub: "u", org_id: "acme" }, privateKey, { aud: "other" });
  assert.equal(await verifier.verify(reqWith({}, badAud)), null);
});

test("jwt: expired token → null", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const verifier = new JwtAuthVerifier(CFG, async () => publicKey);
  const token = await signed({ sub: "u", org_id: "acme" }, privateKey, { expired: true });
  assert.equal(await verifier.verify(reqWith({}, token)), null);
});

test("jwt: signature from a DIFFERENT key → null", async () => {
  const good = await generateKeyPair("RS256");
  const attacker = await generateKeyPair("RS256");
  const verifier = new JwtAuthVerifier(CFG, async () => good.publicKey);
  const forged = await signed({ sub: "u", org_id: "acme" }, attacker.privateKey);
  assert.equal(await verifier.verify(reqWith({}, forged)), null);
});
